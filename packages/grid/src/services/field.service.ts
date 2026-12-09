import { Injectable } from '@angular/core';
import { ThyPopover } from 'ngx-tethys/popover';
import { AITableFieldDescriptionSetting, AITableFieldSetting } from '../components';
import { AITableFieldMenu } from '../components/field-menu/field-menu.component';
import { AITable } from '../core';
import { AIFieldConfig, AITableEditFieldDescriptionOptions, AITableEditFieldOptions, AITableFieldMenuOptions } from '../types';

export const AI_TABLE_GRID_FIELD_SERVICE_MAP = new WeakMap<AITable, AITableGridFieldService>();

@Injectable()
export class AITableGridFieldService {
    aiFieldConfig: AIFieldConfig | undefined;

    constructor(private thyPopover: ThyPopover) {}

    initAIFieldConfig(aiFieldConfig: AIFieldConfig | undefined) {
        this.aiFieldConfig = aiFieldConfig;
    }

    editFieldProperty(aiTable: AITable, options: AITableEditFieldOptions) {
        const { field, isUpdate, origin, position, references } = options;
        const component = this.aiFieldConfig?.fieldSettingComponent ?? AITableFieldSetting;
        return this.thyPopover.open(component, {
            origin,
            originPosition: position,
            placement: 'bottomLeft',
            manualClosure: true,
            originActiveClass: undefined,
            height: 'auto',
            panelClass: 'ai-table-field-setting-panel',
            initialState: {
                aiTable,
                aiReferences: references,
                aiEditField: field,
                isUpdate
            }
        });
    }

    editFieldDescription(aiTable: AITable, options: AITableEditFieldDescriptionOptions) {
        const { field, origin, position } = options;
        return this.thyPopover.open(AITableFieldDescriptionSetting, {
            origin,
            originPosition: position,
            placement: 'bottomLeft',
            manualClosure: true,
            originActiveClass: undefined,
            height: 'auto',
            panelClass: 'ai-table-field-description-panel',
            initialState: {
                aiTable,
                aiEditField: field
            }
        });
    }

    openFieldMenu(aiTable: AITable, options: AITableFieldMenuOptions) {
        const { origin, editOrigin, position, fieldId, fieldMenus, execMenuCallback } = options;
        const ref = this.thyPopover.open(AITableFieldMenu, {
            origin,
            originPosition: position,
            placement: 'bottomLeft',
            originActiveClass: undefined,
            insideClosable: true,
            initialState: {
                origin: editOrigin,
                position: options.editFieldPosition,
                aiTable,
                fieldId,
                fieldMenus,
                execMenuCallback
            }
        });
        return ref;
    }
}
