import { AITableField, AITableFieldType, AITableSelectOptionStyle } from '@ai-table/utils';
import { AITableRender } from '../../../types';
import { AITableRenderAtomType } from '../../../types/atom';
import { Colors } from '../../../constants';
import { MultiSelectLayout } from './multi-select';

function renderWithCascade(showParent: boolean, optionsSettings: Record<string, unknown> = {}): AITableRender {
    const field = {
        _id: 'f1',
        name: '级联',
        type: AITableFieldType.cascadeSelect,
        settings: {
            is_multiple: true,
            allow_select_parent: false,
            show_parent: showParent,
            option_style: AITableSelectOptionStyle.text,
            options: [
                { _id: 'p1', text: '父' },
                { _id: 'c1', text: '子', parent_id: 'p1' },
                { _id: 'c2', text: '子2', parent_id: 'p1' }
            ],
            ...optionsSettings
        }
    } as AITableField;
    return {
        field,
        transformValue: ['c1', 'c2'],
        columnWidth: 300,
        rowHeight: 40
    } as AITableRender;
}

describe('MultiSelectLayout cascade cell text', () => {
    it('show_parent 关闭时多选级联单元格仅展示节点文本', () => {
        const layout = new MultiSelectLayout(renderWithCascade(false), {});
        const texts = layout.renderAtoms.filter((atom) => atom.type === 'text').map((atom) => atom.text);
        expect(texts).toEqual(['子', '子2']);
    });

    it('show_parent 开启时多选级联单元格按 cellFullText 口径展示完整路径', () => {
        const layout = new MultiSelectLayout(renderWithCascade(true), {});
        const texts = layout.renderAtoms.filter((atom) => atom.type === 'text').map((atom) => atom.text);
        expect(texts).toEqual(['父/子', '父/子2']);
    });

    it('自定义颜色开启时多选级联单元格使用节点 bg_color 或 color 渲染标签', () => {
        const layout = new MultiSelectLayout(
            renderWithCascade(false, {
                option_style: AITableSelectOptionStyle.tag,
                options: [
                    { _id: 'p1', text: '父' },
                    { _id: 'c1', text: '子', parent_id: 'p1', bg_color: '#77C386' },
                    { _id: 'c2', text: '子2', parent_id: 'p1', color: '#69B1E4' }
                ]
            }),
            {}
        );
        const rects = layout.renderAtoms.filter((atom) => atom.type === AITableRenderAtomType.rect);
        expect(rects.some((atom) => atom.fillStyle === '#77C386')).toBe(true);
        expect(rects.some((atom) => atom.fillStyle === '#69B1E4')).toBe(true);
    });

    it('自定义颜色开启但节点未设置颜色时回退单选默认表现', () => {
        const layout = new MultiSelectLayout(
            renderWithCascade(false, { option_style: AITableSelectOptionStyle.tag }),
            {}
        );
        const rects = layout.renderAtoms.filter((atom) => atom.type === AITableRenderAtomType.rect);
        expect(rects.filter((atom) => atom.fillStyle === Colors.primary).length).toBeGreaterThanOrEqual(2);
    });

    it('选项渲染信息应保留 source 与 isEllipsis', () => {
        const field = {
            _id: 'f1',
            name: '多选',
            type: AITableFieldType.select,
            settings: {
                is_multiple: true,
                option_style: AITableSelectOptionStyle.text,
                options: [{ _id: 'o1', text: '这是一段会被截断的很长很长很长很长的选项文案' }]
            }
        } as AITableField;
        const layout = new MultiSelectLayout(
            {
                field,
                transformValue: ['o1'],
                columnWidth: 60,
                rowHeight: 44
            } as AITableRender,
            {}
        );

        expect(layout.renderItems[0].source).toBe('o1');
        expect(layout.renderItems[0].isEllipsis).toBe(true);
    });
});
