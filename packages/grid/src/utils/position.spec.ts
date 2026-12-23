import {
    AI_TABLE_CELL_TEXT_MAX_HEIGHT,
    AI_TABLE_FIELD_HEAD_HEIGHT,
    AI_TABLE_FIELD_STAT_CONTAINER_HEIGHT,
    AI_TABLE_RECORD_HEIGHT_LEVELS
} from '../constants';
import {
    calculateTextEditorPopoverPosition,
    getGridVisibleBounds,
    getGridVisibleRect,
    isRectIntersecting,
    resolveGridBoundsContainer
} from './position';

describe('calculateTextEditorPopoverPosition', () => {
    const visibleBounds = { top: 0, bottom: 800 };
    const cellHeight = 45;
    const downThreshold = AI_TABLE_RECORD_HEIGHT_LEVELS.high;

    it('单元格上边距视口底边大于查看层最大高度时向下展开', () => {
        const cellTop = visibleBounds.bottom - downThreshold - 1;
        const result = calculateTextEditorPopoverPosition(cellTop, cellHeight, visibleBounds);
        expect(result.direction).toBe('bottom');
        expect(result.maxHeight).toBe(Math.min(AI_TABLE_CELL_TEXT_MAX_HEIGHT, visibleBounds.bottom - cellTop));
    });

    it('单元格上边距视口底边小于查看层最大高度时向上展开', () => {
        const cellTop = visibleBounds.bottom - downThreshold + 1;
        const result = calculateTextEditorPopoverPosition(cellTop, cellHeight, visibleBounds);
        expect(result.direction).toBe('top');
        expect(result.maxHeight).toBe(AI_TABLE_CELL_TEXT_MAX_HEIGHT);
    });

    it('距离刚好等于阈值时向下展开，编辑最大高度等于查看层最大高度', () => {
        const cellTop = visibleBounds.bottom - downThreshold;
        const result = calculateTextEditorPopoverPosition(cellTop, cellHeight, visibleBounds);
        expect(result.direction).toBe('bottom');
        expect(result.maxHeight).toBe(AI_TABLE_RECORD_HEIGHT_LEVELS.high);
    });

    it('向下展开时编辑最大高度为单元格上边到视口底边，且不超过现有上限', () => {
        const far = calculateTextEditorPopoverPosition(100, cellHeight, visibleBounds);
        expect(far.direction).toBe('bottom');
        expect(far.maxHeight).toBe(AI_TABLE_CELL_TEXT_MAX_HEIGHT);

        const nearLimit = calculateTextEditorPopoverPosition(500, cellHeight, visibleBounds);
        expect(nearLimit.direction).toBe('bottom');
        expect(nearLimit.maxHeight).toBe(visibleBounds.bottom - 500);
    });

    it('向上展开时编辑最大高度不超过现有规定最大高度', () => {
        const result = calculateTextEditorPopoverPosition(700, cellHeight, visibleBounds);
        expect(result.direction).toBe('top');
        expect(result.maxHeight).toBe(AI_TABLE_CELL_TEXT_MAX_HEIGHT);
    });

    it('向上展开且上方可用空间小于规定最大高度时，编辑最大高度收紧为单元格底边到可视顶边', () => {
        const shortBounds = { top: 100, bottom: 500 };
        const cellTop = 400;
        const result = calculateTextEditorPopoverPosition(cellTop, cellHeight, shortBounds);
        expect(result.direction).toBe('top');
        expect(result.maxHeight).toBe(cellTop + cellHeight - shortBounds.top);
        expect(result.maxHeight).toBeLessThan(AI_TABLE_CELL_TEXT_MAX_HEIGHT);
    });

    it('向上展开时编辑最大高度不低于单元格高度', () => {
        const tightBounds = { top: 180, bottom: 280 };
        const cellTop = tightBounds.top;
        const result = calculateTextEditorPopoverPosition(cellTop, cellHeight, tightBounds);
        expect(result.direction).toBe('top');
        expect(result.maxHeight).toBe(cellHeight);
    });

    it('考虑 visualViewport 的 offsetTop，查看与编辑使用同一套计算', () => {
        const shifted = { top: 400, bottom: 1000 };
        const cellTop = 800;
        expect(calculateTextEditorPopoverPosition(cellTop, cellHeight, shifted).direction).toBe('bottom');
        expect(calculateTextEditorPopoverPosition(cellTop, cellHeight, { top: 400, bottom: 980 }).direction).toBe('bottom');
    });

    it('向上展开且单元格完整可见时，锚点仍在单元格底边', () => {
        const result = calculateTextEditorPopoverPosition(700, cellHeight, visibleBounds);
        expect(result.direction).toBe('top');
        expect(result.anchorOffset).toBe(cellHeight);
        expect(result.maxHeight).toBe(AI_TABLE_CELL_TEXT_MAX_HEIGHT);
    });

    (
        [
            { label: '中', rowHeight: AI_TABLE_RECORD_HEIGHT_LEVELS.medium },
            { label: '高', rowHeight: AI_TABLE_RECORD_HEIGHT_LEVELS.high }
        ] as const
    ).forEach(({ label, rowHeight }) => {
        it(`${label}行高下底部只露出一部分的单元格向上展开时，锚点和可用高度都按可视区底边计算`, () => {
            const partialBounds = { top: 44, bottom: 364 };
            const visibleStrip = 20;
            const cellTop = partialBounds.bottom - visibleStrip;
            const result = calculateTextEditorPopoverPosition(cellTop, rowHeight, partialBounds);

            expect(cellTop + rowHeight).toBeGreaterThan(partialBounds.bottom);
            expect(result.direction).toBe('top');
            expect(result.anchorOffset).toBe(visibleStrip);
            expect(result.maxHeight).toBe(
                Math.min(AI_TABLE_CELL_TEXT_MAX_HEIGHT, Math.max(rowHeight, partialBounds.bottom - partialBounds.top))
            );
            expect(cellTop + result.anchorOffset).toBe(partialBounds.bottom);
        });
    });
});

describe('resolveGridBoundsContainer / getGridVisibleBounds', () => {
    const windowBounds = { top: 0, bottom: 1000 };

    function appendFixedBox(className: string, top: number, height: number) {
        const el = document.createElement('div');
        el.className = className;
        el.style.cssText = `position:fixed;top:${top}px;left:0;width:400px;height:${height}px;`;
        document.body.appendChild(el);
        return el;
    }

    it('优先取 .ai-table-grid-view，与查看态 coordinate.container 一致', () => {
        const host = appendFixedBox('ai-table-grid', 80, 400);
        const view = document.createElement('div');
        view.className = 'ai-table-grid-view';
        const cell = document.createElement('div');
        view.appendChild(cell);
        host.appendChild(view);

        expect(resolveGridBoundsContainer(cell)).toBe(view);

        host.remove();
    });

    it('DOM 表格没有 view 容器时回退到宿主', () => {
        const host = appendFixedBox('ai-table-grid ai-table-dom-grid', 80, 400);
        const cell = document.createElement('div');
        host.appendChild(cell);

        expect(resolveGridBoundsContainer(cell)).toBe(host);

        host.remove();
    });

    it('canvas 容器扣除列头和统计区', () => {
        const view = appendFixedBox('ai-table-grid-view', 100, 500);
        const bounds = getGridVisibleBounds(view, windowBounds);

        expect(bounds.top).toBe(100 + AI_TABLE_FIELD_HEAD_HEIGHT);
        expect(bounds.bottom).toBe(100 + 500 - AI_TABLE_FIELD_STAT_CONTAINER_HEIGHT);

        view.remove();
    });

    it('DOM 表格只扣除表头，不扣除统计区', () => {
        const host = appendFixedBox('ai-table-grid ai-table-dom-grid', 100, 500);
        const header = document.createElement('div');
        header.className = 'grid-header';
        header.style.cssText = 'height:44px;';
        host.appendChild(header);

        const bounds = getGridVisibleBounds(host, windowBounds);
        expect(bounds.top).toBe(header.getBoundingClientRect().bottom);
        expect(bounds.bottom).toBe(100 + 500);

        host.remove();
    });
});

describe('getGridVisibleRect / isRectIntersecting', () => {
    function appendFixedBox(className: string, top: number, left: number, width: number, height: number) {
        const el = document.createElement('div');
        el.className = className;
        el.style.cssText = `position:fixed;top:${top}px;left:${left}px;width:${width}px;height:${height}px;`;
        document.body.appendChild(el);
        return el;
    }

    it('canvas 容器返回与窗口相交后的二维可视区', () => {
        const view = appendFixedBox('ai-table-grid-view', 100, 40, 400, 500);
        const rect = view.getBoundingClientRect();
        const bounds = getGridVisibleRect(view);

        const windowBottom = window.visualViewport ? window.visualViewport.offsetTop + window.visualViewport.height : window.innerHeight;
        const windowRight = window.visualViewport ? window.visualViewport.offsetLeft + window.visualViewport.width : window.innerWidth;
        expect(bounds.top).toBe(Math.max(100 + AI_TABLE_FIELD_HEAD_HEIGHT, window.visualViewport?.offsetTop ?? 0));
        expect(bounds.bottom).toBe(Math.min(100 + 500 - AI_TABLE_FIELD_STAT_CONTAINER_HEIGHT, windowBottom));
        expect(bounds.left).toBe(Math.max(rect.left, window.visualViewport?.offsetLeft ?? 0));
        expect(bounds.right).toBe(Math.min(rect.right, windowRight));

        view.remove();
    });

    it('部分露出算相交，边贴边不算相交', () => {
        const bounds = { top: 40, bottom: 200, left: 20, right: 180 };

        expect(isRectIntersecting({ top: 180, bottom: 220, left: 40, right: 80 }, bounds)).toBe(true);
        expect(isRectIntersecting({ top: 200, bottom: 240, left: 40, right: 80 }, bounds)).toBe(false);
        expect(isRectIntersecting({ top: 60, bottom: 90, left: 180, right: 220 }, bounds)).toBe(false);
    });
});
