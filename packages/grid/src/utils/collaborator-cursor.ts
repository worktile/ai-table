import { RectConfig } from 'konva/lib/shapes/Rect';
import { TextConfig } from 'konva/lib/shapes/Text';
import { AIRecordFieldIdPath, AITableCollaborator, AITableCollaboratorCursor } from '@ai-table/utils';
import {
    AI_TABLE_CELL_BORDER,
    AI_TABLE_COLLABORATOR_LABEL_CORNER_RADIUS,
    AI_TABLE_COLLABORATOR_LABEL_FONT_SIZE,
    AI_TABLE_COLLABORATOR_LABEL_GAP,
    AI_TABLE_COLLABORATOR_LABEL_HEIGHT,
    AI_TABLE_COLLABORATOR_LABEL_INSET,
    AI_TABLE_COLLABORATOR_LABEL_PADDING_X,
    AI_TABLE_COLLABORATOR_LABEL_SPACING,
    AI_TABLE_FIELD_HEAD_HEIGHT,
    AI_TABLE_FIELD_HEAD_ICON_GAP_SIZE,
    AI_TABLE_OFFSET,
    Colors
} from '../constants';
import { AITable, Coordinate } from '../core';
import { getCellHorizontalPosition } from './cell';
import { AITableRowType } from '../types';
import { TextMeasure } from './text-measure';

export interface AITableCollaboratorCursorConfig {
    aiTable: AITable;
    coordinate: Coordinate;
    rowStartIndex: number;
    rowStopIndex: number;
    columnStartIndex: number;
    columnStopIndex: number;
    /** true = 冻结列区域（列索引 < coordinate.frozenColumnCount）；false = 滚动区域 */
    frozen: boolean;
}

export interface AITableCollaboratorCursorRenderData {
    selections: RectConfig[];
    activeCells: RectConfig[];
    labels: { rect: RectConfig; text: TextConfig }[];
}

let labelTextMeasure: ReturnType<typeof TextMeasure> | null = null;

function getLabelTextMeasure() {
    if (!labelTextMeasure) {
        labelTextMeasure = TextMeasure({
            fontSize: AI_TABLE_COLLABORATOR_LABEL_FONT_SIZE,
            fontWeight: 'normal'
        });
    }
    return labelTextMeasure;
}

function hexToRgba(color: string, alpha: number): string {
    const value = color.trim();
    const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value);
    if (!match) {
        return color;
    }
    let hex = match[1];
    if (hex.length === 3) {
        hex = hex
            .split('')
            .map((char) => char + char)
            .join('');
    }
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${alpha})`;
}

function getAlphaColor(collaborator: AITableCollaborator): string {
    return collaborator.alphaColor || hexToRgba(collaborator.color, 0.2);
}

function getLabelWidth(text: string): number {
    const measured = getLabelTextMeasure().measureText(text).width;
    return Math.ceil(measured) + AI_TABLE_COLLABORATOR_LABEL_PADDING_X * 2;
}

function isValidSelection(selection: unknown): selection is [AIRecordFieldIdPath, AIRecordFieldIdPath] {
    return (
        Array.isArray(selection) &&
        selection.length === 2 &&
        Array.isArray(selection[0]) &&
        selection[0].length === 2 &&
        Array.isArray(selection[1]) &&
        selection[1].length === 2
    );
}

export function buildCollaboratorCursorRenderData(config: AITableCollaboratorCursorConfig): AITableCollaboratorCursorRenderData {
    const { aiTable, coordinate, rowStartIndex, rowStopIndex, columnStartIndex, columnStopIndex, frozen } = config;
    const result: AITableCollaboratorCursorRenderData = {
        selections: [],
        activeCells: [],
        labels: []
    };
    const context = aiTable.context;
    if (!context) {
        return result;
    }

    const collaborators = aiTable.collaborators?.() ?? [];
    const { linearRows } = context;
    const frozenColumnCount = coordinate.frozenColumnCount;
    const visibleColumns = AITable.getVisibleFields(aiTable);
    const totalColumnCount = visibleColumns.length;
    const rowHeight = coordinate.rowHeight;

    const sortedCollaborators = collaborators
        .filter((collaborator) => !!collaborator?.cursor?.activeCell && !!collaborator.color && !!collaborator.display_name)
        .slice()
        .sort((a, b) => (a.uid < b.uid ? -1 : a.uid > b.uid ? 1 : 0));

    // 同一个活动单元格上多人标签的横向顺延起点
    const nextLabelXMap = new Map<string, number>();

    sortedCollaborators.forEach((collaborator) => {
        const cursor = collaborator.cursor!;
        const activeCell = cursor.activeCell!;
        const activeIndex = AITable.getCellIndex(aiTable, activeCell);
        if (!activeIndex) {
            return;
        }
        const { rowIndex, columnIndex } = activeIndex;
        if (linearRows()[rowIndex]?.type !== AITableRowType.record) {
            return;
        }

        const inRowRange = rowIndex >= rowStartIndex && rowIndex <= rowStopIndex;
        if (!inRowRange) {
            return;
        }
        const activeCellOnThisSide = frozen
            ? columnIndex < frozenColumnCount
            : columnIndex >= frozenColumnCount && columnIndex >= columnStartIndex && columnIndex <= columnStopIndex;

        if (activeCellOnThisSide) {
            // 活动单元格描边（与本地 createActiveCellBorder 几何一致）
            const cellOffsetX = coordinate.getColumnOffset(columnIndex);
            const cellOffsetY = coordinate.getRowOffset(rowIndex);
            const columnWidth = coordinate.getColumnWidth(columnIndex);
            const depth = linearRows()[rowIndex]?.depth ?? 0;
            const { offset, width, isGroupAndFirstColumn } = getCellHorizontalPosition({
                columnWidth,
                columnIndex,
                columnCount: totalColumnCount,
                depth
            });
            const indentOffset = isGroupAndFirstColumn ? offset + AI_TABLE_FIELD_HEAD_ICON_GAP_SIZE : offset;
            const cellX = cellOffsetX + indentOffset + AI_TABLE_OFFSET;
            const cellY = cellOffsetY + AI_TABLE_OFFSET;

            result.activeCells.push({
                x: cellX,
                y: cellY,
                width: width - AI_TABLE_CELL_BORDER / 2,
                height: rowHeight - AI_TABLE_CELL_BORDER / 2,
                strokeWidth: AI_TABLE_CELL_BORDER,
                stroke: collaborator.color,
                fillEnabled: false,
                listening: false
            });

            // 姓名标签
            const labelWidth = getLabelWidth(collaborator.display_name);
            const labelHeight = AI_TABLE_COLLABORATOR_LABEL_HEIGHT;
            const outsideY = cellY - labelHeight - AI_TABLE_COLLABORATOR_LABEL_GAP;
            const isOutsideHeader = outsideY < AI_TABLE_FIELD_HEAD_HEIGHT;
            const baseLabelX = isOutsideHeader ? cellX + AI_TABLE_COLLABORATOR_LABEL_INSET : cellX;
            const labelY = isOutsideHeader ? cellY + AI_TABLE_COLLABORATOR_LABEL_INSET : outsideY;
            const cellKey = `${activeCell[0]}:${activeCell[1]}`;
            const prevNextX = nextLabelXMap.get(cellKey);
            const labelX = prevNextX !== undefined ? prevNextX : baseLabelX;
            nextLabelXMap.set(cellKey, labelX + labelWidth + AI_TABLE_COLLABORATOR_LABEL_SPACING);

            result.labels.push({
                rect: {
                    x: labelX,
                    y: labelY,
                    width: labelWidth,
                    height: labelHeight,
                    fill: collaborator.color,
                    cornerRadius: AI_TABLE_COLLABORATOR_LABEL_CORNER_RADIUS,
                    listening: false
                },
                text: {
                    x: labelX,
                    y: labelY,
                    width: labelWidth,
                    height: labelHeight,
                    text: collaborator.display_name,
                    fill: Colors.white,
                    fontSize: AI_TABLE_COLLABORATOR_LABEL_FONT_SIZE,
                    align: 'center',
                    verticalAlign: 'middle',
                    listening: false,
                    perfectDrawEnabled: false
                }
            });
        }

        // 多格选区（按当前侧裁剪列范围，与活动单元格所在侧无关）
        const selection = cursor.selection;
        if (isValidSelection(selection)) {
            const startIndex = AITable.getCellIndex(aiTable, selection[0]);
            const endIndex = AITable.getCellIndex(aiTable, selection[1]);
            if (
                startIndex &&
                endIndex &&
                linearRows()[startIndex.rowIndex]?.type === AITableRowType.record &&
                linearRows()[endIndex.rowIndex]?.type === AITableRowType.record
            ) {
                const minRow = Math.min(startIndex.rowIndex, endIndex.rowIndex);
                const maxRow = Math.max(startIndex.rowIndex, endIndex.rowIndex);
                const minCol = Math.min(startIndex.columnIndex, endIndex.columnIndex);
                const maxCol = Math.max(startIndex.columnIndex, endIndex.columnIndex);
                const isSingleCell = minRow === maxRow && minCol === maxCol;

                if (!isSingleCell) {
                    let colStart = minCol;
                    let colEnd = maxCol;
                    if (frozen) {
                        colStart = Math.max(colStart, 0);
                        colEnd = Math.min(colEnd, frozenColumnCount - 1);
                    } else {
                        colStart = Math.max(colStart, frozenColumnCount, columnStartIndex);
                        colEnd = Math.min(colEnd, columnStopIndex);
                    }

                    if (colStart <= colEnd) {
                        const startX = coordinate.getColumnOffset(colStart) + AI_TABLE_OFFSET;
                        const endX = coordinate.getColumnOffset(colEnd) + coordinate.getColumnWidth(colEnd) + AI_TABLE_OFFSET;
                        const fill = getAlphaColor(collaborator);

                        for (let row = minRow; row <= maxRow; row++) {
                            if (row < rowStartIndex || row > rowStopIndex) {
                                continue;
                            }
                            if (linearRows()[row]?.type !== AITableRowType.record) {
                                continue;
                            }
                            result.selections.push({
                                x: startX,
                                y: coordinate.getRowOffset(row) + AI_TABLE_OFFSET,
                                width: endX - startX,
                                height: rowHeight,
                                fill,
                                stroke: collaborator.color,
                                strokeWidth: 1,
                                listening: false,
                                perfectDrawEnabled: false
                            });
                        }
                    }
                }
            }
        }
    });

    return result;
}
