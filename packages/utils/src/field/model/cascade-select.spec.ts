import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AITableField, AITableFieldType, CascadeSelectOption, CascadeSelectSettings, SelectFieldValue } from '../../types';
import { FieldModelBaseMap } from '../field';
import { CascadeSelectFieldBase } from './cascade-select';

const options: CascadeSelectOption[] = [
    { _id: 'child', text: '子', parent_id: 'parent' },
    { _id: 'parent', text: '父' },
    { _id: 'child1', text: '子1', parent_id: 'child' },
    { _id: 'child2', text: '子2', parent_id: 'child1' },
    { _id: 'sibling', text: '子2', parent_id: 'parent' },
    { _id: 'only', text: '仅一层' },
    { _id: 'orphan', text: '孤', parent_id: 'missing-parent' },
    { _id: 'loop-a', text: '甲', parent_id: 'loop-b' },
    { _id: 'loop-b', text: '乙', parent_id: 'loop-a' },
    { _id: 'blank', text: '' }
];

function cascadeField(settings: Partial<CascadeSelectSettings> = {}): AITableField {
    return {
        _id: 'field-1',
        name: '级联',
        type: AITableFieldType.cascadeSelect,
        settings: {
            options,
            ...settings
        }
    };
}

function fullText(value: SelectFieldValue | null, settings: Partial<CascadeSelectSettings> = {}): string[] {
    return FieldModelBaseMap[AITableFieldType.cascadeSelect].cellFullText(value, cascadeField(settings));
}

describe('CascadeSelectFieldBase', () => {
    const model = FieldModelBaseMap[AITableFieldType.cascadeSelect];

    it('登记为 cascade_select，并沿用单选的合法性', () => {
        assert.equal(AITableFieldType.cascadeSelect, 'cascade_select');
        assert.ok(model instanceof CascadeSelectFieldBase);
        assert.deepEqual(model.getDefaultValue(), []);
        assert.equal(model.isValid([]), true);
        assert.equal(model.isValid(null), true);
        assert.equal(model.isValid(['child']), true);
        assert.equal(model.isValid(undefined), false);
        assert.equal(model.isValid('child'), false);
        assert.equal(model.isValid({}), false);
    });

    it('空值返回空文本', () => {
        assert.deepEqual(fullText([]), []);
        assert.deepEqual(fullText(null), []);
        assert.deepEqual(fullText(null, { show_parent: true }), []);
    });

    it('show_parent 关闭时返回节点文本', () => {
        assert.deepEqual(fullText(['only']), ['仅一层']);
        assert.deepEqual(fullText(['child']), ['子']);
        assert.deepEqual(fullText(['child1']), ['子1']);
        assert.deepEqual(fullText(['child2']), ['子2']);
        assert.deepEqual(fullText(['only'], { show_parent: false }), ['仅一层']);
    });

    it('show_parent 打开时按 parent_id 拼出 1 到 4 层路径', () => {
        const showParent = { show_parent: true };
        assert.deepEqual(fullText(['only'], showParent), ['仅一层']);
        assert.deepEqual(fullText(['child'], showParent), ['父/子']);
        assert.deepEqual(fullText(['child1'], showParent), ['父/子/子1']);
        assert.deepEqual(fullText(['child2'], showParent), ['父/子/子1/子2']);
    });

    it('多选按选中顺序返回两条路径', () => {
        assert.deepEqual(fullText(['child', 'sibling']), ['子', '子2']);
        assert.deepEqual(fullText(['child', 'sibling'], { show_parent: true, is_multiple: true }), ['父/子', '父/子2']);
    });

    it('跳过已删除的 id，悬空父级停在现存节点', () => {
        assert.deepEqual(fullText(['missing'], { show_parent: true }), []);
        assert.deepEqual(fullText(['child', 'missing'], { show_parent: true }), ['父/子']);
        assert.deepEqual(fullText(['orphan'], { show_parent: true }), ['孤']);
        assert.deepEqual(fullText(['blank']), []);
    });

    it('parent_id 成环时停在环上，不反复拼接', () => {
        assert.deepEqual(fullText(['loop-a'], { show_parent: true }), ['乙/甲']);
    });
});
