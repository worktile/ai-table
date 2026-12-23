import { ConnectedPosition, FlexibleConnectedPositionStrategy } from '@angular/cdk/overlay';
import { DestroyRef, inject, Injectable } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ThyAbstractInternalOverlayRef } from 'ngx-tethys/core';
import { ThyPopover, ThyPopoverRef } from 'ngx-tethys/popover';
import { debounceTime, fromEvent, Subject } from 'rxjs';
import { AbstractEditCellEditor } from '../components';
import { GRID_CELL_EDITOR_MAP } from '../components/cell-editors';
import { AITable } from '../core';
import { AITableCellEditorPanelConfig, AITableContextMenuOptions, AITableGridCellRenderSchema, AITableOpenEditOptions } from '../types';
import {
    closeEditingCell,
    closeExpendCell,
    getCellHorizontalPosition,
    getEditorBoxOffset,
    getEditorSpace,
    calculateTextEditorPopoverPosition,
    getGridVisibleBounds,
    isCellVisibleInViewport,
    isDomCellVisibleInViewport,
    observeViewportResize,
    resolveGridBoundsContainer,
    setEditingCell
} from '../utils';
import { AITableContextMenu } from '../components/context-menu/context-menu.component';
import { AITableFieldType, AIRecordFieldIdPath, UpdateFieldValueOptions } from '@ai-table/utils';
import { AI_TABLE_FIELD_HEAD_ICON_GAP_SIZE } from '../constants';

@Injectable()
export class AITableGridEventService {
    aiTable!: AITable;

    aiFieldRenderers?: Partial<Record<AITableFieldType | string, AITableGridCellRenderSchema>>;

    dblClickEvent$ = new Subject<MouseEvent>();

    mousedownEvent$ = new Subject<MouseEvent>();

    mouseoverEvent$ = new Subject<MouseEvent>();

    globalMouseoverEvent$ = new Subject<MouseEvent>();

    globalMousedownEvent$ = new Subject<MouseEvent>();

    private cellEditorPopoverRef!: ThyPopoverRef<AbstractEditCellEditor<any>> | null;

    private destroyRef = inject(DestroyRef);

    private thyPopover = inject(ThyPopover);

    initialize(aiTable: AITable, aiFieldRenderers?: Partial<Record<AITableFieldType, AITableGridCellRenderSchema>>) {
        this.aiTable = aiTable;
        this.aiFieldRenderers = aiFieldRenderers;
    }

    registerEvents(element: HTMLElement) {
        fromEvent<MouseEvent>(element, 'dblclick', { passive: true })
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((event) => {
                this.dblClickEvent$.next(event);
            });

        fromEvent<MouseEvent>(element, 'mouseover', { passive: true })
            .pipe(debounceTime(80), takeUntilDestroyed(this.destroyRef))
            .subscribe((event) => {
                this.mouseoverEvent$.next(event);
            });

        fromEvent<MouseEvent>(document, 'mouseover', { passive: true })
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((event) => {
                this.globalMouseoverEvent$.next(event);
            });

        fromEvent<MouseEvent>(element, 'mousedown', { passive: true })
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((event) => {
                this.mousedownEvent$.next(event);
            });

        fromEvent<MouseEvent>(document, 'mousedown', { passive: true })
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((event) => {
                this.globalMousedownEvent$.next(event as MouseEvent);
            });
    }

    private getEditorPanelConfig(component: unknown): AITableCellEditorPanelConfig {
        return (component as { editorPanelConfig?: AITableCellEditorPanelConfig } | undefined)?.editorPanelConfig ?? {};
    }

    private getEditorComponent(type: AITableFieldType | string) {
        const filedRenderSchema = this.aiFieldRenderers && this.aiFieldRenderers[type];
        if (filedRenderSchema && filedRenderSchema.editor) {
            return {
                component: filedRenderSchema.editor,
                isInternalComponent: false,
                editorPanelConfig: this.getEditorPanelConfig(filedRenderSchema.editor)
            };
        }
        const component = GRID_CELL_EDITOR_MAP[type];
        return {
            component,
            isInternalComponent: true,
            editorPanelConfig: this.getEditorPanelConfig(component)
        };
    }

    openEdit(cellDom: HTMLElement) {
        const { x, y, width, height } = cellDom.getBoundingClientRect();
        const fieldId = cellDom.getAttribute('fieldId')!;
        const recordId = cellDom.getAttribute('recordId')!;
        const fieldType = this.aiTable.fieldsMap()[fieldId].type;
        const { component, editorPanelConfig } = this.getEditorComponent(fieldType);
        const originPosition = {
            x: x - 1,
            y: y + 1,
            width: width + 2,
            height: height + 2
        };
        const autoSize = !!editorPanelConfig.autoSize;
        const boundsContainer = resolveGridBoundsContainer(cellDom);
        const autoSizeOffset = -(height + 4);
        const popoverOptions = autoSize
            ? this.getCellPopoverOptions(originPosition, getGridVisibleBounds(boundsContainer), autoSizeOffset)
            : undefined;
        const ref = this.thyPopover.open(component, {
            origin: cellDom,
            originPosition,
            width: width + 1 + 'px',
            height: autoSize ? undefined : height + 2 + 'px',
            minHeight: autoSize ? originPosition.height : undefined,
            placement: popoverOptions ? popoverOptions.placement : 'top',
            offset: popoverOptions ? popoverOptions.offset : autoSizeOffset,
            minWidth: width,
            initialState: {
                fieldId: fieldId,
                recordId: recordId,
                aiTable: this.aiTable,
                ...(popoverOptions ? { recordHeight: originPosition.height, maxHeight: popoverOptions.position.maxHeight } : {})
            },
            panelClass: 'grid-cell-editor',
            outsideClosable: false,
            hasBackdrop: false,
            manualClosure: true,
            animationDisabled: true,
            autoAdaptive: true
        });
        if (popoverOptions) {
            this.lockCellPopoverPosition(ref, popoverOptions.placement, popoverOptions.offset);
        }
        if (ref) {
            const stopObservingResize = observeViewportResize(() => {
                if (
                    this.closeEditorIfUnavailable({
                        recordId,
                        fieldId,
                        isVisible: () => isDomCellVisibleInViewport(cellDom, boundsContainer),
                        close: () => ref.close(),
                        stopObservingResize
                    })
                ) {
                    return;
                }
                if (!popoverOptions) {
                    return;
                }
                const rect = cellDom.getBoundingClientRect();
                const currentOriginPosition = { x: rect.x - 1, y: rect.y + 1, width: rect.width + 2, height: rect.height + 2 };
                const options = this.getCellPopoverOptions(
                    currentOriginPosition,
                    getGridVisibleBounds(boundsContainer),
                    -(rect.height + 4)
                );
                const overlayRef = (ref as ThyAbstractInternalOverlayRef<any, any, any>).getOverlayRef();
                (overlayRef.getConfig().positionStrategy as FlexibleConnectedPositionStrategy).setOrigin(currentOriginPosition);
                this.lockCellPopoverPosition(ref, options.placement, options.offset);
                overlayRef.updatePosition();
                (ref.componentInstance as AbstractEditCellEditor<any>).resize({ maxHeight: options.position.maxHeight });
            }, boundsContainer);
            ref.afterClosed().subscribe(() => stopObservingResize());
        }
        return ref;
    }

    getOriginPosition(aiTable: AITable, options: Pick<AITableOpenEditOptions, 'container' | 'coordinate' | 'recordId' | 'fieldId'>) {
        const { container, coordinate, recordId, fieldId } = options;
        const { scrollState } = aiTable.context!;
        const { rowHeight, columnCount } = coordinate;
        const cell: AIRecordFieldIdPath = [recordId, fieldId];
        const cellIndex = AITable.getCellIndex(aiTable, cell);
        if (!cellIndex) {
            return null;
        }
        const { rowIndex, columnIndex } = cellIndex;
        const originX = coordinate.getColumnOffset(columnIndex);
        const originY = coordinate.getRowOffset(rowIndex);
        const columnWidth = coordinate.getColumnWidth(columnIndex);

        const row = aiTable.context?.linearRows()[rowIndex];
        const depth = row?.depth ?? 0;
        const isGroupAndFirstColumn = depth > 0 && columnIndex === 0;
        let { width: originWidth, offset: originOffset } = getCellHorizontalPosition({
            columnWidth,
            columnIndex,
            columnCount,
            depth
        });
        if (isGroupAndFirstColumn) {
            originOffset += AI_TABLE_FIELD_HEAD_ICON_GAP_SIZE;
        }
        const originRect = container!.getBoundingClientRect();
        const isFrozenColumn = AITable.isFrozenColumn(aiTable, columnIndex);
        const scrollLeft = isFrozenColumn ? 0 : scrollState().scrollLeft;
        const scrollTop = scrollState().scrollTop;
        const originPosition = {
            x: originX + originOffset - scrollLeft + originRect.x,
            y: originY - scrollTop + originRect.y,
            width: originWidth,
            height: rowHeight
        };
        let x = originPosition.x + getEditorBoxOffset();
        let y = originPosition.y + getEditorBoxOffset();
        let width = getEditorSpace(originPosition.width);
        let height = getEditorSpace(originPosition.height);
        return {
            ...originPosition,
            x: x,
            y: y,
            width: width,
            height: height
        };
    }

    openCellEditor(aiTable: AITable, options: AITableOpenEditOptions) {
        const { container, recordId, fieldId, references } = options;
        const fieldType = this.aiTable.fieldsMap()[fieldId].type;
        const { component, isInternalComponent, editorPanelConfig } = this.getEditorComponent(fieldType);
        const offsetOriginPosition = this.getOriginPosition(aiTable, options);
        if (!offsetOriginPosition) {
            return null;
        }
        const autoSize = !!editorPanelConfig.autoSize;
        const popoverOptions = autoSize ? this.getCellPopoverOptions(offsetOriginPosition, getGridVisibleBounds(container)) : undefined;

        setEditingCell(aiTable, { path: [recordId, fieldId] });
        closeExpendCell(this.aiTable);
        this.cellEditorPopoverRef =
            this.thyPopover.open(component, {
                viewContainerRef: isInternalComponent ? undefined : options?.viewContainerRef,
                origin: container!,
                originPosition: offsetOriginPosition,
                width: offsetOriginPosition.width + 'px',
                height: autoSize ? undefined : offsetOriginPosition.height + 'px',
                minHeight: autoSize ? offsetOriginPosition.height : undefined,
                minWidth: offsetOriginPosition.width + 'px',
                placement: popoverOptions ? popoverOptions.placement : 'bottom',
                offset: -offsetOriginPosition.height,
                initialState: {
                    fieldId: fieldId,
                    recordId: recordId,
                    references,
                    aiTable: aiTable,
                    isSelectAll: options.isSelectAll,
                    recordHeight: offsetOriginPosition.height,
                    ...(popoverOptions ? { maxHeight: popoverOptions.position.maxHeight } : {})
                },
                panelClass: 'grid-cell-editor',
                outsideClosable: fieldType === AITableFieldType.link ? true : false,
                hasBackdrop: false,
                manualClosure: true,
                animationDisabled: true,
                autoAdaptive: true
            }) ?? null;

        let stopObservingResize: (() => void) | undefined;
        if (this.cellEditorPopoverRef) {
            const ref = this.cellEditorPopoverRef;
            if (popoverOptions) {
                this.lockCellPopoverPosition(ref, popoverOptions.placement, popoverOptions.offset);
            }
            stopObservingResize = observeViewportResize(() => {
                if (this.closeCanvasEditorIfUnavailable(aiTable, options, stopObservingResize)) {
                    return;
                }
                if (!popoverOptions) {
                    return;
                }
                const originPosition = this.getOriginPosition(aiTable, options)!;
                const currentOptions = this.getCellPopoverOptions(originPosition, getGridVisibleBounds(container));
                const overlayRef = (ref as ThyAbstractInternalOverlayRef<any, any, any>).getOverlayRef();
                (overlayRef.getConfig().positionStrategy as FlexibleConnectedPositionStrategy).setOrigin(originPosition);
                this.lockCellPopoverPosition(ref, currentOptions.placement, currentOptions.offset);
                overlayRef.updatePosition();
                ref.componentInstance.resize({ maxHeight: currentOptions.position.maxHeight });
            }, container);
        }

        if (this.cellEditorPopoverRef) {
            const wheelEvent = fromEvent<WheelEvent>(
                this.cellEditorPopoverRef.componentInstance.elementRef.nativeElement,
                'wheel'
            ).subscribe((event: WheelEvent) => {
                if (editorPanelConfig.scrollInsideEditor) {
                    return;
                }
                event.preventDefault();
                this.aiTable.context?.scrollAction({
                    deltaX: event.deltaX,
                    deltaY: event.deltaY,
                    shiftKey: event.shiftKey,
                    callback: () => {
                        if (this.closeCanvasEditorIfUnavailable(aiTable, options) || !this.cellEditorPopoverRef) {
                            return;
                        }
                        const originPosition = this.getOriginPosition(aiTable, options)!;
                        const positionStrategy = (this.cellEditorPopoverRef as ThyAbstractInternalOverlayRef<any, any, any>)
                            .getOverlayRef()
                            .getConfig().positionStrategy as FlexibleConnectedPositionStrategy;
                        positionStrategy.setOrigin(originPosition);
                        positionStrategy.apply();
                    }
                });
            });
            this.cellEditorPopoverRef.afterClosed().subscribe(() => {
                wheelEvent.unsubscribe();
                stopObservingResize?.();
                this.cellEditorPopoverRef = null;
                closeEditingCell(this.aiTable);
            });
            (this.cellEditorPopoverRef.componentInstance as AbstractEditCellEditor<any>).updateFieldValues.subscribe(
                (value: UpdateFieldValueOptions[]) => {
                    options.updateFieldValues(value);
                }
            );
        }
        return this.cellEditorPopoverRef;
    }

    closeCellEditor() {
        if (this.cellEditorPopoverRef) {
            this.cellEditorPopoverRef.close();
            this.cellEditorPopoverRef = null;
            closeEditingCell(this.aiTable);
        }
    }

    getCurrentEditCell() {
        if (this.cellEditorPopoverRef) {
            const recordId = this.cellEditorPopoverRef.componentInstance?.recordId;
            const fieldId = this.cellEditorPopoverRef.componentInstance?.fieldId;

            if (recordId && fieldId) {
                return {
                    recordId,
                    fieldId
                };
            }
            return null;
        }
        return null;
    }

    openContextMenu(aiTable: AITable, options: AITableContextMenuOptions) {
        const { origin, position, menuItems, targetName, viewContainerRef } = options;
        const ref = this.thyPopover.open(AITableContextMenu, {
            origin: origin as HTMLElement,
            originPosition: position,
            placement: 'bottomLeft',
            insideClosable: true,
            viewContainerRef,
            initialState: {
                aiTable,
                menuItems,
                targetName,
                position
            }
        });
        return ref;
    }

    private closeCanvasEditorIfUnavailable(
        aiTable: AITable,
        options: Pick<AITableOpenEditOptions, 'container' | 'coordinate' | 'recordId' | 'fieldId'>,
        stopObservingResize?: () => void
    ) {
        const { container, coordinate, recordId, fieldId } = options;
        return this.closeEditorIfUnavailable({
            aiTable,
            recordId,
            fieldId,
            isVisible: () =>
                !!container && !!coordinate && isCellVisibleInViewport(aiTable, coordinate, [recordId, fieldId], container),
            close: () => this.closeCellEditor(),
            stopObservingResize
        });
    }

    private closeEditorIfUnavailable(options: {
        aiTable?: AITable;
        recordId: string;
        fieldId: string;
        isVisible: () => boolean;
        close: () => void;
        stopObservingResize?: () => void;
    }) {
        const aiTable = options.aiTable ?? this.aiTable;
        if (AITable.getCellIndex(aiTable, [options.recordId, options.fieldId]) && options.isVisible()) {
            return false;
        }
        options.stopObservingResize?.();
        options.close();
        return true;
    }

    private getCellPopoverOptions(
        originPosition: { y: number; height: number },
        bounds: ReturnType<typeof getGridVisibleBounds>,
        offset: number = -originPosition.height
    ) {
        const position = calculateTextEditorPopoverPosition(originPosition.y, originPosition.height, bounds);
        const cellBottom = originPosition.y + originPosition.height;
        const resolvedOffset = position.direction === 'top' && cellBottom > bounds.bottom ? -position.anchorOffset : offset;
        return {
            position,
            placement: position.direction,
            offset: resolvedOffset
        };
    }

    /** 锁定弹层的弹出方向，避免 CDK 在空间不足时自动翻转，并允许弹层按内容撑高 */
    private lockCellPopoverPosition(ref: ThyPopoverRef<unknown> | null | undefined, placement: 'top' | 'bottom', offset: number) {
        if (!ref) {
            return;
        }
        const overlayRef = (ref as ThyAbstractInternalOverlayRef<any, any, any>).getOverlayRef();
        const positionStrategy = overlayRef.getConfig().positionStrategy as FlexibleConnectedPositionStrategy;
        const position: ConnectedPosition =
            placement === 'top'
                ? {
                      originX: 'center',
                      originY: 'top',
                      overlayX: 'center',
                      overlayY: 'bottom',
                      offsetY: -offset,
                      panelClass: 'thy-popover-top'
                  }
                : {
                      originX: 'center',
                      originY: 'bottom',
                      overlayX: 'center',
                      overlayY: 'top',
                      offsetY: offset,
                      panelClass: 'thy-popover-bottom'
                  };
        positionStrategy.withPositions([position]).withLockedPosition(true).withPush(true);
        overlayRef.overlayElement.style.maxHeight = 'none';
        overlayRef.overlayElement.style.flexShrink = '0';
        overlayRef.updatePosition();
    }
}
