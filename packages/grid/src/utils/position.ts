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
import { AIRecordFieldIdPath, AITableField } from '@ai-table/utils';

export type TextEditorPopoverDirection = 'top' | 'bottom';

export interface TextEditorPopoverPosition {
    direction: TextEditorPopoverDirection;
    maxHeight: number;
    anchorOffset: number;
}

export interface VisibleBounds {
    top: number;
    bottom: number;
}

export interface VisibleRect extends VisibleBounds {
    left: number;
    right: number;
}

function getWindowVisibleRect(): VisibleRect {
    const visualViewport = typeof window !== 'undefined' ? window.visualViewport : null;
    if (visualViewport) {
        return {
            top: visualViewport.offsetTop,
            bottom: visualViewport.offsetTop + visualViewport.height,
            left: visualViewport.offsetLeft,
            right: visualViewport.offsetLeft + visualViewport.width
        };
    }
    return {
        top: 0,
        bottom: typeof window !== 'undefined' ? window.innerHeight : 0,
        left: 0,
        right: typeof window !== 'undefined' ? window.innerWidth : 0
    };
}

export function isRectIntersecting(rect: VisibleRect, bounds: VisibleRect): boolean {
    return rect.bottom > bounds.top && rect.top < bounds.bottom && rect.right > bounds.left && rect.left < bounds.right;
}

export function isCellVisibleInViewport(
    aiTable: AITable,
    coordinate: Coordinate,
    cell: AIRecordFieldIdPath,
    container: HTMLElement
): boolean {
    const cellIndex = AITable.getCellIndex(aiTable, cell);
    if (!cellIndex || !aiTable.context) {
        return false;
    }

    const { rowIndex, columnIndex } = cellIndex;
    const { x, y, width, height } = coordinate.getCellRect(rowIndex, columnIndex);
    const { scrollLeft, scrollTop } = aiTable.context.scrollState();
    const containerRect = container.getBoundingClientRect();
    const isFrozenColumn = columnIndex < coordinate.frozenColumnCount;
    const cellLeft = containerRect.left + x - (isFrozenColumn ? 0 : scrollLeft);
    const cellTop = containerRect.top + y - scrollTop;
    const gridRect = getGridVisibleRect(container);
    const frozenWidth = coordinate.getColumnOffset(coordinate.frozenColumnCount);
    const bounds: VisibleRect = isFrozenColumn
        ? {
              ...gridRect,
              left: Math.max(containerRect.left + coordinate.columnInitSize, gridRect.left),
              right: Math.min(containerRect.left + frozenWidth, gridRect.right)
          }
        : {
              ...gridRect,
              left: Math.max(containerRect.left + frozenWidth, gridRect.left)
          };

    return isRectIntersecting({ left: cellLeft, top: cellTop, right: cellLeft + width, bottom: cellTop + height }, bounds);
}

/** DOM 单元格是否仍与表格可视区、窗口视口相交 */
export function isDomCellVisibleInViewport(cellDom: HTMLElement, container?: HTMLElement | null): boolean {
    const boundsContainer = container ?? resolveGridBoundsContainer(cellDom);
    const rect = cellDom.getBoundingClientRect();
    return isRectIntersecting(
        { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom },
        getGridVisibleRect(boundsContainer)
    );
}

export function observeViewportResize(callback: () => void, container?: HTMLElement | null): () => void {
    if (typeof window === 'undefined') {
        return () => {};
    }
    let rafId: number | null = null;
    const handler = () => {
        if (rafId === null) {
            rafId = requestAnimationFrame(() => {
                rafId = null;
                callback();
            });
        }
    };
    window.addEventListener('resize', handler);
    window.visualViewport?.addEventListener('resize', handler);
    window.visualViewport?.addEventListener('scroll', handler);
    const resizeObserver = container && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handler) : null;
    if (container) {
        resizeObserver?.observe(container);
    }
    return () => {
        window.removeEventListener('resize', handler);
        window.visualViewport?.removeEventListener('resize', handler);
        window.visualViewport?.removeEventListener('scroll', handler);
        resizeObserver?.disconnect();
        if (rafId !== null) {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
    };
}

/** 查看态 coordinate.container 是 .ai-table-grid-view；DOM 表格没有该节点，回退到自身宿主 */
export function resolveGridBoundsContainer(element?: HTMLElement | null): HTMLElement | null {
    if (!element) {
        return null;
    }
    return (
        element.closest<HTMLElement>('.ai-table-grid-view') ??
        element.closest<HTMLElement>('.ai-table-dom-grid') ??
        element.closest<HTMLElement>('.ai-table-grid') ??
        element
    );
}

function isCanvasGridContainer(container: HTMLElement): boolean {
    return container.classList.contains('ai-table-grid-view') || !!container.querySelector('.ai-table-grid-view');
}

function getGridChromeInsets(container: HTMLElement, containerRect: DOMRect): { top: number; bottom: number } {
    if (isCanvasGridContainer(container)) {
        return {
            top: AI_TABLE_FIELD_HEAD_HEIGHT,
            bottom: AI_TABLE_FIELD_STAT_CONTAINER_HEIGHT
        };
    }
    const header = container.querySelector<HTMLElement>('.grid-header');
    const top = header ? Math.max(0, header.getBoundingClientRect().bottom - containerRect.top) : 0;
    return { top, bottom: 0 };
}

export function getGridVisibleBounds(
    container?: HTMLElement | null,
    windowBounds: VisibleBounds = getWindowVisibleRect()
): VisibleBounds {
    if (!container) {
        return windowBounds;
    }
    const rect = container.getBoundingClientRect();
    const insets = getGridChromeInsets(container, rect);
    return {
        top: Math.max(rect.top + insets.top, windowBounds.top),
        bottom: Math.min(rect.bottom - insets.bottom, windowBounds.bottom)
    };
}

/** 表格可视区：纵向扣表头/统计区，并与窗口视口相交 */
export function getGridVisibleRect(container?: HTMLElement | null): VisibleRect {
    const windowRect = getWindowVisibleRect();
    const vertical = getGridVisibleBounds(container, windowRect);
    if (!container) {
        return windowRect;
    }
    const rect = container.getBoundingClientRect();
    return {
        top: vertical.top,
        bottom: vertical.bottom,
        left: Math.max(rect.left, windowRect.left),
        right: Math.min(rect.right, windowRect.right)
    };
}

export function calculateTextEditorPopoverPosition(
    cellTop: number,
    cellHeight: number,
    visibleBounds: VisibleBounds = getWindowVisibleRect(),
    viewerMaxHeight: number = AI_TABLE_RECORD_HEIGHT_LEVELS.high,
    editorMaxHeight: number = AI_TABLE_CELL_TEXT_MAX_HEIGHT
): TextEditorPopoverPosition {
    const height = Math.max(0, cellHeight || 0);
    const cellBottom = cellTop + height;
    const spaceBelowCellTop = visibleBounds.bottom - cellTop;
    const downThreshold = viewerMaxHeight;
    const direction: TextEditorPopoverDirection = spaceBelowCellTop < downThreshold ? 'top' : 'bottom';
    const upwardAnchorBottom = Math.min(cellBottom, visibleBounds.bottom);
    const availableSpace = direction === 'bottom' ? spaceBelowCellTop : upwardAnchorBottom - visibleBounds.top;
    const rawMaxHeight = Math.min(editorMaxHeight, availableSpace);
    const safeMaxHeight = Number.isFinite(rawMaxHeight) ? rawMaxHeight : editorMaxHeight;
    return {
        direction,
        maxHeight: Math.max(height, safeMaxHeight),
        anchorOffset: direction === 'top' ? Math.max(0, upwardAnchorBottom - cellTop) : height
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
