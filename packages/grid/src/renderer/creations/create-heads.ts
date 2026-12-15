import {
    AI_TABLE_FIELD_HEAD,
    AI_TABLE_FIELD_HEAD_DESCRIPTION,
    AI_TABLE_FIELD_HEAD_HEIGHT,
    AI_TABLE_FIELD_HEAD_MORE,
    Colors
} from '../../constants';
import { AITableColumnHeadsConfig, AITableFieldHeadConfig } from '../../types';
import { findEditableFieldDescriptionMenu } from '../../utils';

export const createColumnHeads = (config: AITableColumnHeadsConfig) => {
    const { coordinate, columnStartIndex, columnStopIndex, pointPosition, aiTable } = config;
    const colors = Colors;
    const { columnCount } = coordinate;
    const { columnIndex: pointColumnIndex, targetName: pointTargetName } = pointPosition;
    const fields = aiTable.gridData().fields;

    const fieldHeads: AITableFieldHeadConfig[] = [];
    const fieldMenuFn = config.aiTable.context?.aiFieldConfig()?.fieldMenus;
    const fieldMenus = (fieldMenuFn && fieldMenuFn(aiTable)) || [];
    const readonly = !!aiTable.context?.readonly?.();
    let noMoreIcon = false;
    if (fieldMenus.length === 0) {
        noMoreIcon = true;
    }

    const getFieldHeadStatus = (fieldId: string) => {
        const isCurrentField = fields[pointColumnIndex]?._id === fieldId;
        const iconVisible =
            [AI_TABLE_FIELD_HEAD, AI_TABLE_FIELD_HEAD_MORE, AI_TABLE_FIELD_HEAD_DESCRIPTION].includes(pointTargetName) && isCurrentField;
        const isHoverIcon = pointTargetName === AI_TABLE_FIELD_HEAD_MORE && isCurrentField;
        const hoverField = isCurrentField ? fields[pointColumnIndex] : undefined;
        const isHoverDescriptionIcon =
            pointTargetName === AI_TABLE_FIELD_HEAD_DESCRIPTION &&
            !!hoverField &&
            !!findEditableFieldDescriptionMenu(fieldMenus, aiTable, hoverField, readonly);
        const isSelected = aiTable.selection().selectedFields.has(fieldId);
        return {
            iconVisible,
            isSelected,
            isHoverIcon,
            isHoverDescriptionIcon
        };
    };
    for (let columnIndex = columnStartIndex; columnIndex <= columnStopIndex; columnIndex++) {
        if (columnIndex > columnCount - 1) break;
        if (columnIndex < 0) continue;
        const field = fields[columnIndex];
        if (field == null) continue;
        const x = coordinate.getColumnOffset(columnIndex);
        const columnWidth = coordinate.getColumnWidth(columnIndex);
        const { iconVisible, isSelected, isHoverIcon, isHoverDescriptionIcon } = getFieldHeadStatus(field._id);
        const fieldHead = {
            x,
            y: 0,
            width: columnWidth,
            height: AI_TABLE_FIELD_HEAD_HEIGHT,
            field,
            stroke: columnIndex === 0 ? colors.transparent : undefined,
            iconVisible: noMoreIcon ? false : iconVisible,
            isSelected,
            isHoverIcon,
            isHoverDescriptionIcon,
            isFirstHead: columnIndex === 0,
            showExpandIcon: !!aiTable.context?.recordDetailConfig?.()?.showExpandIcon
        };

        fieldHeads.push(fieldHead);
    }
    return fieldHeads;
};
