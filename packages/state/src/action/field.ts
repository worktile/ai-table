import { AITableQueries } from '@ai-table/grid';
import {
    ActionName,
    AddFieldAction,
    RemoveFieldAction,
    SetFieldAction,
    AITableViewField,
    AITableField,
    AITableFieldType,
    CascadeSelectFieldBase,
    CascadeSelectSettings,
    FieldModelBaseMap,
    IdPath,
    AITableFieldStatType
} from '@ai-table/utils';
import { AIViewTable } from '../types/ai-table';
import { AITableStateI18nKey, getStateI18nTextByKey } from '../utils/i18n';

export interface FieldSaveResult {
    success: boolean;
    error?: string;
    count?: number;
    maxCount?: number;
}

export function validateCascadeSelectField(
    aiTable: AIViewTable,
    field: Partial<AITableField>,
    type: AITableField['type'] | undefined = field.type
): FieldSaveResult {
    if (type !== AITableFieldType.cascadeSelect || !field.settings) {
        return { success: true };
    }
    const maxCount = aiTable.context?.maxSelectOptions();
    const model = FieldModelBaseMap[AITableFieldType.cascadeSelect];
    if (!(model instanceof CascadeSelectFieldBase)) {
        return { success: true };
    }
    const validation = model.validateOptions(field.settings as CascadeSelectSettings, maxCount);
    if (validation.valid) {
        return { success: true };
    }
    const template = getStateI18nTextByKey(aiTable, AITableStateI18nKey.cascadeSelectOptionsLimit);
    const error = template
        .replace(/\{\{?\s*max\s*\}?\}/g, String(validation.maxCount ?? ''))
        .replace(/\{\{?\s*count\s*\}?\}/g, String(validation.count));
    console.error(error);
    return {
        success: false,
        error,
        count: validation.count,
        maxCount: validation.maxCount
    };
}

export function addField(
    aiTable: AIViewTable,
    field: AITableField,
    originId?: string,
    isDuplicate?: boolean
): FieldSaveResult {
    const validation = validateCascadeSelectField(aiTable, field, field.type);
    if (!validation.success) {
        return validation;
    }
    const operation: AddFieldAction = {
        type: ActionName.AddField,
        field,
        originId,
        isDuplicate
    };
    const existField = aiTable.fields().some((item) => {
        return item._id === field._id;
    });
    if (existField) {
        console.error(`Field with id ${field._id} already exists.`, field);
        throw new Error(`Field with id ${field._id} already exists.`);
    }
    aiTable.apply(operation);
    return { success: true };
}

export function setFieldWidth(aiTable: AIViewTable, path: IdPath, width: number) {
    const field = AITableQueries.getField(aiTable, path) as AITableViewField;
    return setField(aiTable, { widths: { ...field.widths, [aiTable.activeViewId()]: width } }, [field._id]);
}

export function setFieldStatType(aiTable: AIViewTable, path: IdPath, statType: AITableFieldStatType) {
    const field = AITableQueries.getField(aiTable, path) as AITableViewField;
    return setField(aiTable, { stat_types: { ...field.stat_types, [aiTable.activeViewId()]: statType } }, [field._id]);
}

export function removeField(aiTable: AIViewTable, path: IdPath) {
    const operation: RemoveFieldAction = {
        type: ActionName.RemoveField,
        path
    };
    aiTable.apply(operation);
}

export function buildSetFieldAction<T extends AITableViewField = AITableViewField>(
    aiTable: AIViewTable,
    value: Partial<T>,
    path: IdPath
): SetFieldAction | null {
    const field = AITableQueries.getField(aiTable, path) as T;
    if (field) {
        const properties: Partial<T> = {};
        const newProperties: Partial<T> = {};
        for (const key in value) {
            const k = key as keyof T;
            if (JSON.stringify(field[k]) !== JSON.stringify(value[k])) {
                if (field.hasOwnProperty(k)) {
                    properties[k] = field[k] as any;
                }
                if (newProperties[k] !== null) {
                    newProperties[k] = value[k] as any;
                }
            }
        }
        const operation: SetFieldAction = {
            type: ActionName.SetField,
            properties,
            newProperties,
            path
        };
        return operation;
    }
    return null;
}

export function setField<T extends AITableViewField = AITableViewField>(
    aiTable: AIViewTable,
    value: Partial<T>,
    path: IdPath
): FieldSaveResult {
    const current = AITableQueries.getField(aiTable, path);
    const validation = validateCascadeSelectField(aiTable, value, value.type ?? current?.type);
    if (!validation.success) {
        return validation;
    }
    const action = buildSetFieldAction(aiTable, value, path);
    if (action) {
        aiTable.apply(action);
    }
    return { success: true };
}

export const FieldActions = {
    addField,
    removeField,
    setField,
    setFieldWidth,
    setFieldStatType
};
