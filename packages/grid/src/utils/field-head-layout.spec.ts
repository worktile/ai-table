import {
    AI_TABLE_ACTION_COMMON_SIZE,
    AI_TABLE_CELL_PADDING,
    AI_TABLE_FIELD_HEAD_ICON_GAP_SIZE,
    AI_TABLE_ICON_COMMON_SIZE
} from '../constants';
import { getFieldHeadLayout, truncateFieldHeadText } from './field-head-layout';

describe('getFieldHeadLayout', () => {
    const textOffsetWithIcon = AI_TABLE_CELL_PADDING + AI_TABLE_ICON_COMMON_SIZE + AI_TABLE_FIELD_HEAD_ICON_GAP_SIZE;

    /**
     * 关键列宽边界：
     * - 60：极窄列
     * - 80：MIN_COLUMN_WIDTH
     * - 106：有描述时刚好达到显示类型图标阈值
     * - 200：默认列宽
     */
    const widths = [60, 80, 106, 200] as const;

    widths.forEach((width) => {
        ([false, true] as const).forEach((hasDescription) => {
            ([false, true] as const).forEach((iconVisible) => {
                it(`width=${width}, hasDescription=${hasDescription}, iconVisible=${iconVisible}`, () => {
                    const layout = getFieldHeadLayout({ width, hasDescription, iconVisible });

                    const expectedTrailing = hasDescription
                        ? iconVisible
                            ? width - AI_TABLE_ACTION_COMMON_SIZE - AI_TABLE_ICON_COMMON_SIZE
                            : width - AI_TABLE_CELL_PADDING - AI_TABLE_ICON_COMMON_SIZE
                        : iconVisible
                          ? width - AI_TABLE_ACTION_COMMON_SIZE
                          : width - AI_TABLE_CELL_PADDING;

                    const restEnd = hasDescription
                        ? width - AI_TABLE_CELL_PADDING - AI_TABLE_ICON_COMMON_SIZE - AI_TABLE_FIELD_HEAD_ICON_GAP_SIZE
                        : width - AI_TABLE_CELL_PADDING;
                    const expectedShowTypeIcon = restEnd - textOffsetWithIcon >= 30;
                    const expectedTextOffset = expectedShowTypeIcon ? textOffsetWithIcon : AI_TABLE_CELL_PADDING;
                    const expectedGap = hasDescription || iconVisible ? AI_TABLE_FIELD_HEAD_ICON_GAP_SIZE : 0;

                    expect(layout.showFieldTypeIcon).toBe(expectedShowTypeIcon);
                    expect(layout.textOffset).toBe(expectedTextOffset);
                    expect(layout.trailingIconsStartX).toBe(expectedTrailing);
                    expect(layout.availableTextWidth).toBe(expectedTrailing - expectedTextOffset - expectedGap);
                });
            });
        });
    });

    it('有描述 + hover more 时，80px 可用文字宽度仅约 10px（原窄列消失区间）', () => {
        const layout = getFieldHeadLayout({ width: 80, hasDescription: true, iconVisible: true });
        expect(layout.showFieldTypeIcon).toBe(false);
        expect(layout.availableTextWidth).toBe(10);
    });

    it('有描述 + hover more 时，106px 刚显示类型图标且可用文字宽度约 12px', () => {
        const layout = getFieldHeadLayout({ width: 106, hasDescription: true, iconVisible: true });
        expect(layout.showFieldTypeIcon).toBe(true);
        expect(layout.textOffset).toBe(textOffsetWithIcon);
        expect(layout.availableTextWidth).toBe(12);
    });

    it('105px 有描述时仍不显示类型图标，106px 开始显示', () => {
        expect(getFieldHeadLayout({ width: 105, hasDescription: true, iconVisible: false }).showFieldTypeIcon).toBe(false);
        expect(getFieldHeadLayout({ width: 106, hasDescription: true, iconVisible: false }).showFieldTypeIcon).toBe(true);
    });

    it('无描述时 81px 不显示类型图标，82px 开始显示', () => {
        expect(getFieldHeadLayout({ width: 81, hasDescription: false, iconVisible: false }).showFieldTypeIcon).toBe(false);
        expect(getFieldHeadLayout({ width: 82, hasDescription: false, iconVisible: false }).showFieldTypeIcon).toBe(true);
    });

    it('hover more 不应影响类型图标显隐（同宽同描述下 iconVisible true/false 一致）', () => {
        for (const width of widths) {
            for (const hasDescription of [false, true]) {
                const hidden = getFieldHeadLayout({ width, hasDescription, iconVisible: false });
                const visible = getFieldHeadLayout({ width, hasDescription, iconVisible: true });
                expect(visible.showFieldTypeIcon).toBe(hidden.showFieldTypeIcon);
                expect(visible.textOffset).toBe(hidden.textOffset);
            }
        }
    });

    it('无菜单按钮时（iconVisible=false）可用文字宽出 more 占位', () => {
        const withMore = getFieldHeadLayout({ width: 200, hasDescription: true, iconVisible: true });
        const noMore = getFieldHeadLayout({ width: 200, hasDescription: true, iconVisible: false });
        // more 宽 32，无 more 时右侧改为 CELL_PADDING(14)，差值 18
        expect(noMore.availableTextWidth - withMore.availableTextWidth).toBe(
            AI_TABLE_ACTION_COMMON_SIZE - AI_TABLE_CELL_PADDING
        );
    });
});

describe('truncateFieldHeadText', () => {
    /** 确定性测宽：CJK/Emoji 码点 14，ASCII 7，省略号 10 */
    const measure = (text: string): number => {
        if (text === '…') {
            return 10;
        }
        let width = 0;
        for (const ch of Array.from(text)) {
            if (ch === '…') {
                width += 10;
            } else if (/[\u0000-\u007f]/.test(ch)) {
                width += 7;
            } else {
                width += 14;
            }
        }
        return width;
    };

    it('未超出可用宽度时原样返回', () => {
        const result = truncateFieldHeadText('ID', 30, measure);
        expect(result).toEqual({ text: 'ID', width: 14, isOverflow: false });
    });

    it('换行符归一化为空格', () => {
        const result = truncateFieldHeadText('A\nB', 100, measure);
        expect(result.text).toBe('A B');
        expect(result.isOverflow).toBe(false);
    });

    it('available < 省略号宽度时返回空串，避免强制拼接超宽首字', () => {
        const result = truncateFieldHeadText('列名', 9, measure);
        expect(result).toEqual({ text: '', width: 0, isOverflow: true });
    });

    it('available 仅够省略号时只返回 …', () => {
        const result = truncateFieldHeadText('列名很长', 10, measure);
        expect(result).toEqual({ text: '…', width: 10, isOverflow: true });
    });

    it('截断结果实测宽度严格 <= available，且保留省略号', () => {
        // 80px 有描述 hover：availableTextWidth = 10 → 只能放下 …
        const narrow = truncateFieldHeadText('列名称', 10, measure);
        expect(narrow.text).toBe('…');
        expect(narrow.width).toBeLessThanOrEqual(10);
        expect(narrow.isOverflow).toBe(true);

        // 12px：仍只能放下 …
        const at106 = truncateFieldHeadText('列名称', 12, measure);
        expect(at106.text).toBe('…');
        expect(at106.width).toBeLessThanOrEqual(12);

        // 24px：首字 14 + … 10 = 24，刚好放下「列…」
        const mid = truncateFieldHeadText('列名称', 24, measure);
        expect(mid.text).toBe('列…');
        expect(mid.width).toBe(24);
        expect(mid.width).toBeLessThanOrEqual(24);
        expect(mid.isOverflow).toBe(true);
    });

    it('按码点截断，避免 Emoji 代理对被切开', () => {
        // 🚀 = 1 码点，宽 14；「项」=14；…=10 → 14+10=24 可放下「🚀…」
        const result = truncateFieldHeadText('🚀项目', 24, measure);
        expect(result.isOverflow).toBe(true);
        expect(result.text).toBe('🚀…');
        expect(result.text).not.toMatch(/[\uD800-\uDBFF]$/);
        expect(result.width).toBeLessThanOrEqual(24);
    });

    it('默认列宽 200 下短中文不截断', () => {
        const layout = getFieldHeadLayout({ width: 200, hasDescription: true, iconVisible: true });
        const result = truncateFieldHeadText('项目名称', layout.availableTextWidth, measure);
        expect(result.isOverflow).toBe(false);
        expect(result.text).toBe('项目名称');
    });

    it('结合真实窄列布局：80/106 + description + more 时输出宽度不超过 available', () => {
        for (const width of [80, 106]) {
            const layout = getFieldHeadLayout({ width, hasDescription: true, iconVisible: true });
            const result = truncateFieldHeadText('列名称字段', Math.max(layout.availableTextWidth, 0), measure);
            expect(result.isOverflow).toBe(true);
            expect(result.width).toBeLessThanOrEqual(Math.max(layout.availableTextWidth, 0));
            if (layout.availableTextWidth < 10) {
                expect(result.text).toBe('');
            } else {
                expect(result.text.endsWith('…') || result.text === '').toBe(true);
            }
        }
    });
});
