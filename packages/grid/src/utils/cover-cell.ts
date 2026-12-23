import { AIRecordFieldIdPath } from '@ai-table/utils';
import { AITable, Coordinate } from '../core';
import { ComponentMap } from '../renderer/components/cells/cells';
import { getDetailByTargetName } from './common';
import { isCellVisibleInViewport } from './position';

/** 原单元格是否仍与表格可视区相交。展开层上移后的残留区域不计入。 */
function isCoverCellVisible(aiTable: AITable, coordinate: Coordinate, cellPath: AIRecordFieldIdPath): boolean {
    return !!coordinate.container && isCellVisibleInViewport(aiTable, coordinate, cellPath, coordinate.container);
}

export function getCoverCell(aiTable: AITable, coordinate?: Coordinate) {
    const pointPosition = aiTable.context!.pointPosition();
    let fieldId;
    let recordId;
    const expandCellPath = aiTable.expendCell()?.path;
    const expandCellVisible = !!expandCellPath && (!coordinate || isCoverCellVisible(aiTable, coordinate, expandCellPath));
    if (expandCellPath && expandCellVisible) {
        fieldId = expandCellPath[1];
        recordId = expandCellPath[0];
    } else {
        const { fieldId: fieldIdDetail, recordId: recordIdDetail } = getDetailByTargetName(pointPosition.realTargetName!) ?? {};
        if (fieldIdDetail) {
            fieldId = fieldIdDetail;
        }
        if (recordIdDetail) {
            recordId = recordIdDetail;
        }
    }
    if (!recordId || !fieldId) {
        return;
    }
    if (coordinate && !isCoverCellVisible(aiTable, coordinate, [recordId, fieldId])) {
        return;
    }
    const record = aiTable.recordsMap()[recordId!];
    const field = aiTable.fieldsMap()[fieldId!];

    if (!record || !field || !recordId || !fieldId) {
        return;
    }

    const renderComponentDefinition = ComponentMap[field?.type];
    if (!renderComponentDefinition) {
        return;
    }
    return {
        field,
        recordId,
        fieldId,
        isExpand: expandCellVisible && expandCellPath?.[0] === recordId && expandCellPath?.[1] === fieldId,
        renderComponentDefinition
    };
}
