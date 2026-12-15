import { computed, signal } from '@angular/core';
import {
    AITableField,
    AITableFieldType,
    AITableViewField,
    AITableViewRecord,
    CascadeSelectOption,
    CascadeSelectSettings,
    AITableReferences,
    AITableFilterLogical,
    AITableFilterOperation
} from '@ai-table/utils';
import { AIViewTable } from '../types/ai-table';
import { withState } from '../plugins/state.plugin';
import { Actions } from './index';
import { addFields } from '../utils/field/add-fields';
import { updateFieldAndValues } from '../constants/field-menu-item';
import { getDefaultRecordValues } from '../utils/record/add-records';
import { checkConditions } from '../utils/record/filter';

function createCascadeField(options: CascadeSelectOption[], isMultiple = false): AITableViewField {
    return {
        _id: 'cascade-field',
        name: '级联',
        type: AITableFieldType.cascadeSelect,
        settings: {
            is_multiple: isMultiple,
            options
        }
    } as AITableViewField;
}

function createMockTable(config: {
    fields: AITableViewField[];
    records?: AITableViewRecord[];
    maxSelectOptions?: number;
    viewSettings?: any;
}): AIViewTable {
    const fields = signal(config.fields);
    const records = signal(config.records || []);
    const views = signal([
        {
            _id: 'view-1',
            name: '表格视图',
            type: 'grid',
            positions: {},
            settings: config.viewSettings || {}
        } as any
    ]);
    const activeViewId = signal('view-1');
    const fieldsMap = computed(() => {
        const map: Record<string, AITableViewField> = {};
        fields().forEach((field) => {
            map[field._id] = field;
        });
        return map;
    });
    const recordsMap = computed(() => {
        const map: Record<string, AITableViewRecord> = {};
        records().forEach((record) => {
            map[record._id] = record;
        });
        return map;
    });
    const viewsMap = computed(() => {
        const map: Record<string, any> = {};
        views().forEach((view: any) => {
            map[view._id] = view;
        });
        return map;
    });
    const context = {
        maxSelectOptions: signal(config.maxSelectOptions),
        maxFields: signal(undefined),
        aiFieldConfig: () => ({})
    } as any;
    const table = {
        fields,
        records,
        views,
        activeViewId,
        fieldsMap,
        recordsMap,
        viewsMap,
        context,
        onChange: jasmine.createSpy('onChange')
    } as unknown as AIViewTable;
    return withState(table) as AIViewTable;
}

describe('级联列保存校验', () => {
    const overLimitOptions: CascadeSelectOption[] = [
        { _id: 'p1', text: '父1' },
        { _id: 'c1', text: '子1', parent_id: 'p1' },
        { _id: 'c2', text: '子2', parent_id: 'p1' }
    ];

    it('setField 超限时返回错误并保留原配置和单元格值，不写入动作', () => {
        const originField = createCascadeField(
            [
                { _id: 'p1', text: '父1' },
                { _id: 'c1', text: '子1', parent_id: 'p1' }
            ],
            false
        );
        const record = {
            _id: 'record-1',
            short_id: '1',
            values: { [originField._id]: ['c1'] },
            positions: { 'view-1': 0 }
        } as unknown as AITableViewRecord;
        const table = createMockTable({ fields: [originField], records: [record], maxSelectOptions: 2 });
        const originSettings = JSON.parse(JSON.stringify(originField.settings));

        const result = Actions.setField(
            table,
            {
                ...originField,
                settings: {
                    ...(originField.settings as CascadeSelectSettings),
                    options: overLimitOptions
                }
            },
            [originField._id]
        );

        expect(result.success).toBeFalse();
        expect(result.error).toContain('选项数量不能超过');
        expect(result.error).toContain('2');
        expect(result.count).toBe(3);
        expect(result.maxCount).toBe(2);
        expect(table.fields()[0].settings).toEqual(originSettings);
        expect(table.records()[0].values[originField._id]).toEqual(['c1']);
        expect(table.actions.length).toBe(0);
        expect((table.onChange as jasmine.Spy).calls.count()).toBe(0);
    });

    it('单选和多选共用 aiMaxSelectOptions 上限，父级和子级合并计数', () => {
        const single = createCascadeField(overLimitOptions, false);
        const singleTable = createMockTable({ fields: [single], maxSelectOptions: 2 });
        const singleResult = Actions.setField(singleTable, single, [single._id]);
        expect(singleResult.success).toBeFalse();
        expect(singleTable.actions.length).toBe(0);

        const multi = createCascadeField(overLimitOptions, true);
        const multiTable = createMockTable({ fields: [multi], maxSelectOptions: 2 });
        const multiResult = Actions.setField(multiTable, multi, [multi._id]);
        expect(multiResult.success).toBeFalse();
        expect(multiTable.actions.length).toBe(0);

        const withinLimit = createCascadeField(overLimitOptions.slice(0, 2), true);
        const validTable = createMockTable({ fields: [withinLimit], maxSelectOptions: 2 });
        const validResult = Actions.setField(validTable, withinLimit, [withinLimit._id]);
        expect(validResult.success).toBeTrue();
        expect(validTable.actions.length).toBe(1);
    });

    it('addFields 超限时不新增字段也不写入动作', () => {
        const table = createMockTable({ fields: [], maxSelectOptions: 2 });
        const newField = createCascadeField(overLimitOptions, false);

        const result = addFields(table, {
            defaultValue: newField as unknown as AITableField,
            count: 1
        });

        expect(result?.success).toBeFalse();
        expect(result?.error).toContain('选项数量不能超过');
        expect(table.fields().length).toBe(0);
        expect(table.actions.length).toBe(0);
        expect((table.onChange as jasmine.Spy).calls.count()).toBe(0);
    });

    it('updateFieldAndValues 保存失败时不更新原字段和单元格值', () => {
        const selectField = {
            _id: 'cascade-field',
            name: '选项',
            type: AITableFieldType.select,
            settings: {
                is_multiple: false,
                options: [{ _id: 'opt-1', text: '选项1' }]
            }
        } as AITableViewField;
        const record = {
            _id: 'record-1',
            short_id: '1',
            values: { [selectField._id]: ['opt-1'] },
            positions: { 'view-1': 0 }
        } as unknown as AITableViewRecord;
        const table = createMockTable({ fields: [selectField], records: [record], maxSelectOptions: 2 });
        const cascadeField = createCascadeField(overLimitOptions, false);

        const result = updateFieldAndValues(table, {} as AITableReferences, Actions as any, {
            field: cascadeField,
            path: [cascadeField._id]
        });

        expect(result?.success).toBeFalse();
        expect(table.fields()[0].type).toBe(AITableFieldType.select);
        expect(table.records()[0].values[selectField._id]).toEqual(['opt-1']);
        expect(table.actions.length).toBe(0);
    });
});

describe('级联列属性转换与单多选切换', () => {
    const cascadeOptions: CascadeSelectOption[] = [
        { _id: 'jilin', text: '吉林' },
        { _id: 'chaoyang', text: '朝阳', parent_id: 'jilin' },
        { _id: 'beijing', text: '北京' },
        { _id: 'chaoyang-bj', text: '朝阳', parent_id: 'beijing' }
    ];

    function createRecord(values: Record<string, any>): AITableViewRecord {
        return {
            _id: 'record-1',
            short_id: '1',
            values,
            positions: { 'view-1': 0 }
        } as unknown as AITableViewRecord;
    }

    function boundActions(table: AIViewTable) {
        return {
            ...Actions,
            updateFieldValues: (options: any) => Actions.updateFieldValues(table, options)
        } as any;
    }

    it('多选列表按展示文本转为单选/多选普通列', () => {
        const originField = createCascadeField(cascadeOptions, true);
        originField.settings = { ...(originField.settings as CascadeSelectSettings), show_parent: true };
        const record = createRecord({ [originField._id]: ['chaoyang-bj', 'chaoyang'] });
        const table = createMockTable({ fields: [originField], records: [record] });

        const targetSelect = {
            _id: originField._id,
            name: '地区',
            type: AITableFieldType.select,
            settings: {
                is_multiple: true,
                options: [
                    { _id: 'opt-jl-cy', text: '吉林/朝阳' },
                    { _id: 'opt-bj-cy', text: '北京/朝阳' }
                ]
            }
        } as AITableViewField;

        const result = updateFieldAndValues(table, {} as AITableReferences, boundActions(table), {
            field: targetSelect,
            path: [targetSelect._id]
        });

        expect(result?.success).toBeTrue();
        expect(table.fields()[0].type).toBe(AITableFieldType.select);
        expect(table.records()[0].values[originField._id]).toEqual(['opt-bj-cy', 'opt-jl-cy']);
    });

    it('多选切单选时保留选项树并从选中顺序中取第一个有效节点 id', () => {
        const originField = createCascadeField(cascadeOptions, true);
        const record = createRecord({ [originField._id]: ['missing', 'chaoyang-bj', 'chaoyang'] });
        const table = createMockTable({ fields: [originField], records: [record] });
        const targetSingle = createCascadeField(cascadeOptions, false);

        const result = updateFieldAndValues(table, {} as AITableReferences, boundActions(table), {
            field: targetSingle,
            path: [targetSingle._id]
        });

        expect(result?.success).toBeTrue();
        expect((table.fields()[0].settings as CascadeSelectSettings).is_multiple).toBeFalse();
        expect((table.fields()[0].settings as CascadeSelectSettings).options).toEqual(cascadeOptions);
        expect(table.records()[0].values[originField._id]).toEqual(['chaoyang-bj']);
    });

    it('单选切多选时保留原选项树和节点 id', () => {
        const originField = createCascadeField(cascadeOptions, false);
        const record = createRecord({ [originField._id]: ['chaoyang'] });
        const table = createMockTable({ fields: [originField], records: [record] });
        const targetMulti = createCascadeField(cascadeOptions, true);

        const result = updateFieldAndValues(table, {} as AITableReferences, boundActions(table), {
            field: targetMulti,
            path: [targetMulti._id]
        });

        expect(result?.success).toBeTrue();
        expect((table.fields()[0].settings as CascadeSelectSettings).is_multiple).toBeTrue();
        expect((table.fields()[0].settings as CascadeSelectSettings).options).toEqual(cascadeOptions);
        expect(table.records()[0].values[originField._id]).toEqual(['chaoyang']);
    });
});

describe('级联筛选视图新增行预填', () => {
    const field = createCascadeField(
        [
            { _id: 'jilin', text: '吉林' },
            { _id: 'chaoyang', text: '朝阳', parent_id: 'jilin' }
        ],
        true
    );

    it('且逻辑下单一属于指定节点条件时预填筛选节点 id', () => {
        const table = createMockTable({
            fields: [field],
            viewSettings: {
                condition_logical: AITableFilterLogical.and,
                conditions: [
                    {
                        field_id: field._id,
                        operation: AITableFilterOperation.in,
                        value: ['chaoyang']
                    }
                ]
            }
        });

        const values = getDefaultRecordValues(table);
        expect(values[field._id]).toEqual(['chaoyang']);
        const record = {
            _id: 'new-record',
            short_id: '',
            values,
            positions: {}
        } as unknown as AITableViewRecord;
        expect(
            checkConditions(table, table.fields() as AITableViewField[], record, {
                condition_logical: AITableFilterLogical.and,
                conditions: [
                    {
                        field_id: field._id,
                        operation: AITableFilterOperation.in,
                        value: ['chaoyang']
                    }
                ]
            })
        ).toBeTrue();
    });

    it('预填时过滤不存在的节点、不可选择的父节点并去重', () => {
        const table = createMockTable({
            fields: [field],
            viewSettings: {
                condition_logical: AITableFilterLogical.and,
                conditions: [
                    {
                        field_id: field._id,
                        operation: AITableFilterOperation.in,
                        value: ['missing', 'jilin', 'chaoyang', 'chaoyang', 123]
                    }
                ]
            }
        });
        expect(getDefaultRecordValues(table)[field._id]).toEqual(['chaoyang']);

        const noValidTable = createMockTable({
            fields: [field],
            viewSettings: {
                condition_logical: AITableFilterLogical.and,
                conditions: [
                    {
                        field_id: field._id,
                        operation: AITableFilterOperation.in,
                        value: ['missing', 'jilin']
                    }
                ]
            }
        });
        expect(getDefaultRecordValues(noValidTable)[field._id]).toEqual([]);

        const allowParentField = {
            ...field,
            settings: {
                ...(field.settings as CascadeSelectSettings),
                allow_select_parent: true
            }
        } as AITableViewField;
        const allowParentTable = createMockTable({
            fields: [allowParentField],
            viewSettings: {
                condition_logical: AITableFilterLogical.and,
                conditions: [
                    {
                        field_id: field._id,
                        operation: AITableFilterOperation.in,
                        value: ['jilin', 'missing', 'chaoyang', 'jilin']
                    }
                ]
            }
        });
        expect(getDefaultRecordValues(allowParentTable)[field._id]).toEqual(['jilin', 'chaoyang']);
    });

    it('单选预填取第一个有效节点', () => {
        const singleField = createCascadeField(
            [
                { _id: 'jilin', text: '吉林' },
                { _id: 'chaoyang', text: '朝阳', parent_id: 'jilin' }
            ],
            false
        );
        const table = createMockTable({
            fields: [singleField],
            viewSettings: {
                condition_logical: AITableFilterLogical.and,
                conditions: [
                    {
                        field_id: singleField._id,
                        operation: AITableFilterOperation.in,
                        value: ['missing', 'jilin', 'chaoyang']
                    }
                ]
            }
        });
        expect(getDefaultRecordValues(table)[singleField._id]).toEqual(['chaoyang']);
    });

    it('或逻辑或同字段多条件时不预填', () => {
        const orTable = createMockTable({
            fields: [field],
            viewSettings: {
                condition_logical: AITableFilterLogical.or,
                conditions: [
                    {
                        field_id: field._id,
                        operation: AITableFilterOperation.in,
                        value: ['chaoyang']
                    }
                ]
            }
        });
        expect(getDefaultRecordValues(orTable)[field._id]).toEqual([]);

        const multiConditionTable = createMockTable({
            fields: [field],
            viewSettings: {
                condition_logical: AITableFilterLogical.and,
                conditions: [
                    {
                        field_id: field._id,
                        operation: AITableFilterOperation.in,
                        value: ['chaoyang']
                    },
                    {
                        field_id: field._id,
                        operation: AITableFilterOperation.exists,
                        value: null
                    }
                ]
            }
        });
        expect(getDefaultRecordValues(multiConditionTable)[field._id]).toEqual([]);
    });
});
