import { AITableField, AITableFieldType, AITableSelectOptionStyle, CascadeSelectSettings } from '@ai-table/utils';
import { getDefaultFieldOptions } from '../../core/constants/field';
import {
    buildCascadeOptionTree,
    collectCascadeOptionDisplayNodes,
    flattenCascadeOptionTree,
    getCascadeOptionDisplayText,
    getCascadeOptionDisplayTextMap,
    getCascadeOptionPathIds,
    getLastCascadeDescendantId,
    isCascadeCustomColorEnabled,
    isCascadeOptionSelectable,
    updateCascadeOptionColor
} from './cascade-option';

function cascadeField(settings: Partial<CascadeSelectSettings> = {}): AITableField {
    return {
        _id: 'f1',
        name: '级联',
        type: AITableFieldType.cascadeSelect,
        settings: {
            is_multiple: false,
            options: [
                { _id: 'p1', text: '父' },
                { _id: 'c1', text: '子', parent_id: 'p1' },
                { _id: 'c1-1', text: '子1', parent_id: 'c1' },
                { _id: 'p2', text: '父2' }
            ],
            ...settings
        }
    } as AITableField;
}

describe('cascade option parent settings', () => {
    it('新建级联单选/多选字段默认关闭选择父层级与显示父层级', () => {
        const cascadeOptions = getDefaultFieldOptions().filter((item) => item.type === AITableFieldType.cascadeSelect);
        expect(cascadeOptions.length).toBe(2);
        cascadeOptions.forEach((item) => {
            expect((item.settings as CascadeSelectSettings).allow_select_parent).toBe(false);
            expect((item.settings as CascadeSelectSettings).show_parent).toBe(false);
        });
        expect(cascadeOptions.map((item) => (item.settings as CascadeSelectSettings).is_multiple)).toEqual([false, true]);
        cascadeOptions.forEach((item) => {
            expect((item.settings as CascadeSelectSettings).option_style).toBe(AITableSelectOptionStyle.text);
        });
    });

    it('自定义颜色默认关闭，开启后通过 option_style 与单选多选共用样式配置', () => {
        expect(isCascadeCustomColorEnabled(undefined)).toBe(false);
        expect(isCascadeCustomColorEnabled({ is_multiple: false, options: [] })).toBe(false);
        expect(isCascadeCustomColorEnabled({ is_multiple: false, options: [], option_style: AITableSelectOptionStyle.text })).toBe(false);
        expect(isCascadeCustomColorEnabled({ is_multiple: false, options: [], option_style: AITableSelectOptionStyle.tag })).toBe(true);
        expect(isCascadeCustomColorEnabled({ is_multiple: false, options: [], option_style: AITableSelectOptionStyle.dot })).toBe(true);
        expect(isCascadeCustomColorEnabled({ is_multiple: false, options: [], option_style: AITableSelectOptionStyle.piece })).toBe(true);
    });

    it('按节点设置与清除颜色时保留树结构与父子关系', () => {
        const tree = buildCascadeOptionTree((cascadeField().settings as CascadeSelectSettings).options);
        const coloredNodes = updateCascadeOptionColor(tree, 'c1-1', '#69B1E4');
        const flattened = flattenCascadeOptionTree(coloredNodes);
        const child = flattened.find((option) => option._id === 'c1-1')!;
        expect(child.color).toBe('#69B1E4');
        expect(child.bg_color).toBe('#69B1E4');
        expect(child.parent_id).toBe('c1');
        expect(flattened.filter((option) => option._id !== 'c1-1').every((option) => !option.color && !option.bg_color)).toBe(true);

        const clearedNodes = updateCascadeOptionColor(coloredNodes, 'c1-1', null);
        const clearedChild = flattenCascadeOptionTree(clearedNodes).find((option) => option._id === 'c1-1')!;
        expect(clearedChild.color).toBeUndefined();
        expect(clearedChild.bg_color).toBeUndefined();
        expect(clearedChild.parent_id).toBe('c1');
    });

    it('禁止选择父层级时仅叶子节点可选，开启后父节点可选但不展开后代', () => {
        const displayNodes = collectCascadeOptionDisplayNodes(buildCascadeOptionTree((cascadeField().settings as CascadeSelectSettings).options));
        expect(displayNodes.map(({ node, depth }) => [node._id, depth])).toEqual([
            ['p1', 1],
            ['c1', 2],
            ['c1-1', 3],
            ['p2', 1]
        ]);

        const parent = displayNodes.find(({ node }) => node._id === 'p1')!.node;
        const leaf = displayNodes.find(({ node }) => node._id === 'c1-1')!.node;
        expect(isCascadeOptionSelectable(parent, false)).toBe(false);
        expect(isCascadeOptionSelectable(leaf, false)).toBe(true);
        expect(isCascadeOptionSelectable(parent, true)).toBe(true);
        expect(isCascadeOptionSelectable(leaf, true)).toBe(true);
        expect(parent.children.map((child) => child._id)).toEqual(['c1']);
    });

    it('显示父层级关闭时展示节点文本，开启时按 cellFullText 口径展示完整路径', () => {
        const field = cascadeField();
        expect(getCascadeOptionDisplayText(field, 'c1-1')).toBe('子1');
        expect(getCascadeOptionDisplayText(field, 'p1')).toBe('父');

        const showParentField = cascadeField({ show_parent: true, allow_select_parent: true });
        expect(getCascadeOptionDisplayText(showParentField, 'c1-1')).toBe('父/子/子1');
        expect(getCascadeOptionDisplayText(showParentField, 'c1')).toBe('父/子');
        expect(getCascadeOptionDisplayText(showParentField, 'p1')).toBe('父');
        expect(getCascadeOptionDisplayText(showParentField, 'missing')).toBe('');
    });

    it('按节点查找从根到当前节点的路径，节点不存在时返回空数组', () => {
        const tree = buildCascadeOptionTree((cascadeField().settings as CascadeSelectSettings).options);
        expect(getCascadeOptionPathIds(tree, 'p1')).toEqual(['p1']);
        expect(getCascadeOptionPathIds(tree, 'c1')).toEqual(['p1', 'c1']);
        expect(getCascadeOptionPathIds(tree, 'c1-1')).toEqual(['p1', 'c1', 'c1-1']);
        expect(getCascadeOptionPathIds(tree, 'missing')).toEqual([]);
    });

    it('新增子级输入锚点位于父节点最后一个后代之后', () => {
        const tree = buildCascadeOptionTree((cascadeField().settings as CascadeSelectSettings).options);
        expect(getLastCascadeDescendantId(tree, 'p1')).toBe('c1-1');
        expect(getLastCascadeDescendantId(tree, 'p2')).toBe('p2');
        expect(getLastCascadeDescendantId(tree, 'missing')).toBeNull();
    });

    it('展示文本映射与逐节点展示文本保持一致', () => {
        const field = cascadeField({ show_parent: true, allow_select_parent: true });
        const textMap = getCascadeOptionDisplayTextMap(field);
        expect(textMap.get('p1')).toBe('父');
        expect(textMap.get('c1')).toBe('父/子');
        expect(textMap.get('c1-1')).toBe('父/子/子1');
        expect(textMap.get('p2')).toBe('父2');
        expect(textMap.has('missing')).toBe(false);
        const tree = buildCascadeOptionTree((field.settings as CascadeSelectSettings).options);
        collectCascadeOptionDisplayNodes(tree).forEach(({ node }) => {
            expect(textMap.get(node._id)).toBe(getCascadeOptionDisplayText(field, node._id));
        });
    });
});
