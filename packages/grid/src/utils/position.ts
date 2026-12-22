import {
    AI_TABLE_BLANK,
    AI_TABLE_CELL_ACTIVE_BORDER_WIDTH,
    AI_TABLE_CELL_TEXT_MAX_HEIGHT,
    AI_TABLE_FIELD_HEAD_HEIGHT,
    AI_TABLE_FIELD_STAT_CONTAINER_HEIGHT,
    AI_TABLE_OFFSET,
    AI_TABLE_RECORD_HEIGHT_LEVELS
} from '../constants';
import { AITable, Coordinate, RendererContext } from '../core';
import { AITableAreaType } from '../types';
import { getTargetName } from './common';
import { scrollMax } from './visible-range';
import { AITableField } from '@ai-table/utils';

export type TextEditorPopoverDirection = 'top' | 'bottom';

export interface TextEditorPopoverPosition {
    direction: TextEditorPopoverDirection;
    maxHeight: number;
}

export interface VisibleBounds {
    top: number;
    bottom: number;
}

function getWindowVisibleBounds(): VisibleBounds {
    const visualViewport = typeof window !== 'undefined' ? window.visualViewport : null;
    if (visualViewport) {
        return {
            top: visualViewport.offsetTop,
            bottom: visualViewport.offsetTop + visualViewport.height
        };
    }
    return {
        top: 0,
        bottom: typeof window !== 'undefined' ? window.innerHeight : 0
    };
}

export function getGridVisibleBounds(
    container?: HTMLElement | null,
    windowBounds: VisibleBounds = getWindowVisibleBounds()
): VisibleBounds {
    if (!container) {
        return windowBounds;
    }
    const rect = container.getBoundingClientRect();
    return {
        top: Math.max(rect.top + AI_TABLE_FIELD_HEAD_HEIGHT, windowBounds.top),
        bottom: Math.min(rect.bottom - AI_TABLE_FIELD_STAT_CONTAINER_HEIGHT, windowBounds.bottom)
    };
}

export function calculateTextEditorPopoverPosition(
    cellTop: number,
    cellHeight: number,
    visibleBounds: VisibleBounds = getWindowVisibleBounds(),
    viewerMaxHeight: number = AI_TABLE_RECORD_HEIGHT_LEVELS.high,
    editorMaxHeight: number = AI_TABLE_CELL_TEXT_MAX_HEIGHT
): TextEditorPopoverPosition {
    const height = Math.max(0, cellHeight || 0);
    const spaceBelowCellTop = visibleBounds.bottom - cellTop;
    const spaceAboveCellBottom = cellTop + height - visibleBounds.top;
    const downThreshold = viewerMaxHeight;
    const direction: TextEditorPopoverDirection = spaceBelowCellTop < downThreshold ? 'top' : 'bottom';
    const availableSpace = direction === 'bottom' ? spaceBelowCellTop : spaceAboveCellBottom;
    const rawMaxHeight = Math.min(editorMaxHeight, availableSpace);
    const safeMaxHeight = Number.isFinite(rawMaxHeight) ? rawMaxHeight : editorMaxHeight;
    return {
        direction,
        maxHeight: Math.max(height, safeMaxHeight)
    };
}

export const getMousePosition = (
    aiTable: AITable,
    x: number,
    y: number,
    coordinate: Coordinate,
    fields: AITableField[],
    context: RendererContext,
    _targetName?: string
) => {
    const { scrollTop, scrollLeft } = context.scrollState();
    const { scrollMaxWidth, scrollMaxHeight } = scrollMax(aiTable, coordinate, fields);
    const offsetTop = scrollTop + y;
    const rowIndex = coordinate.getRowStartIndex(offsetTop);
    const offsetLeft = isWithinFrozenColumnBoundary(x, coordinate.frozenColumnWidth, context.rowHeadWidth()) ? x : scrollLeft + x;
    const columnIndex = coordinate.getColumnStartIndex(offsetLeft);
    const areaType = offsetLeft <= scrollMaxWidth && offsetTop <= scrollMaxHeight ? AITableAreaType.grid : AITableAreaType.none;
    const targetName = getTargetName(_targetName);
    return {
        areaType,
        targetName, // As a simple operational identifier, with prefix name only
        realTargetName: _targetName || AI_TABLE_BLANK, // Real name
        rowIndex,
        columnIndex,
        offsetTop,
        offsetLeft,
        x,
        y
    };
};

export const isWithinFrozenColumnBoundary = (x: number, frozenColumnWidth: number, rowHeadWidth: number) => {
    const max = rowHeadWidth + frozenColumnWidth;
    const min = rowHeadWidth;
    return x > min && x < max;
};

export const getEditorSpace = (widthOrHeight: number) => {
    return widthOrHeight + AI_TABLE_OFFSET * 2;
};

export const getEditorBoxOffset = () => {
    return -AI_TABLE_OFFSET;
};

export const getCellEditorBorderSpace = () => {
    return AI_TABLE_CELL_ACTIVE_BORDER_WIDTH * 2 - AI_TABLE_OFFSET * 2;
};

export const getHoverEditorSpace = (widthOrHeight: number) => {
    const borderSpace = getCellEditorBorderSpace();
    return widthOrHeight - borderSpace;
};

export const getHoverEditorBoxOffset = () => {
    const borderSpace = getCellEditorBorderSpace();
    return borderSpace / 2;
};
