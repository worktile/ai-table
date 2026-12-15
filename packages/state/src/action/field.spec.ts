import { computed, signal } from '@angular/core';
import {
    AITableField,
    AITableFieldType,
    AITableViewField,
    AITableViewRecord,
    CascadeSelectOption,
    CascadeSelectSettings,
    AITableReferences
} from '@ai-table/utils';
import { AIViewTable } from '../types/ai-table';
import { withState } from '../plugins/state.plugin';
import { Actions } from './index';
import { addFields } from '../utils/field/add-fields';
import { updateFieldAndValues } from '../constants/field-menu-item';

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
}): AIViewTable {
    const fields = signal(config.fields);
    const records = signal(config.records || []);
    const views = signal([
        {
            _id: 'view-1',
            name: '表格视图',
            type: 'grid',
            positions: {},
            settings: {}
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
    const context = {
        maxSelectOptions: signal(config.maxSelectOptions),
        maxFields: signal(undefined)
    } as any;
    const table = {
        fields,
        records,
        views,
        activeViewId,
        fieldsMap,
        recordsMap,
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
