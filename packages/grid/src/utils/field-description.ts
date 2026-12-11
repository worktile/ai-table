import { signal } from '@angular/core';
import { AITableField } from '@ai-table/utils';
import { AITable } from '../core';
import { AITableFieldMenuItem } from '../types/field';

export function findEditableFieldDescriptionMenu(
    fieldMenus: AITableFieldMenuItem[],
    aiTable: AITable,
    field: AITableField,
    readonly: boolean
): AITableFieldMenuItem | undefined {
    if (readonly) {
        return undefined;
    }
    const editDescriptionMenu = fieldMenus.find((menu) => menu.type === 'editFieldDescription');
    if (!editDescriptionMenu?.exec) {
        return undefined;
    }
    const fieldSignal = signal(field);
    if (editDescriptionMenu.hidden?.(aiTable, fieldSignal) || editDescriptionMenu.disabled?.(aiTable, fieldSignal)) {
        return undefined;
    }
    return editDescriptionMenu;
}

export function getEventTargetRect(event: Event): DOMRect {
    const target = (event.currentTarget as HTMLElement) || (event.target as HTMLElement);
    return target.getBoundingClientRect();
}
