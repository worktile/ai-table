import { provideHttpClient } from '@angular/common/http';
import { Component, signal, ViewEncapsulation } from '@angular/core';
import Konva from 'konva';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideAnimations } from '@angular/platform-browser/animations';
import { AITableField, AITableFieldType, AITableRecord, AITableRecordHeightType, AITableReferences } from '@ai-table/utils';
import { THY_NOTIFY_DEFAULT_CONFIG_PROVIDER } from 'ngx-tethys/notify';
import { ThyPopoverModule } from 'ngx-tethys/popover';
import { ThySlideModule } from 'ngx-tethys/slide';
import { ThyTooltipModule } from 'ngx-tethys/tooltip';
import {
    AI_TABLE_CELL_BORDER,
    AI_TABLE_CELL_LINE_BORDER,
    AI_TABLE_FILL_HANDLE,
    AI_TABLE_OFFSET,
    AI_TABLE_RECORD_HEIGHT_LEVELS
} from './constants';
import { AITableGrid } from './grid.component';
import { AITableGridEventService } from './services/event.service';
import { calculateTextEditorPopoverPosition, generateTargetName, getGridVisibleBounds } from './utils';

const TEXT_FIELD_ID = 'fieldId_text';
const FIRST_RECORD_ID = 'record-1';
const SECOND_RECORD_ID = 'record-7';
const GRID_WIDTH = 480;
const GRID_HEIGHT = 600;
const LONG_TEXT = '这是一段会向下展开到上限的长文本。'.repeat(20);

@Component({
    standalone: true,
    imports: [AITableGrid],
    template: `
        <div class="grid-host" [style.width.px]="width" [style.height.px]="height">
            <ai-table-grid
                [(aiRecords)]="records"
                [(aiFields)]="fields"
                [aiReferences]="references"
                [aiRecordHeight]="recordHeight"
            ></ai-table-grid>
        </div>
    `,
    encapsulation: ViewEncapsulation.None,
    styles: [
        `
            .grid-host,
            ai-table-grid,
            .ai-table-grid,
            .ai-table-grid-view {
                display: block;
                width: 100%;
                height: 100%;
                position: relative;
            }

            .ai-table-vertical-scroll-bar-wrapper {
                position: absolute;
                overflow-x: hidden;
                overflow-y: scroll;
                width: 18px;
                right: 0;
            }

            .ai-table-vertical-scroll-bar-wrapper .ai-table-scroll-bar-inner {
                width: 1px;
            }

            .ai-table-horizontal-scroll-bar-wrapper {
                position: absolute;
                overflow-x: scroll;
                overflow-y: hidden;
                height: 18px;
                bottom: 0;
                left: 0;
            }

            .ai-table-horizontal-scroll-bar-wrapper .ai-table-scroll-bar-inner {
                height: 1px;
            }
        `
    ]
})
class ExpandTextSwitchHostComponent {
    width = GRID_WIDTH;
    height = GRID_HEIGHT;
    recordHeight = AITableRecordHeightType.low;
    fields = signal<AITableField[]>([{ _id: TEXT_FIELD_ID, name: '文本', type: AITableFieldType.text, width: 200 }]);
    records = signal<AITableRecord[]>(
        Array.from({ length: 12 }, (_, index) => {
            const recordId = `record-${index + 1}`;
            const isLongText = recordId === FIRST_RECORD_ID || recordId === SECOND_RECORD_ID;
            return {
                _id: recordId,
                short_id: recordId,
                created_at: 0,
                created_by: '',
                updated_at: 0,
                updated_by: '',
                values: { [TEXT_FIELD_ID]: isLongText ? LONG_TEXT : `短文本 ${index + 1}` }
            };
        })
    );
    references: AITableReferences = { members: {}, attachments: {} };
}

function waitForFrame() {
    return new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
}

async function waitUntil(predicate: () => boolean, message: string, timeoutMs = 2000) {
    const start = Date.now();
    while (!predicate()) {
        if (Date.now() - start > timeoutMs) {
            throw new Error(message);
        }
        await waitForFrame();
    }
}

async function clickTextCell(fixture: ComponentFixture<ExpandTextSwitchHostComponent>, recordId: string) {
    const grid = fixture.debugElement.query(By.directive(AITableGrid)).componentInstance as AITableGrid;
    const view = fixture.nativeElement.querySelector('.ai-table-grid-view') as HTMLElement;
    const rowIndex = grid.aiTable.context!.visibleRowsIndexMap().get(recordId)!;
    const columnIndex = grid.aiTable.context!.visibleColumnsIndexMap().get(TEXT_FIELD_ID)!;
    const cellX =
        view.getBoundingClientRect().left +
        grid.coordinate().getColumnOffset(columnIndex) +
        Math.min(24, grid.coordinate().getColumnWidth(columnIndex) / 2);
    const cellY = view.getBoundingClientRect().top + grid.coordinate().getRowOffset(rowIndex) + grid.coordinate().rowHeight / 2;
    const stage = Konva.stages[Konva.stages.length - 1];
    const contentRect = stage.content.getBoundingClientRect();

    await waitUntil(() => {
        fixture.detectChanges();
        return !!stage.getIntersection({ x: cellX - contentRect.left, y: cellY - contentRect.top });
    }, `未命中文本单元格 ${recordId}`);

    const hitShape = stage.getIntersection({ x: cellX - contentRect.left, y: cellY - contentRect.top })!;
    const mouseEvent = new MouseEvent('mousedown', {
        bubbles: true,
        cancelable: true,
        button: 0,
        clientX: cellX,
        clientY: cellY,
        view: window
    });
    hitShape.fire(
        'mousedown',
        {
            type: 'mousedown',
            evt: mouseEvent,
            target: hitShape,
            currentTarget: hitShape
        },
        true
    );
    fixture.detectChanges();
    await waitForFrame();
    fixture.detectChanges();
}

function getFillHandle(recordId: string) {
    const stage = Konva.stages[Konva.stages.length - 1];
    const handleName = generateTargetName({
        targetName: AI_TABLE_FILL_HANDLE,
        fieldId: TEXT_FIELD_ID,
        recordId
    });
    return stage.findOne((node: Konva.Node) => node.name() === handleName);
}

describe('单行文本展开：连续选中同高文本格', () => {
    let fixture: ComponentFixture<ExpandTextSwitchHostComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [ExpandTextSwitchHostComponent, ThyPopoverModule, ThyTooltipModule, ThySlideModule],
            providers: [provideAnimations(), provideHttpClient(), THY_NOTIFY_DEFAULT_CONFIG_PROVIDER]
        }).compileComponents();

        fixture = TestBed.createComponent(ExpandTextSwitchHostComponent);
        const host = fixture.componentInstance;
        host.width = Math.min(GRID_WIDTH, window.innerWidth);
        host.height = Math.min(GRID_HEIGHT, window.innerHeight);
        const root = fixture.nativeElement as HTMLElement;
        root.style.position = 'fixed';
        root.style.left = '0';
        root.style.top = '0';
        fixture.detectChanges();
        await waitUntil(() => !!fixture.nativeElement.querySelector('canvas'), '表格 canvas 未渲染');
    });

    afterEach(() => {
        const gridDebug = fixture?.debugElement.query(By.directive(AITableGrid));
        gridDebug?.injector.get(AITableGridEventService).closeCellEditor();
        fixture?.destroy();
        TestBed.resetTestingModule();
        document.querySelectorAll('.grid-cell-editor').forEach((node) => node.remove());
    });

    it('连续单击两个展开高度相同的长文本格后，手柄仍落在第二个展开框底部', async () => {
        const grid = fixture.debugElement.query(By.directive(AITableGrid)).componentInstance as AITableGrid;
        const rowHeight = AI_TABLE_RECORD_HEIGHT_LEVELS.low;
        const expandedCap = AI_TABLE_RECORD_HEIGHT_LEVELS.high;

        expect(grid.coordinate().rowHeight).toBe(rowHeight);

        const view = fixture.nativeElement.querySelector('.ai-table-grid-view') as HTMLElement;
        const bounds = getGridVisibleBounds(view);
        for (const recordId of [FIRST_RECORD_ID, SECOND_RECORD_ID]) {
            const rowIndex = grid.aiTable.context!.visibleRowsIndexMap().get(recordId)!;
            const cellTop = view.getBoundingClientRect().top + grid.coordinate().getRowOffset(rowIndex);
            expect(calculateTextEditorPopoverPosition(cellTop, rowHeight, bounds).direction).toBe('bottom');
        }

        await clickTextCell(fixture, FIRST_RECORD_ID);
        await waitUntil(
            () =>
                grid.aiTable.expendCell()?.path?.[0] === FIRST_RECORD_ID &&
                grid.aiTable.expendCell()?.height === expandedCap &&
                !grid.aiTable.expendCell()?.offsetY,
            `第一个文本格未向下展开到 ${expandedCap}px，实际 ${JSON.stringify(grid.aiTable.expendCell())}`
        );

        const firstHeight = grid.aiTable.expendCell()!.height!;
        await clickTextCell(fixture, SECOND_RECORD_ID);
        await waitUntil(
            () => grid.aiTable.expendCell()?.path?.[0] === SECOND_RECORD_ID,
            `未切换到第二个文本格，实际 ${JSON.stringify(grid.aiTable.expendCell())}`
        );
        await waitUntil(
            () => grid.aiTable.expendCell()?.height === firstHeight && !grid.aiTable.expendCell()?.offsetY,
            `第二个同高文本格未写回展开尺寸，实际 ${JSON.stringify(grid.aiTable.expendCell())}`
        );

        expect(grid.aiTable.expendCell()).toEqual(
            jasmine.objectContaining({
                path: [SECOND_RECORD_ID, TEXT_FIELD_ID],
                height: firstHeight,
                offsetY: 0
            })
        );

        const secondRowIndex = grid.aiTable.context!.visibleRowsIndexMap().get(SECOND_RECORD_ID)!;
        const secondRowOffset = grid.coordinate().getRowOffset(secondRowIndex);
        const expectedHandleY =
            secondRowOffset + firstHeight + AI_TABLE_CELL_LINE_BORDER - 6 + AI_TABLE_CELL_BORDER + AI_TABLE_OFFSET;
        const staleHandleY = secondRowOffset + rowHeight - 6 + AI_TABLE_CELL_BORDER + AI_TABLE_OFFSET;

        await waitUntil(() => !!getFillHandle(SECOND_RECORD_ID), '第二个文本格未渲染填充手柄');
        const fillHandle = getFillHandle(SECOND_RECORD_ID)!;
        expect(fillHandle.y()).toBeCloseTo(expectedHandleY, 1);
        expect(fillHandle.y()).not.toBeCloseTo(staleHandleY, 1);
    });
});
