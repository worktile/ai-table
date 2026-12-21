import { AITableFieldType, AITableField, AITableSelectOptionStyle, MemberSettings, isUndefinedOrNull, numberFormat } from '@ai-table/utils';
import { helpers } from 'ngx-tethys/util';
import {
    AI_TABLE_ACTION_COMMON_RIGHT_PADDING,
    AI_TABLE_ACTION_COMMON_SIZE,
    AI_TABLE_CELL_DELETE_ITEM_BUTTON_SIZE,
    AI_TABLE_CELL_DELETE_ITEM_BUTTON_SIZE_OFFSET,
    AI_TABLE_CELL_PADDING,
    AI_TABLE_COMMON_FONT_SIZE,
    AI_TABLE_FIELD_HEAD_ICON_GAP_SIZE,
    AI_TABLE_MEMBER_ITEM_AVATAR_MARGIN_RIGHT,
    AI_TABLE_OFFSET,
    AI_TABLE_OPTION_ITEM_HEIGHT,
    AI_TABLE_PIECE_WIDTH,
    AI_TABLE_ROW_BLANK_HEIGHT,
    AI_TABLE_ROW_HEIGHT,
    AI_TABLE_TAG_FONT_SIZE,
    AI_TABLE_TAG_PADDING,
    AI_TABLE_TEXT_GAP,
    DEFAULT_FONT_SIZE,
    DEFAULT_TEXT_LINE_HEIGHT
} from '../constants';
import { AITable, AITableQueries, Coordinate } from '../core';
import { MultiSelectLayout } from '../renderer/cell-layout/fields/multi-select';
import { drawer } from '../renderer/drawers/drawer';
import { AITableAvatarSize, AITableRender, AITableRowType, AITableSelectField } from '../types';
import { getCellHorizontalPosition } from './cell';
import { FieldModelMap } from './field';
import { getCascadeOptionDisplayText } from './field/cascade-option';
import { TextMeasure } from './text-measure';

export interface CellOverflowTooltipResult {
    content: string;
    keySuffix?: string;
    /** 保留内容中的手动换行（单行文本等） */
    preserveLineBreaks?: boolean;
    /** 相对单元格内容区的锚点；缺省则用整格 getClientRect */
    anchor?: {
        rect: { x: number; y: number; width: number; height: number };
        contentOffsetX: number;
    };
}

export interface ResolveCellOverflowTooltipOptions {
    aiTable: AITable;
    coordinate: Coordinate;
    fieldId: string;
    recordId: string;
    textMeasure: ReturnType<typeof TextMeasure>;
    offsetLeft?: number;
    offsetTop?: number;
}

interface CellLayoutContext {
    contentWidth: number;
    contentOffsetX: number;
    contentX: number;
    contentY: number;
}

interface CellOverflowTooltipContext {
    aiTable: AITable;
    coordinate: Coordinate;
    field: AITableField;
    fieldId: string;
    recordId: string;
    textMeasure: ReturnType<typeof TextMeasure>;
    offsetLeft?: number;
    offsetTop?: number;
    layout: CellLayoutContext;
}

interface CellOverflowTooltipStrategy {
    fieldTypes: ReadonlyArray<AITableFieldType | string>;
    resolve: (ctx: CellOverflowTooltipContext) => CellOverflowTooltipResult | null;
}

const TEXT_OVERFLOW_FIELD_TYPES: ReadonlyArray<AITableFieldType | string> = [
    AITableFieldType.text,
    AITableFieldType.richText,
    AITableFieldType.number,
    AITableFieldType.link,
    AITableFieldType.date,
    AITableFieldType.createdAt,
    AITableFieldType.updatedAt
];

const SELECT_OVERFLOW_FIELD_TYPES: ReadonlyArray<AITableFieldType | string> = [AITableFieldType.select, AITableFieldType.cascadeSelect];

const MEMBER_OVERFLOW_FIELD_TYPES: ReadonlyArray<AITableFieldType | string> = [
    AITableFieldType.member,
    AITableFieldType.createdBy,
    AITableFieldType.updatedBy
];

const DATE_FIELD_TYPES: ReadonlyArray<AITableFieldType | string> = [
    AITableFieldType.date,
    AITableFieldType.createdAt,
    AITableFieldType.updatedAt
];

const SINGLE_LINE_OVERFLOW_FIELD_TYPES: ReadonlyArray<AITableFieldType | string> = [AITableFieldType.number, ...DATE_FIELD_TYPES];

/**
 * 单元格展示被截断时返回完整内容与锚点，用于 hover tooltip；未溢出或无策略时返回 null。
 */
export function resolveCellOverflowTooltip(options: ResolveCellOverflowTooltipOptions): CellOverflowTooltipResult | null {
    const { aiTable, coordinate, fieldId, recordId, textMeasure, offsetLeft, offsetTop } = options;
    const field = aiTable.fieldsMap()[fieldId];
    if (!field) {
        return null;
    }

    const strategy = CELL_OVERFLOW_STRATEGIES.find((item) => item.fieldTypes.includes(field.type));
    if (!strategy) {
        return null;
    }

    if (isCellEditingOrExpanding(aiTable, recordId, fieldId)) {
        return null;
    }

    const layout = getCellLayoutContext(aiTable, coordinate, fieldId, recordId);
    if (!layout) {
        return null;
    }

    return strategy.resolve({
        aiTable,
        coordinate,
        field,
        fieldId,
        recordId,
        textMeasure,
        offsetLeft,
        offsetTop,
        layout
    });
}

export function isCellTextOverflow(textMeasure: ReturnType<typeof TextMeasure>, text: string, maxWidth: number, maxRow: number): boolean {
    if (!text || maxWidth <= 0) {
        return false;
    }
    const fitted = textMeasure.measureText(text, maxWidth, maxRow);
    if (fitted.isOverflow) {
        return true;
    }
    const naturalWidth = textMeasure.context?.measureText(text).width ?? 0;
    if (maxRow <= 1) {
        return naturalWidth > maxWidth;
    }
    const full = textMeasure.measureText(text, maxWidth);
    return full.height > Math.ceil(maxRow * DEFAULT_TEXT_LINE_HEIGHT);
}

function resolveTextOverflow(ctx: CellOverflowTooltipContext): CellOverflowTooltipResult | null {
    const { aiTable, coordinate, field, recordId, textMeasure, layout } = ctx;

    const displayText = getCellDisplayText(aiTable, field, recordId);
    if (!displayText) {
        return null;
    }

    const maxWidth = getCellTextMaxWidth(field, layout.contentWidth, recordId, aiTable);
    if (maxWidth <= 0) {
        return null;
    }

    const singleLineText = displayText.replace(/\r|\n/g, ' ');

    if (SINGLE_LINE_OVERFLOW_FIELD_TYPES.includes(field.type)) {
        const { isEllipsis } = drawer.textEllipsis({
            text: singleLineText,
            maxWidth
        });
        return isEllipsis ? { content: displayText } : null;
    }

    const rowHeight = coordinate.rowHeight;
    const maxRow = Math.max(1, Math.floor((rowHeight - (AI_TABLE_ROW_HEIGHT - DEFAULT_TEXT_LINE_HEIGHT) / 2) / DEFAULT_TEXT_LINE_HEIGHT));

    textMeasure.setFont({ fontSize: DEFAULT_FONT_SIZE });
    if (isCellTextOverflow(textMeasure, singleLineText, maxWidth, maxRow)) {
        const preserveLineBreaks = field.type === AITableFieldType.text || field.type === AITableFieldType.richText;
        return { content: displayText, preserveLineBreaks };
    }
    return null;
}

function resolveSelectOverflow(ctx: CellOverflowTooltipContext): CellOverflowTooltipResult | null {
    const { aiTable, coordinate, field, recordId, layout, offsetLeft, offsetTop } = ctx;
    if (offsetLeft == null || offsetTop == null) {
        return null;
    }

    const cellValue = AITableQueries.getFieldValue(aiTable, [recordId, field._id]);
    const fieldModel = FieldModelMap[field.type];
    if (!fieldModel?.isValid(cellValue)) {
        return null;
    }

    const transformValue = fieldModel.transformCellValue(cellValue, {
        aiTable,
        field,
        references: aiTable.context!.references()
    });
    const validSelected = getValidSelectedOptionIds(field, transformValue);
    if (!validSelected.length) {
        return null;
    }

    const isMultiple = !!(field.settings as AITableSelectField['settings'])?.is_multiple;
    const localX = offsetLeft - layout.contentX;
    const localY = offsetTop - layout.contentY;

    if (isMultiple) {
        return resolveMultiSelectOptionOverflow({
            aiTable,
            field,
            recordId,
            columnWidth: layout.contentWidth,
            rowHeight: coordinate.rowHeight,
            transformValue: validSelected,
            localX,
            localY,
            contentOffsetX: layout.contentOffsetX
        });
    }

    return resolveSingleSelectOptionOverflow({
        aiTable,
        field,
        columnWidth: layout.contentWidth,
        optionId: validSelected[0],
        contentOffsetX: layout.contentOffsetX
    });
}

function resolveMemberOverflow(ctx: CellOverflowTooltipContext): CellOverflowTooltipResult | null {
    const { aiTable, field, recordId, layout } = ctx;

    // 多人成员只渲染头像，无可省略文案
    if ((field.settings as MemberSettings | undefined)?.is_multiple) {
        return null;
    }

    const cellValue = AITableQueries.getFieldValue(aiTable, [recordId, field._id]);
    const fieldModel = FieldModelMap[field.type];
    if (!fieldModel?.isValid(cellValue)) {
        return null;
    }

    const transformValue = fieldModel.transformCellValue(cellValue, {
        aiTable,
        field,
        references: aiTable.context!.references()
    }) as string[] | null;
    const memberId = Array.isArray(transformValue) ? transformValue[0] : null;
    if (!memberId) {
        return null;
    }

    const displayName = aiTable.context?.references?.()?.members?.[memberId]?.display_name || '';
    if (!displayName) {
        return null;
    }

    // 与 MemberLayout 一致：可用文本宽度 = 单元格内容宽 - 左右 padding - 头像与间距
    const textX = AITableAvatarSize.size24 + AI_TABLE_MEMBER_ITEM_AVATAR_MARGIN_RIGHT;
    const maxTextWidth = layout.contentWidth - 2 * AI_TABLE_CELL_PADDING - textX;
    // 无可用文本宽度时姓名不可见，视为溢出
    const isEllipsis =
        maxTextWidth <= 0
            ? true
            : drawer.textEllipsis({
                  text: displayName,
                  maxWidth: maxTextWidth,
                  fontSize: DEFAULT_FONT_SIZE
              }).isEllipsis;
    if (!isEllipsis) {
        return null;
    }

    return {
        content: displayName,
        keySuffix: memberId,
        anchor: {
            rect: {
                x: AI_TABLE_CELL_PADDING,
                y: (AI_TABLE_ROW_BLANK_HEIGHT - AITableAvatarSize.size24) / 2,
                width: Math.max(layout.contentWidth - 2 * AI_TABLE_CELL_PADDING, 0),
                height: AITableAvatarSize.size24
            },
            contentOffsetX: layout.contentOffsetX
        }
    };
}

const CELL_OVERFLOW_STRATEGIES: CellOverflowTooltipStrategy[] = [
    { fieldTypes: SELECT_OVERFLOW_FIELD_TYPES, resolve: resolveSelectOverflow },
    { fieldTypes: MEMBER_OVERFLOW_FIELD_TYPES, resolve: resolveMemberOverflow },
    { fieldTypes: TEXT_OVERFLOW_FIELD_TYPES, resolve: resolveTextOverflow }
];

function isCellEditingOrExpanding(aiTable: AITable, recordId: string, fieldId: string): boolean {
    const editingPath = aiTable.editingCell()?.path;
    if (editingPath?.[0] === recordId && editingPath?.[1] === fieldId) {
        return true;
    }
    const expandPath = aiTable.expendCell()?.path;
    return expandPath?.[0] === recordId && expandPath?.[1] === fieldId;
}

function getCellLayoutContext(aiTable: AITable, coordinate: Coordinate, fieldId: string, recordId: string): CellLayoutContext | null {
    const columnIndex = aiTable.context!.visibleColumnsIndexMap().get(fieldId);
    const rowIndex = aiTable.context!.visibleRowsIndexMap().get(recordId);
    if (columnIndex == null || rowIndex == null) {
        return null;
    }

    const row = aiTable.context!.linearRows()[rowIndex];
    if (!row || row.type !== AITableRowType.record) {
        return null;
    }

    const columnWidth = coordinate.getColumnWidth(columnIndex);
    const { width, offset, isGroupAndFirstColumn } = getCellHorizontalPosition({
        columnWidth,
        columnIndex,
        columnCount: coordinate.columnCount,
        depth: row.depth || 0
    });

    let contentOffsetX = offset;
    if (isGroupAndFirstColumn) {
        contentOffsetX += AI_TABLE_FIELD_HEAD_ICON_GAP_SIZE;
    }

    const contentX = coordinate.getColumnOffset(columnIndex) + AI_TABLE_OFFSET + contentOffsetX + AI_TABLE_OFFSET;
    const contentY = coordinate.getRowOffset(rowIndex) + AI_TABLE_OFFSET;

    return {
        contentWidth: width,
        contentOffsetX,
        contentX,
        contentY
    };
}

function getValidSelectedOptionIds(field: AITableField, transformValue: string[] | null | undefined): string[] {
    const fieldOptionsMap = helpers.keyBy((field as AITableSelectField).settings?.options || [], '_id');
    return (transformValue || []).filter((optionId: string) => !!fieldOptionsMap[optionId]);
}

function getOptionDisplayText(field: AITableField, optionId: string): string {
    if (field.type === AITableFieldType.cascadeSelect) {
        return getCascadeOptionDisplayText(field, optionId);
    }
    const option = (field as AITableSelectField).settings?.options?.find((item) => item._id === optionId);
    return option?.text || '';
}

function toAnchoredResult(
    content: string,
    optionId: string,
    rect: { x: number; y: number; width: number; height: number },
    contentOffsetX: number
): CellOverflowTooltipResult {
    return {
        content,
        keySuffix: optionId,
        anchor: { rect, contentOffsetX }
    };
}

function resolveMultiSelectOptionOverflow(options: {
    aiTable: AITable;
    field: AITableField;
    recordId: string;
    columnWidth: number;
    rowHeight: number;
    transformValue: string[];
    localX: number;
    localY: number;
    contentOffsetX: number;
}): CellOverflowTooltipResult | null {
    const { aiTable, field, recordId, columnWidth, rowHeight, transformValue, localX, localY, contentOffsetX } = options;
    const render = {
        aiTable,
        x: 0,
        y: 0,
        columnWidth,
        rowHeight,
        recordId,
        field,
        cellValue: transformValue,
        transformValue,
        isActive: false,
        style: {},
        references: aiTable.context?.references?.()
    } as AITableRender;

    const layout = new MultiSelectLayout(render, {});
    for (const item of layout.renderItems) {
        if (!item.isEllipsis || !item.source) {
            continue;
        }
        const itemX = item.x ?? 0;
        const itemY = item.y ?? 0;
        if (localX < itemX || localX > itemX + item.width || localY < itemY || localY > itemY + item.height) {
            continue;
        }
        const content = getOptionDisplayText(field, item.source);
        if (!content) {
            return null;
        }
        return toAnchoredResult(content, item.source, { x: itemX, y: itemY, width: item.width, height: item.height }, contentOffsetX);
    }
    return null;
}

function resolveSingleSelectOptionOverflow(options: {
    aiTable: AITable;
    field: AITableField;
    columnWidth: number;
    optionId: string;
    contentOffsetX: number;
}): CellOverflowTooltipResult | null {
    const { aiTable, field, columnWidth, optionId, contentOffsetX } = options;
    const itemName = getOptionDisplayText(field, optionId);
    if (!itemName) {
        return null;
    }

    const isOperating = aiTable.selection().selectedFields.has(field._id);
    const optionStyle = (field as AITableSelectField).settings?.option_style;
    const { maxTextWidth, fontSize } = getSingleSelectTextMaxWidth(columnWidth, optionStyle, isOperating);
    if (maxTextWidth <= 0) {
        return null;
    }

    const { isEllipsis } = drawer.textEllipsis({
        text: itemName,
        maxWidth: maxTextWidth,
        fontSize
    });
    if (!isEllipsis) {
        return null;
    }

    return toAnchoredResult(
        itemName,
        optionId,
        {
            x: AI_TABLE_CELL_PADDING,
            y: (AI_TABLE_ROW_BLANK_HEIGHT - AI_TABLE_OPTION_ITEM_HEIGHT) / 2,
            width: Math.max(columnWidth - 2 * AI_TABLE_CELL_PADDING, 0),
            height: AI_TABLE_OPTION_ITEM_HEIGHT
        },
        contentOffsetX
    );
}

function getSingleSelectTextMaxWidth(
    columnWidth: number,
    optionStyle: AITableSelectOptionStyle | undefined,
    isOperating: boolean
): { maxTextWidth: number; fontSize: number } {
    const operatingOffset = isOperating ? AI_TABLE_CELL_DELETE_ITEM_BUTTON_SIZE - AI_TABLE_CELL_DELETE_ITEM_BUTTON_SIZE_OFFSET : 0;
    switch (optionStyle) {
        case AITableSelectOptionStyle.dot:
        case AITableSelectOptionStyle.piece: {
            const maxTextWidth = columnWidth - 2 * AI_TABLE_CELL_PADDING - AI_TABLE_PIECE_WIDTH - AI_TABLE_TEXT_GAP - operatingOffset;
            return { maxTextWidth, fontSize: AI_TABLE_COMMON_FONT_SIZE };
        }
        case AITableSelectOptionStyle.tag: {
            const maxTextWidth = columnWidth - 2 * (AI_TABLE_CELL_PADDING + AI_TABLE_TAG_PADDING) - operatingOffset;
            return { maxTextWidth, fontSize: AI_TABLE_TAG_FONT_SIZE };
        }
        default: {
            const maxTextWidth = columnWidth - 2 * AI_TABLE_CELL_PADDING - operatingOffset;
            return { maxTextWidth, fontSize: AI_TABLE_COMMON_FONT_SIZE };
        }
    }
}

function getCellTextMaxWidth(field: AITableField, columnWidth: number, recordId: string, aiTable: AITable): number {
    const base = columnWidth - 2 * AI_TABLE_CELL_PADDING;
    if (field.type !== AITableFieldType.richText) {
        return Math.max(base, 0);
    }

    const activeCell = AITable.getActiveCell(aiTable);
    const isActive = activeCell?.[0] === recordId && activeCell?.[1] === field._id;
    if (!isActive) {
        return Math.max(base, 0);
    }

    // 富文本激活态会渲染编辑按钮，可用文本宽度与 cover 组件一致
    return Math.max(columnWidth - AI_TABLE_CELL_PADDING - AI_TABLE_ACTION_COMMON_RIGHT_PADDING - AI_TABLE_ACTION_COMMON_SIZE, 0);
}

function getCellDisplayText(aiTable: AITable, field: AITableField, recordId: string): string | null {
    const cellValue = AITableQueries.getFieldValue(aiTable, [recordId, field._id]);
    const fieldModel = FieldModelMap[field.type];
    if (!fieldModel?.isValid(cellValue)) {
        return null;
    }

    const transformValue = fieldModel.transformCellValue(cellValue, {
        aiTable,
        field,
        references: aiTable.context!.references()
    });

    if (isUndefinedOrNull(transformValue)) {
        return null;
    }

    if (field.type === AITableFieldType.link) {
        const text = transformValue?.text;
        return text ? String(text) : null;
    }

    if (field.type === AITableFieldType.number) {
        return numberFormat(Number(transformValue));
    }

    if (DATE_FIELD_TYPES.includes(field.type)) {
        return typeof transformValue === 'string' && transformValue.length ? transformValue : null;
    }

    const text = String(transformValue);
    return text.length ? text : null;
}
