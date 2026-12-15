import { AITableField, AITableFieldType, CascadeSelectSettings } from '@ai-table/utils';
import { getDefaultFieldOptions } from '../../core/constants/field';
import {
    buildCascadeOptionTree,
    collectCascadeOptionDisplayNodes,
    getCascadeOptionDisplayText,
    isCascadeOptionSelectable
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
});
