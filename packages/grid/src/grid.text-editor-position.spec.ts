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
    AI_TABLE_FIELD_HEAD_HEIGHT,
    AI_TABLE_FIELD_STAT_CONTAINER_HEIGHT,
    AI_TABLE_RECORD_HEIGHT_LEVELS
} from './constants';
import { AITableGrid } from './grid.component';
import { AITableGridEventService } from './services/event.service';
import { getGridVisibleBounds } from './utils';

const TEXT_FIELD_ID = 'fieldId_text';
const VISIBLE_STRIP = 20;
const GRID_WIDTH = 480;
const GRID_HEIGHT = 320;

@Component({
    standalone: true,
    imports: [AITableGrid],
    template: `
        <div class="grid-host" [style.width.px]="width" [style.height.px]="height">
            <ai-table-grid
                [(aiRecords)]="records"
                [(aiFields)]="fields"
                [aiReferences]="references"
                [aiRecordHeight]="recordHeight()"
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
        `
    ]
})
class TextEditorPositionHostComponent {
    width = GRID_WIDTH;
    height = GRID_HEIGHT;
    fields = signal<AITableField[]>([{ _id: TEXT_FIELD_ID, name: '文本', type: AITableFieldType.text }]);
    records = signal<AITableRecord[]>(
        Array.from({ length: 24 }, (_, index) => ({
            _id: `record-${index + 1}`,
            short_id: `record-${index + 1}`,
            created_at: 0,
            created_by: '',
            updated_at: 0,
            updated_by: '',
            values: { [TEXT_FIELD_ID]: `短文本 ${index + 1}` }
        }))
    );
    references: AITableReferences = { members: {}, attachments: {} };
    recordHeight = signal<AITableRecordHeightType>(AITableRecordHeightType.medium);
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

describe('单行文本编辑框：底部部分可见单元格双击', () => {
    let fixture: ComponentFixture<TextEditorPositionHostComponent>;
    let host: TextEditorPositionHostComponent;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [TextEditorPositionHostComponent, ThyPopoverModule, ThyTooltipModule, ThySlideModule],
            providers: [provideAnimations(), provideHttpClient(), THY_NOTIFY_DEFAULT_CONFIG_PROVIDER]
        }).compileComponents();

        fixture = TestBed.createComponent(TextEditorPositionHostComponent);
        host = fixture.componentInstance;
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

    (
        [
            { label: '中', recordHeight: AITableRecordHeightType.medium, rowHeight: AI_TABLE_RECORD_HEIGHT_LEVELS.medium },
            { label: '高', recordHeight: AITableRecordHeightType.high, rowHeight: AI_TABLE_RECORD_HEIGHT_LEVELS.high }
        ] as const
    ).forEach(({ label, recordHeight, rowHeight }) => {
        it(`${label}行高下双击底部只露出一部分的单行文本单元格，编辑框完整落在可视区内`, async () => {
            host.recordHeight.set(recordHeight);
            fixture.detectChanges();
            await waitUntil(() => {
                const grid = fixture.debugElement.query(By.directive(AITableGrid)).componentInstance as AITableGrid;
                return grid.coordinate().rowHeight === rowHeight && !!fixture.nativeElement.querySelector('canvas');
            }, '行高未切换完成');

            const gridDebug = fixture.debugElement.query(By.directive(AITableGrid));
            const grid = gridDebug.componentInstance as AITableGrid;
            const view = fixture.nativeElement.querySelector('.ai-table-grid-view') as HTMLElement;
            const canvas = fixture.nativeElement.querySelector('canvas') as HTMLCanvasElement;
            const bounds = getGridVisibleBounds(view);
            const targetRecordId = 'record-8';
            const rowIndex = grid.aiTable.context!.visibleRowsIndexMap().get(targetRecordId)!;
            const rowOffset = grid.coordinate().getRowOffset(rowIndex);
            const desiredCellTop = bounds.bottom - VISIBLE_STRIP;
            const scrollTop = Math.max(0, view.getBoundingClientRect().top + rowOffset - desiredCellTop);

            grid.scrollAction({ deltaX: 0, deltaY: scrollTop, shiftKey: false });
            fixture.detectChanges();
            await waitUntil(
                () => Math.abs((grid.aiTable.context!.scrollState().scrollTop ?? 0) - scrollTop) < 1,
                `滚动未到位，期望 ${scrollTop}，实际 ${grid.aiTable.context!.scrollState().scrollTop}`
            );
            await waitUntil(() => grid.aiTable.context!.scrollState().isScrolling === false, '滚动状态未结束');
            fixture.detectChanges();
            await waitForFrame();

            const cellTop = view.getBoundingClientRect().top + rowOffset - grid.aiTable.context!.scrollState().scrollTop;
            const cellBottom = cellTop + rowHeight;
            expect(cellTop).toBeLessThan(bounds.bottom);
            expect(cellBottom).toBeGreaterThan(bounds.bottom);

            const columnIndex = grid.aiTable.context!.visibleColumnsIndexMap().get(TEXT_FIELD_ID)!;
            const cellX =
                view.getBoundingClientRect().left +
                grid.coordinate().getColumnOffset(columnIndex) +
                Math.min(24, grid.coordinate().getColumnWidth(columnIndex) / 2);
            const cellY = cellTop + VISIBLE_STRIP / 2;
            const stage = Konva.stages[Konva.stages.length - 1];
            const contentRect = stage.content.getBoundingClientRect();

            await waitUntil(() => {
                fixture.detectChanges();
                return !!stage.getIntersection({ x: cellX - contentRect.left, y: cellY - contentRect.top });
            }, '未命中底部部分可见的单行文本单元格');

            const hitShape = stage.getIntersection({ x: cellX - contentRect.left, y: cellY - contentRect.top })!;
            const dblClickEvent = new MouseEvent('dblclick', {
                bubbles: true,
                cancelable: true,
                clientX: cellX,
                clientY: cellY,
                view: window
            });
            hitShape.fire(
                'dblclick',
                {
                    type: 'dblclick',
                    evt: dblClickEvent,
                    target: hitShape,
                    currentTarget: hitShape
                },
                true
            );

            await waitUntil(() => !!document.querySelector('.grid-cell-editor textarea'), '双击后未打开文本编辑框');
            await waitForFrame();

            const editor = document.querySelector('.grid-cell-editor') as HTMLElement;
            const editorRect = editor.getBoundingClientRect();
            const latestBounds = getGridVisibleBounds(view);

            expect(editorRect.bottom).toBeLessThanOrEqual(latestBounds.bottom + 1);
            expect(editorRect.top).toBeGreaterThanOrEqual(latestBounds.top - 1);
            expect(editorRect.bottom).toBeLessThanOrEqual(window.innerHeight + 1);
            expect(editorRect.bottom).toBeLessThanOrEqual(
                view.getBoundingClientRect().bottom - AI_TABLE_FIELD_STAT_CONTAINER_HEIGHT + 1
            );
            expect(canvas.getBoundingClientRect().top + AI_TABLE_FIELD_HEAD_HEIGHT).toBeLessThanOrEqual(cellY);
        });
    });
});
