import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AITableField, AITableFieldType, CascadeSelectOption, CascadeSelectSettings, FieldValue, SelectFieldValue } from '../../types';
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

describe('CascadeSelectFieldBase 写入', () => {
    const model = FieldModelBaseMap[AITableFieldType.cascadeSelect] as CascadeSelectFieldBase;
    const tree: CascadeSelectOption[] = [
        { _id: 'jilin', text: '吉林' },
        { _id: 'chaoyang', text: '朝阳', parent_id: 'jilin' },
        { _id: 'beijing', text: '北京' },
        { _id: 'chaoyang-bj', text: '朝阳', parent_id: 'beijing' },
        { _id: 'dup-a', text: '重复' },
        { _id: 'dup-b', text: '重复' }
    ];

    function field(settings: Partial<CascadeSelectSettings> = {}): AITableField {
        return {
            _id: 'region',
            name: '地区',
            type: AITableFieldType.cascadeSelect,
            settings: {
                options: tree,
                show_parent: true,
                ...settings
            }
        };
    }

    function stored(plainText: string, originValue: FieldValue, settings: Partial<CascadeSelectSettings> = {}): SelectFieldValue | null {
        const target = field(settings);
        return model.toStoredValue(plainText, target, {
            field: target,
            cellValue: originValue
        });
    }

    it('同列粘贴沿用仍然有效的节点 id，空值写成空数组', () => {
        assert.deepEqual(stored('吉林/朝阳', ['chaoyang']), ['chaoyang']);
        assert.deepEqual(stored('朝阳', ['chaoyang', 'chaoyang-bj'], { is_multiple: true }), ['chaoyang', 'chaoyang-bj']);
        assert.deepEqual(stored('', []), []);
        assert.deepEqual(stored('', null), []);
        assert.deepEqual(stored('吉林/朝阳,北京/朝阳', ['missing', 'chaoyang']), ['chaoyang']);
    });

    it('多选改单选时保留第一个有效 id', () => {
        assert.deepEqual(stored('吉林/朝阳,北京/朝阳', ['chaoyang', 'chaoyang-bj'], { is_multiple: false }), ['chaoyang']);
    });

    it('纯文本只接受唯一路径', () => {
        const target = field({ is_multiple: true });
        assert.deepEqual(model.toStoredValue('吉林/朝阳,北京/朝阳', target, null), ['chaoyang', 'chaoyang-bj']);
        assert.equal(model.toStoredValue('朝阳', target, null), null);
        assert.equal(model.toStoredValue('重复', target, null), null);
        assert.deepEqual(model.toStoredValue('吉林/朝阳', field({ is_multiple: false }), null), ['chaoyang']);
    });

    it('跨列粘贴按完整路径唯一匹配目标节点 id', () => {
        const source = {
            _id: 'source-region',
            name: '来源地区',
            type: AITableFieldType.cascadeSelect,
            settings: {
                options: [
                    { _id: 'src-jilin', text: '吉林' },
                    { _id: 'src-chaoyang-jl', text: '朝阳', parent_id: 'src-jilin' },
                    { _id: 'src-beijing', text: '北京' },
                    { _id: 'src-chaoyang-bj', text: '朝阳', parent_id: 'src-beijing' },
                    { _id: 'src-dup-a', text: '重复' },
                    { _id: 'src-dup-b', text: '重复' }
                ]
            } as CascadeSelectSettings
        } as AITableField;
        const target = field({ is_multiple: true });
        const resolve = (value: FieldValue, targetField = target) =>
            model.toStoredValue('', targetField, { field: source, cellValue: value });

        assert.deepEqual(resolve(['src-chaoyang-jl', 'src-chaoyang-bj']), ['chaoyang', 'chaoyang-bj']);
        assert.deepEqual(resolve(['src-chaoyang-jl']), ['chaoyang']);
        assert.deepEqual(resolve(['src-chaoyang-jl'], field({ is_multiple: false })), ['chaoyang']);
        assert.equal(resolve(['src-dup-a']), null);
        assert.deepEqual(resolve([]), []);
        assert.deepEqual(resolve(null), []);

        const ambiguousTarget = field({
            is_multiple: true,
            options: [
                { _id: 'p', text: '父' },
                { _id: 'c1', text: '子', parent_id: 'p' },
                { _id: 'c2', text: '子', parent_id: 'p' }
            ]
        });
        const ambiguousSource = {
            _id: 'ambiguous-source',
            name: '来源',
            type: AITableFieldType.cascadeSelect,
            settings: {
                options: [
                    { _id: 'sp', text: '父' },
                    { _id: 'sc', text: '子', parent_id: 'sp' }
                ]
            } as CascadeSelectSettings
        } as AITableField;
        assert.equal(model.toStoredValue('', ambiguousTarget, { field: ambiguousSource, cellValue: ['sc'] }), null);
    });

    it('纯文本包含无法唯一匹配的路径时跳过整格', () => {
        const target = field({ is_multiple: true });
        assert.equal(model.toStoredValue('吉林/朝阳,不存在', target, null), null);
        assert.deepEqual(model.toStoredValue('', target, null), []);
    });

    it('跨列粘贴不直接复用同 id 节点，而是按完整路径匹配目标节点', () => {
        const source = {
            _id: 'source-region',
            name: '来源地区',
            type: AITableFieldType.cascadeSelect,
            settings: {
                options: [
                    { _id: 'shared', text: '甲' },
                    { _id: 'src-child', text: '乙', parent_id: 'shared' }
                ]
            } as CascadeSelectSettings
        } as AITableField;
        const target = field({
            is_multiple: true,
            allow_select_parent: true,
            options: [
                { _id: 'shared', text: '丙' },
                { _id: 't-root', text: '甲' },
                { _id: 't-child', text: '乙', parent_id: 't-root' }
            ]
        });

        assert.deepEqual(model.toStoredValue('', target, { field: source, cellValue: ['shared'] }), ['t-root']);
        assert.deepEqual(model.toStoredValue('', target, { field: source, cellValue: ['src-child'] }), ['t-child']);
    });

    it('多选粘贴与纯文本写入按顺序去重', () => {
        const target = field({ is_multiple: true });
        assert.deepEqual(model.toStoredValue('吉林/朝阳,吉林/朝阳', target, null), ['chaoyang']);
        assert.deepEqual(stored('吉林/朝阳,吉林/朝阳', ['chaoyang', 'chaoyang'], { is_multiple: true }), ['chaoyang']);
    });

    it('未允许选择父层级时拒绝父节点，开启后允许写入父节点', () => {
        const target = field({ is_multiple: true, allow_select_parent: false });
        assert.equal(model.toStoredValue('吉林', target, null), null);
        assert.equal(model.toStoredValue('', target, { field: target, cellValue: ['jilin'] }), null);

        const source = {
            _id: 'source-region',
            name: '来源地区',
            type: AITableFieldType.cascadeSelect,
            settings: { options: tree } as CascadeSelectSettings
        } as AITableField;
        assert.equal(model.toStoredValue('', target, { field: source, cellValue: ['jilin'] }), null);

        const allowParentTarget = field({ is_multiple: true, allow_select_parent: true });
        assert.deepEqual(model.toStoredValue('吉林', allowParentTarget, null), ['jilin']);
        assert.deepEqual(model.toStoredValue('', allowParentTarget, { field: allowParentTarget, cellValue: ['jilin'] }), ['jilin']);
    });

    it('getDisplayTextMap 按展示设置生成全部节点文本映射', () => {
        const textMap = model.getDisplayTextMap(field({ show_parent: false }));
        assert.equal(textMap.get('jilin'), '吉林');
        assert.equal(textMap.get('chaoyang'), '朝阳');
        assert.equal(textMap.has('missing'), false);

        const pathMap = model.getDisplayTextMap(field({ show_parent: true }));
        assert.equal(pathMap.get('jilin'), '吉林');
        assert.equal(pathMap.get('chaoyang'), '吉林/朝阳');
        assert.equal(pathMap.get('chaoyang-bj'), '北京/朝阳');
    });

    it('按 aiMaxSelectOptions 校验选项总数，不截断选项', () => {
        const settings = field().settings as CascadeSelectSettings;
        const overLimit = model.validateOptions(settings, 2);
        assert.equal(overLimit.valid, false);
        assert.equal(overLimit.count, tree.length);
        assert.equal(overLimit.maxCount, 2);
        assert.equal(settings.options.length, tree.length);

        const withinLimit = model.validateOptions(settings, tree.length);
        assert.equal(withinLimit.valid, true);
        assert.equal(withinLimit.count, tree.length);
        assert.equal(withinLimit.maxCount, tree.length);

        const noLimit = model.validateOptions(settings, null);
        assert.equal(noLimit.valid, true);
        assert.equal(noLimit.maxCount, undefined);
        assert.equal(model.validateOptions(settings, 99).valid, true);
        assert.equal(model.validateOptions({ ...settings, options: [] }, 0).valid, true);
    });
});
