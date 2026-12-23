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
import { AI_TABLE_FIELD_HEAD_HEIGHT, AI_TABLE_RECORD_HEIGHT_LEVELS } from './constants';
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
        it(`${label}行高下双击底部只露出一部分的单行文本单元格，单元格完整进入可视区`, async () => {
            host.recordHeight.set(recordHeight);
            fixture.detectChanges();
            await waitUntil(() => {
                const grid = fixture.debugElement.query(By.directive(AITableGrid)).componentInstance as AITableGrid;
                return grid.coordinate().rowHeight === rowHeight && !!fixture.nativeElement.querySelector('canvas');
            }, '行高未切换完成');

            const gridDebug = fixture.debugElement.query(By.directive(AITableGrid));
            const grid = gridDebug.componentInstance as AITableGrid;
            const view = fixture.nativeElement.querySelector('.ai-table-grid-view') as HTMLElement;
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
            await waitUntil(
                () => grid.coordinate().getCellIsFullRenderInfo(grid.aiTable, [targetRecordId, TEXT_FIELD_ID]).isCellCanFullRender,
                '双击编辑后单元格未完整进入可视区'
            );
            await waitForFrame();

            const latestScrollTop = grid.aiTable.context!.scrollState().scrollTop;
            const latestCellTop = view.getBoundingClientRect().top + rowOffset - latestScrollTop;
            const latestCellBottom = latestCellTop + rowHeight;
            const editor = document.querySelector('.grid-cell-editor') as HTMLElement;
            const editorRect = editor.getBoundingClientRect();
            const latestBounds = getGridVisibleBounds(view);

            expect(latestCellTop).toBeGreaterThanOrEqual(latestBounds.top - 1);
            expect(latestCellBottom).toBeLessThanOrEqual(latestBounds.bottom + 1);
            expect(editorRect.top).toBeGreaterThanOrEqual(latestBounds.top - 1);
            expect(editorRect.bottom).toBeLessThanOrEqual(window.innerHeight + 1);
            expect(view.getBoundingClientRect().top + AI_TABLE_FIELD_HEAD_HEIGHT).toBeLessThanOrEqual(latestCellTop + 1);
        });
    });
});

describe('单行文本编辑框：顶部部分可见单元格双击', () => {
    let fixture: ComponentFixture<TextEditorPositionHostComponent>;
    let host: TextEditorPositionHostComponent;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [TextEditorPositionHostComponent, ThyPopoverModule, ThyTooltipModule, ThySlideModule],
            providers: [provideAnimations(), provideHttpClient(), THY_NOTIFY_DEFAULT_CONFIG_PROVIDER]
        }).compileComponents();

        fixture = TestBed.createComponent(TextEditorPositionHostComponent);
        host = fixture.componentInstance;
        host.recordHeight.set(AITableRecordHeightType.low);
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

    it('纵向滚动到文本行只有下半部分可见后双击，单元格完整进入可视区且编辑框不覆盖表头', async () => {
        const gridDebug = fixture.debugElement.query(By.directive(AITableGrid));
        const grid = gridDebug.componentInstance as AITableGrid;
        const view = fixture.nativeElement.querySelector('.ai-table-grid-view') as HTMLElement;
        const targetRecordId = 'record-8';
        const rowIndex = grid.aiTable.context!.visibleRowsIndexMap().get(targetRecordId)!;
        const rowHeight = grid.coordinate().rowHeight;
        const rowOffset = grid.coordinate().getRowOffset(rowIndex);
        const bounds = getGridVisibleBounds(view);
        const desiredCellTop = bounds.top - VISIBLE_STRIP;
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
        expect(cellTop).toBeLessThan(bounds.top);
        expect(cellBottom).toBeGreaterThan(bounds.top);

        const columnIndex = grid.aiTable.context!.visibleColumnsIndexMap().get(TEXT_FIELD_ID)!;
        const cellX =
            view.getBoundingClientRect().left +
            grid.coordinate().getColumnOffset(columnIndex) +
            Math.min(24, grid.coordinate().getColumnWidth(columnIndex) / 2);
        const cellY = cellBottom - VISIBLE_STRIP / 2;
        const stage = Konva.stages[Konva.stages.length - 1];
        const contentRect = stage.content.getBoundingClientRect();

        await waitUntil(() => {
            fixture.detectChanges();
            return !!stage.getIntersection({ x: cellX - contentRect.left, y: cellY - contentRect.top });
        }, '未命中顶部部分可见的单行文本单元格');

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
        await waitUntil(
            () => grid.coordinate().getCellIsFullRenderInfo(grid.aiTable, [targetRecordId, TEXT_FIELD_ID]).isCellCanFullRender,
            '双击编辑后单元格未完整进入可视区'
        );
        await waitForFrame();

        const latestBounds = getGridVisibleBounds(view);
        const latestCellTop =
            view.getBoundingClientRect().top + rowOffset - grid.aiTable.context!.scrollState().scrollTop;
        const editor = document.querySelector('.grid-cell-editor') as HTMLElement;
        const editorRect = editor.getBoundingClientRect();

        expect(latestCellTop).toBeGreaterThanOrEqual(latestBounds.top - 1);
        expect(latestCellTop + rowHeight).toBeLessThanOrEqual(latestBounds.bottom + 1);
        expect(editorRect.top).toBeGreaterThanOrEqual(latestBounds.top - 1);
        expect(editorRect.bottom).toBeLessThanOrEqual(window.innerHeight + 1);
    });
});

describe('单行文本编辑框：编辑中的记录被移除后调整表格高度', () => {
    let fixture: ComponentFixture<TextEditorPositionHostComponent>;
    let host: TextEditorPositionHostComponent;
    const errors: unknown[] = [];
    const onError = (event: ErrorEvent) => {
        errors.push(event.error ?? event.message);
    };

    beforeEach(async () => {
        errors.length = 0;
        window.addEventListener('error', onError);
        await TestBed.configureTestingModule({
            imports: [TextEditorPositionHostComponent, ThyPopoverModule, ThyTooltipModule, ThySlideModule],
            providers: [provideAnimations(), provideHttpClient(), THY_NOTIFY_DEFAULT_CONFIG_PROVIDER]
        }).compileComponents();

        fixture = TestBed.createComponent(TextEditorPositionHostComponent);
        host = fixture.componentInstance;
        host.height = 600;
        fixture.detectChanges();
        await waitUntil(() => !!fixture.nativeElement.querySelector('canvas'), '表格 canvas 未渲染');
    });

    afterEach(() => {
        window.removeEventListener('error', onError);
        const gridDebug = fixture?.debugElement.query(By.directive(AITableGrid));
        gridDebug?.injector.get(AITableGridEventService).closeCellEditor();
        fixture?.destroy();
        TestBed.resetTestingModule();
        document.querySelectorAll('.grid-cell-editor').forEach((node) => node.remove());
    });

    it('移除当前编辑记录后把高度从 600px 调到 520px，不应抛错且后续缩放不再查询已删除记录', async () => {
        const gridDebug = fixture.debugElement.query(By.directive(AITableGrid));
        const grid = gridDebug.componentInstance as AITableGrid;
        const view = fixture.nativeElement.querySelector('.ai-table-grid-view') as HTMLElement;
        const targetRecordId = 'record-1';
        const rowIndex = grid.aiTable.context!.visibleRowsIndexMap().get(targetRecordId)!;
        const columnIndex = grid.aiTable.context!.visibleColumnsIndexMap().get(TEXT_FIELD_ID)!;
        const rowHeight = grid.coordinate().rowHeight;
        const cellX =
            view.getBoundingClientRect().left +
            grid.coordinate().getColumnOffset(columnIndex) +
            Math.min(24, grid.coordinate().getColumnWidth(columnIndex) / 2);
        const cellY = view.getBoundingClientRect().top + grid.coordinate().getRowOffset(rowIndex) + rowHeight / 2;
        const stage = Konva.stages[Konva.stages.length - 1];
        const contentRect = stage.content.getBoundingClientRect();

        await waitUntil(() => {
            fixture.detectChanges();
            return !!stage.getIntersection({ x: cellX - contentRect.left, y: cellY - contentRect.top });
        }, '未命中首行单行文本单元格');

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

        host.records.update((records) => records.filter((record) => record._id !== targetRecordId));
        fixture.detectChanges();
        await waitUntil(
            () => !grid.aiTable.context!.visibleRowsIndexMap().has(targetRecordId),
            '当前编辑记录未从可见索引中移除'
        );
        await waitUntil(() => !document.querySelector('.grid-cell-editor'), '记录失效后未结束编辑');

        const hostEl = fixture.nativeElement.querySelector('.grid-host') as HTMLElement;
        host.height = 520;
        hostEl.style.height = '520px';
        fixture.detectChanges();
        await waitUntil(() => Math.abs(hostEl.getBoundingClientRect().height - 520) < 1, '表格高度未更新到 520px');
        await waitForFrame();
        await waitForFrame();

        host.height = 480;
        hostEl.style.height = '480px';
        fixture.detectChanges();
        await waitUntil(() => Math.abs(hostEl.getBoundingClientRect().height - 480) < 1, '表格高度未更新到 480px');
        await waitForFrame();
        await waitForFrame();

        expect(errors).toEqual([]);
        expect(document.querySelector('.grid-cell-editor')).toBeNull();
        expect(grid.aiTable.editingCell()?.path).toBeNull();
    });
});

describe('单行文本编辑框：缩小表格后单元格离开可视区', () => {
    let fixture: ComponentFixture<TextEditorPositionHostComponent>;
    let host: TextEditorPositionHostComponent;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [TextEditorPositionHostComponent, ThyPopoverModule, ThyTooltipModule, ThySlideModule],
            providers: [provideAnimations(), provideHttpClient(), THY_NOTIFY_DEFAULT_CONFIG_PROVIDER]
        }).compileComponents();

        fixture = TestBed.createComponent(TextEditorPositionHostComponent);
        host = fixture.componentInstance;
        host.height = 600;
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

    async function openTextEditor(recordId: string) {
        const grid = fixture.debugElement.query(By.directive(AITableGrid)).componentInstance as AITableGrid;
        const view = fixture.nativeElement.querySelector('.ai-table-grid-view') as HTMLElement;
        const rowIndex = grid.aiTable.context!.visibleRowsIndexMap().get(recordId)!;
        const columnIndex = grid.aiTable.context!.visibleColumnsIndexMap().get(TEXT_FIELD_ID)!;
        const rowHeight = grid.coordinate().rowHeight;
        const cellX =
            view.getBoundingClientRect().left +
            grid.coordinate().getColumnOffset(columnIndex) +
            Math.min(24, grid.coordinate().getColumnWidth(columnIndex) / 2);
        const cellY = view.getBoundingClientRect().top + grid.coordinate().getRowOffset(rowIndex) + rowHeight / 2;
        const stage = Konva.stages[Konva.stages.length - 1];
        const contentRect = stage.content.getBoundingClientRect();

        await waitUntil(() => {
            fixture.detectChanges();
            return !!stage.getIntersection({ x: cellX - contentRect.left, y: cellY - contentRect.top });
        }, `未命中单行文本单元格 ${recordId}`);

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
        return { grid, view, rowIndex, rowHeight };
    }

    async function resizeHost(height: number) {
        const hostEl = fixture.nativeElement.querySelector('.grid-host') as HTMLElement;
        host.height = height;
        hostEl.style.height = `${height}px`;
        fixture.detectChanges();
        await waitUntil(() => Math.abs(hostEl.getBoundingClientRect().height - height) < 1, `表格高度未更新到 ${height}px`);
        await waitForFrame();
        await waitForFrame();
    }

    it('底部行打开编辑框后把高度收到单元格完全离开可视区，应关闭编辑框', async () => {
        const grid = fixture.debugElement.query(By.directive(AITableGrid)).componentInstance as AITableGrid;
        const view = fixture.nativeElement.querySelector('.ai-table-grid-view') as HTMLElement;
        const bounds = getGridVisibleBounds(view);
        const rowHeight = grid.coordinate().rowHeight;
        const visibleRecordIds = grid.aiTable.gridData().records
            .map((record) => record._id)
            .filter((recordId) => {
                const rowIndex = grid.aiTable.context!.visibleRowsIndexMap().get(recordId)!;
                const cellTop =
                    view.getBoundingClientRect().top +
                    grid.coordinate().getRowOffset(rowIndex) -
                    grid.aiTable.context!.scrollState().scrollTop;
                return cellTop >= bounds.top - 1 && cellTop + rowHeight <= bounds.bottom + 1;
            });
        const targetRecordId = visibleRecordIds[visibleRecordIds.length - 1];
        expect(targetRecordId).toBeTruthy();

        const opened = await openTextEditor(targetRecordId!);
        const rowOffset = opened.grid.coordinate().getRowOffset(opened.rowIndex);
        const openedCellTop =
            view.getBoundingClientRect().top + rowOffset - opened.grid.aiTable.context!.scrollState().scrollTop;
        expect(openedCellTop).toBeGreaterThanOrEqual(getGridVisibleBounds(view).top - 1);
        expect(openedCellTop + rowHeight).toBeLessThanOrEqual(getGridVisibleBounds(view).bottom + 1);

        const shrinkHeight = Math.max(160, Math.floor(openedCellTop - view.getBoundingClientRect().top - 8));
        await resizeHost(shrinkHeight);

        const latestView = fixture.nativeElement.querySelector('.ai-table-grid-view') as HTMLElement;
        const latestBounds = getGridVisibleBounds(latestView);
        const latestCellTop =
            latestView.getBoundingClientRect().top + rowOffset - opened.grid.aiTable.context!.scrollState().scrollTop;
        expect(latestCellTop).toBeGreaterThanOrEqual(latestBounds.bottom);

        await waitUntil(() => !document.querySelector('.grid-cell-editor'), '单元格离开可视区后未关闭编辑框');
        expect(opened.grid.aiTable.editingCell()?.path).toBeNull();
    });

    it('缩小后首行仍在可视区内时，编辑框保持打开', async () => {
        const { grid } = await openTextEditor('record-1');
        await resizeHost(420);

        expect(document.querySelector('.grid-cell-editor textarea')).toBeTruthy();
        expect(grid.aiTable.editingCell()?.path).toEqual(['record-1', TEXT_FIELD_ID]);
    });
});

describe('单行文本编辑框：右侧部分可见单元格双击', () => {
    let fixture: ComponentFixture<TextEditorPositionHostComponent>;
    let host: TextEditorPositionHostComponent;
    const rightColumnWidth = 200;
    const rightFields: AITableField[] = Array.from({ length: 8 }, (_, index) => ({
        _id: `fieldId_text_${index + 1}`,
        name: `文本 ${index + 1}`,
        type: AITableFieldType.text,
        width: rightColumnWidth
    }));
    const targetFieldId = rightFields[rightFields.length - 1]._id;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [TextEditorPositionHostComponent, ThyPopoverModule, ThyTooltipModule, ThySlideModule],
            providers: [provideAnimations(), provideHttpClient(), THY_NOTIFY_DEFAULT_CONFIG_PROVIDER]
        }).compileComponents();

        fixture = TestBed.createComponent(TextEditorPositionHostComponent);
        host = fixture.componentInstance;
        host.fields.set(rightFields);
        host.records.update((records) =>
            records.map((record) => ({
                ...record,
                values: Object.fromEntries(rightFields.map((field) => [field._id, `短文本 ${record._id}`]))
            }))
        );
        host.width = window.innerWidth;
        host.height = Math.min(480, window.innerHeight);
        const root = fixture.nativeElement as HTMLElement;
        root.style.position = 'fixed';
        root.style.left = '0';
        root.style.top = '0';
        fixture.detectChanges();
        await waitUntil(() => !!fixture.nativeElement.querySelector('canvas'), '表格 canvas 未渲染');
        await waitUntil(() => {
            const view = fixture.nativeElement.querySelector('.ai-table-grid-view') as HTMLElement | null;
            return !!view && Math.abs(view.getBoundingClientRect().width - window.innerWidth) < 2;
        }, '表格宽度未与窗口对齐');
    });

    afterEach(() => {
        const gridDebug = fixture?.debugElement.query(By.directive(AITableGrid));
        gridDebug?.injector.get(AITableGridEventService).closeCellEditor();
        fixture?.destroy();
        TestBed.resetTestingModule();
        document.querySelectorAll('.grid-cell-editor').forEach((node) => node.remove());
    });

    it('横向滚动到文本列只有左半部分可见后双击，单元格完整进入可视区且编辑框落在窗口内', async () => {
        const gridDebug = fixture.debugElement.query(By.directive(AITableGrid));
        const grid = gridDebug.componentInstance as AITableGrid;
        const view = fixture.nativeElement.querySelector('.ai-table-grid-view') as HTMLElement;
        const viewRect = view.getBoundingClientRect();
        const columnIndex = grid.aiTable.context!.visibleColumnsIndexMap().get(targetFieldId)!;
        const columnWidth = grid.coordinate().getColumnWidth(columnIndex);
        const columnOffset = grid.coordinate().getColumnOffset(columnIndex);
        const visibleStrip = columnWidth / 2;
        const desiredCellLeft = viewRect.right - visibleStrip;
        const scrollLeft = Math.max(0, columnOffset - (desiredCellLeft - viewRect.left));

        expect(columnIndex).toBeGreaterThanOrEqual(grid.coordinate().frozenColumnCount);

        grid.scrollAction({ deltaX: scrollLeft, deltaY: 0, shiftKey: false });
        fixture.detectChanges();
        await waitUntil(
            () => Math.abs((grid.aiTable.context!.scrollState().scrollLeft ?? 0) - scrollLeft) < 1,
            `横向滚动未到位，期望 ${scrollLeft}，实际 ${grid.aiTable.context!.scrollState().scrollLeft}`
        );
        await waitUntil(() => grid.aiTable.context!.scrollState().isScrolling === false, '滚动状态未结束');
        fixture.detectChanges();
        await waitForFrame();

        const latestViewRect = view.getBoundingClientRect();
        const actualScrollLeft = grid.aiTable.context!.scrollState().scrollLeft;
        const cellLeft = latestViewRect.left + columnOffset - actualScrollLeft;
        const cellRight = cellLeft + columnWidth;
        expect(cellLeft).toBeLessThan(latestViewRect.right);
        expect(cellRight).toBeGreaterThan(latestViewRect.right);
        expect(cellRight).toBeGreaterThan(window.innerWidth);

        const rowIndex = grid.aiTable.context!.visibleRowsIndexMap().get('record-1')!;
        const rowHeight = grid.coordinate().rowHeight;
        const cellX = cellLeft + visibleStrip / 2;
        const cellY = latestViewRect.top + grid.coordinate().getRowOffset(rowIndex) + rowHeight / 2;
        const stage = Konva.stages[Konva.stages.length - 1];
        const contentRect = stage.content.getBoundingClientRect();

        await waitUntil(() => {
            fixture.detectChanges();
            return !!stage.getIntersection({ x: cellX - contentRect.left, y: cellY - contentRect.top });
        }, '未命中右侧部分可见的单行文本单元格');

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
        await waitUntil(
            () => grid.coordinate().getCellIsFullRenderInfo(grid.aiTable, ['record-1', targetFieldId]).isCellCanFullRender,
            '双击编辑后单元格未完整进入可视区'
        );
        await waitForFrame();
        await waitForFrame();

        const editor = document.querySelector('.grid-cell-editor') as HTMLElement;
        const editorRect = editor.getBoundingClientRect();
        const viewportLeft = window.visualViewport?.offsetLeft ?? 0;
        const viewportRight = viewportLeft + (window.visualViewport?.width ?? window.innerWidth);
        const editorViewRect = view.getBoundingClientRect();
        const latestScrollLeft = grid.aiTable.context!.scrollState().scrollLeft;
        const latestCellLeft = editorViewRect.left + columnOffset - latestScrollLeft;
        const latestCellRight = latestCellLeft + columnWidth;

        expect(latestCellLeft).toBeGreaterThanOrEqual(editorViewRect.left - 1);
        expect(latestCellRight).toBeLessThanOrEqual(editorViewRect.right + 1);
        expect(editorRect.width).toBeGreaterThan(visibleStrip);
        expect(editorRect.left).toBeGreaterThanOrEqual(viewportLeft - 1);
        expect(editorRect.right).toBeLessThanOrEqual(viewportRight + 1);
        expect(editorRect.right).toBeLessThanOrEqual(window.innerWidth + 1);
        expect(editorRect.left).toBeLessThan(latestCellRight);
        expect(editorRect.right).toBeGreaterThan(latestCellLeft);
    });
});
