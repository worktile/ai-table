import {
    AI_TABLE_GRID_FIELD_SERVICE_MAP,
    AITable,
    AITableActions,
    AITableFieldDescriptionSetting,
    AITableFieldSetting,
    AITableQueries,
    FieldModelMap,
    isSystemField,
    createDefaultField
} from '@ai-table/grid';
import { ElementRef, Signal } from '@angular/core';
import _ from 'lodash';
import { ThyNotifyService } from 'ngx-tethys/notify';
import { Actions, validateCascadeSelectField, type FieldSaveResult } from '../action';
import { AIViewTable } from '../types';
import { generateCopyName } from '../utils';
import { AITableStateI18nKey, getStateI18nTextByKey } from '../utils/i18n';
import {
    AddFieldOptions,
    AITableField,
    AITableFieldType,
    AITableReferences,
    FieldValue,
    MemberSettings,
    SelectSettings,
    SetFieldOptions,
    SystemFieldTypes,
    idCreator,
    UpdateFieldValueOptions
} from '@ai-table/utils';

export const DividerMenuItem = {
    type: 'divider'
};

function notifySaveResult(notifyService: ThyNotifyService | undefined, result?: FieldSaveResult | void) {
    if (result && !result.success && result.error) {
        notifyService?.error(result.error);
    }
}

export const EditFieldPropertyItem = (aiTable: AITable, actions: AITableActions, references: AITableReferences) => ({
    type: 'editFieldProperty',
    name: getStateI18nTextByKey(aiTable, AITableStateI18nKey.editField),
    icon: 'edit',
    exec: (
        aiTable: AIViewTable,
        field: Signal<AITableField>,
        origin?: HTMLElement | ElementRef<any>,
        position?: { x: number; y: number },
        notifyService?: ThyNotifyService
    ) => {
        const fieldService = AI_TABLE_GRID_FIELD_SERVICE_MAP.get(aiTable);
        const copyField: AITableField = _.cloneDeep(field());
        if (origin && position) {
            const popoverRef = fieldService?.editFieldProperty(aiTable, {
                field: copyField,
                references,
                isUpdate: true,
                origin: origin!,
                position
            });
            if (popoverRef) {
                (popoverRef.componentInstance as AITableFieldSetting).setField.subscribe(({ fieldOptions }) => {
                    const result = updateFieldAndValues(aiTable, references, actions, fieldOptions);
                    notifySaveResult(notifyService, result);
                });
            }
            return popoverRef;
        }
        return undefined;
    }
});

export const updateFieldAndValues = (
    aiTable: AIViewTable,
    references: AITableReferences,
    actions: AITableActions,
    options: SetFieldOptions
) => {
    const originField = AITableQueries.getField(aiTable, options.path)!;
    const originFieldSettings = originField.settings as MemberSettings | SelectSettings;
    const field = options.field;
    const fieldSettings = field.settings as MemberSettings | SelectSettings;
    const isSameType = field.type === originField.type;
    const isSameMultiple = fieldSettings?.is_multiple === originFieldSettings?.is_multiple;

    const saveResult = Actions.setField(aiTable, options.field, options.path);
    if (!saveResult.success) {
        return saveResult;
    }

    if (!isSameType || !isSameMultiple) {
        const originFieldModel = FieldModelMap[originField?.type!];
        const fieldModel = FieldModelMap[field.type];

        let fieldValueOptions: UpdateFieldValueOptions[] = [];
        aiTable.records().forEach((record) => {
            let originCellValue: FieldValue;
            if (isSystemField(originField)) {
                originCellValue = AITableQueries.getSystemFieldValue(record, originField.type as SystemFieldTypes);
            } else {
                originCellValue = AITableQueries.getFieldValue(aiTable, [record._id, originField?._id!]);
            }

            const originTransformValue = originFieldModel.transformCellValue(originCellValue, {
                aiTable,
                field: originField
            });
            const originPlainText = originFieldModel.cellFullText(originTransformValue, originField, references)?.join(',');

            const originData = {
                field: originField,
                cellValue: originCellValue
            };
            const toFieldValue = aiTable.context?.aiFieldConfig()?.fieldRenderers?.[field.type]?.toFieldValue;
            const newFieldValue = fieldModel.toFieldValue(originPlainText, field, originData, references, toFieldValue);

            fieldValueOptions.push({
                path: [record._id, field._id],
                value: newFieldValue
            });
        });

        actions.updateFieldValues(fieldValueOptions);
    }
    return saveResult;
};

export const EditFieldDescriptionItem = (aiTable: AITable) => ({
    type: 'editFieldDescription',
    name: getStateI18nTextByKey(aiTable, AITableStateI18nKey.editFieldDescription),
    icon: 'info-circle',
    exec: (
        aiTable: AIViewTable,
        field: Signal<AITableField>,
        origin?: HTMLElement | ElementRef<any>,
        position?: { x: number; y: number }
    ) => {
        const fieldService = AI_TABLE_GRID_FIELD_SERVICE_MAP.get(aiTable);
        const copyField: AITableField = _.cloneDeep(field());
        if (origin && position) {
            const popoverRef = fieldService?.editFieldDescription(aiTable, {
                field: copyField,
                origin: origin!,
                position
            });
            if (popoverRef) {
                (popoverRef.componentInstance as AITableFieldDescriptionSetting).setFieldDescription.subscribe(
                    (description: string | null) => {
                        Actions.setField(aiTable, { description: description ?? undefined }, [copyField._id]);
                    }
                );
            }
            return popoverRef;
        }
        return undefined;
    }
});

export const CopyFieldPropertyItem = (aiTable: AITable, actions: AITableActions) => {
    const name = getStateI18nTextByKey(aiTable, AITableStateI18nKey.copyField);
    return {
        type: 'copyFieldProperty',
        name,
        icon: 'copy',
        exec: (
            aiTable: AIViewTable,
            field: Signal<AITableField>,
            _origin?: unknown,
            _position?: unknown,
            notifyService?: ThyNotifyService
        ) => {
            const fields = aiTable.fields() || [];
            const maxFields = aiTable.context?.maxFields();
            if (maxFields && fields.length >= maxFields) {
                return;
            }
            const allFieldNames = fields.map((item) => item.name);
            const copyName = field().name;
            let newFieldName = generateCopyName(aiTable, allFieldNames, copyName);

            const copiedField: AITableField = {
                ..._.omit(field(), 'path'),
                _id: idCreator(),
                name: newFieldName
            };
            const validation = validateCascadeSelectField(aiTable, copiedField, copiedField.type);
            if (!validation.success) {
                notifySaveResult(notifyService, validation);
                return;
            }
            const fieldOptions: AddFieldOptions = {
                originId: field()._id,
                isDuplicate: true,
                defaultValue: copiedField
            };
            const saveResult = actions.addField(fieldOptions);
            notifySaveResult(notifyService, saveResult);
        },
        disabled: () => {
            const fieldLength = aiTable.fields()?.length || 0;
            const maxFields = aiTable.context?.maxFields();
            return maxFields ? fieldLength >= maxFields : false;
        }
    };
};

export const AddFieldBeforeItem = (aiTable: AITable, actions: AITableActions, references: AITableReferences) => {
    const name = getStateI18nTextByKey(aiTable, AITableStateI18nKey.addFieldBefore);
    return {
        type: 'addFieldBefore',
        name,
        icon: 'left-insert',
        exec: (
            aiTable: AIViewTable,
            field: Signal<AITableField>,
            origin?: HTMLElement | ElementRef<any>,
            position?: { x: number; y: number },
            notifyService?: ThyNotifyService
        ) => {
            const fields = aiTable.fields() || [];
            const maxFields = aiTable.context?.maxFields();
            if (maxFields && fields.length >= maxFields) {
                return;
            }
            const fieldService = AI_TABLE_GRID_FIELD_SERVICE_MAP.get(aiTable);
            const defaultField = createDefaultField(aiTable, AITableFieldType.text);
            const targetFieldId = field()._id;
            if (origin && position) {
                const popoverRef = fieldService?.editFieldProperty(aiTable, {
                    field: defaultField,
                    references,
                    isUpdate: false,
                    origin: origin!,
                    position
                });
                if (popoverRef) {
                    (popoverRef.componentInstance as AITableFieldSetting).addField.subscribe((fieldValue) => {
                        const validation = validateCascadeSelectField(aiTable, fieldValue, fieldValue.type);
                        if (!validation.success) {
                            notifySaveResult(notifyService, validation);
                            return;
                        }
                        const fieldOptions: AddFieldOptions = {
                            beforeItemId: targetFieldId,
                            defaultValue: fieldValue
                        };
                        const saveResult = actions.addField(fieldOptions);
                        notifySaveResult(notifyService, saveResult);
                    });
                }
                return popoverRef;
            }
            return undefined;
        },
        disabled: () => {
            const fieldLength = aiTable.fields()?.length || 0;
            const maxFields = aiTable.context?.maxFields();
            return maxFields ? fieldLength >= maxFields : false;
        }
    };
};

export const AddFieldAfterItem = (aiTable: AITable, actions: AITableActions, references: AITableReferences) => {
    const name = getStateI18nTextByKey(aiTable, AITableStateI18nKey.addFieldAfter);
    return {
        type: 'addFieldAfter',
        name,
        icon: 'right-insert',
        exec: (
            aiTable: AIViewTable,
            field: Signal<AITableField>,
            origin?: HTMLElement | ElementRef<any>,
            position?: { x: number; y: number },
            notifyService?: ThyNotifyService
        ) => {
            const fields = aiTable.fields() || [];
            const maxFields = aiTable.context?.maxFields();
            if (maxFields && fields.length >= maxFields) {
                return;
            }
            const fieldService = AI_TABLE_GRID_FIELD_SERVICE_MAP.get(aiTable);
            const defaultField = createDefaultField(aiTable, AITableFieldType.text);
            const targetFieldId = field()._id;
            if (origin && position) {
                const popoverRef = fieldService?.editFieldProperty(aiTable, {
                    field: defaultField,
                    references,
                    isUpdate: false,
                    origin: origin!,
                    position
                });
                if (popoverRef) {
                    (popoverRef.componentInstance as AITableFieldSetting).addField.subscribe((fieldValue) => {
                        const validation = validateCascadeSelectField(aiTable, fieldValue, fieldValue.type);
                        if (!validation.success) {
                            notifySaveResult(notifyService, validation);
                            return;
                        }
                        const fieldOptions: AddFieldOptions = {
                            afterItemId: targetFieldId,
                            defaultValue: fieldValue
                        };
                        const saveResult = actions.addField(fieldOptions);
                        notifySaveResult(notifyService, saveResult);
                    });
                }
                return popoverRef;
            }
            return undefined;
        },
        disabled: () => {
            const fieldLength = aiTable.fields()?.length || 0;
            const maxFields = aiTable.context?.maxFields();
            return maxFields ? fieldLength >= maxFields : false;
        }
    };
};
