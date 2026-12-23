import { signal } from '@angular/core';
import { AITableFieldType, AITableRecord } from '@ai-table/utils';
import { AI_TABLE_ROW_HEAD_WIDTH, AI_TABLE_ROW_HEIGHT } from '../constants';
import { Coordinate } from '../core';
import { AITable } from '../core/types/ai-table';
import { getCoverCell } from './cover-cell';
import { getGridVisibleBounds } from './position';
import '../renderer/components/cells';

const RECORD_ID = 'record-1';
const FIELD_ID = 'field-text';
const CONTAINER_WIDTH = 480;
const CONTAINER_HEIGHT = 320;
const COLUMN_WIDTH = 200;

describe('getCoverCell', () => {
    let container: HTMLDivElement;
    let coordinate: Coordinate;
    let aiTable: AITable;
    let scrollState: ReturnType<typeof signal<{ scrollTop: number; scrollLeft: number; isScrolling: boolean }>>;

    beforeEach(() => {
        container = document.createElement('div');
        container.className = 'ai-table-grid-view';
        container.style.cssText = `position:fixed;top:0;left:0;width:${CONTAINER_WIDTH}px;height:${CONTAINER_HEIGHT}px;`;
        document.body.appendChild(container);

        coordinate = new Coordinate({
            rowHeight: AI_TABLE_ROW_HEIGHT,
            rowCount: 12,
            columnCount: 1,
            container,
            rowInitSize: AI_TABLE_ROW_HEIGHT,
            columnInitSize: AI_TABLE_ROW_HEAD_WIDTH,
            rowIndicesSizeMap: {},
            columnIndicesSizeMap: { 0: COLUMN_WIDTH },
            frozenColumnCount: 1
        });
        coordinate.containerWidth = CONTAINER_WIDTH;
        coordinate.containerHeight = CONTAINER_HEIGHT;

        scrollState = signal({ scrollTop: 0, scrollLeft: 0, isScrolling: false });
        const records = signal<AITableRecord[]>([
            {
                _id: RECORD_ID,
                short_id: RECORD_ID,
                created_at: 0,
                created_by: '',
                updated_at: 0,
                updated_by: '',
                values: { [FIELD_ID]: '长文本' }
            }
        ]);
        const fields = signal([{ _id: FIELD_ID, name: '文本', type: AITableFieldType.text }]);

        aiTable = {
            records,
            fields,
            gridData: signal({ type: 'grid', records: records(), fields: fields() }),
            recordsMap: signal({ [RECORD_ID]: records()[0] }),
            fieldsMap: signal({ [FIELD_ID]: fields()[0] }),
            selection: signal({
                selectedRecords: new Set(),
                selectedFields: new Set(),
                selectedCells: new Set(),
                activeCell: null,
                selectedEndCell: null
            }),
            expendCell: signal({ path: [RECORD_ID, FIELD_ID] }),
            editingCell: signal({ path: null }),
            keywordsMatchedCells: signal(new Set()),
            keywordsMatchedCellIndex: signal(0),
            keywords: signal(null),
            recordsWillHidden: signal([]),
            recordsWillMove: signal(new Map()),
            context: {
                containerRect: signal({ width: CONTAINER_WIDTH, height: CONTAINER_HEIGHT }),
                scrollState,
                visibleRowsIndexMap: signal(new Map([[RECORD_ID, 0]])),
                visibleColumnsIndexMap: signal(new Map([[FIELD_ID, 0]])),
                pointPosition: signal({ realTargetName: null }),
                frozenColumnCount: signal(1),
                rowHeadWidth: signal(AI_TABLE_ROW_HEAD_WIDTH)
            }
        } as unknown as AITable;
    });

    afterEach(() => {
        container.remove();
    });

    it('原单元格部分露出时判定为仍在可视区内', () => {
        const rowOffset = coordinate.getRowOffset(0);
        const visibleStrip = 20;
        const bounds = getGridVisibleBounds(container);
        const containerTop = container.getBoundingClientRect().top;
        scrollState.set({
            scrollTop: containerTop + rowOffset + AI_TABLE_ROW_HEIGHT - visibleStrip - bounds.bottom,
            scrollLeft: 0,
            isScrolling: false
        });

        expect(getCoverCell(aiTable, coordinate)?.isExpand).toBe(true);
    });

    it('原单元格完全滚出底部后，即使展开层可能残留也不再作为 cover', () => {
        const rowOffset = coordinate.getRowOffset(0);
        const bounds = getGridVisibleBounds(container);
        const containerTop = container.getBoundingClientRect().top;
        scrollState.set({
            scrollTop: containerTop + rowOffset - bounds.bottom,
            scrollLeft: 0,
            isScrolling: false
        });

        expect(containerTop + rowOffset - scrollState().scrollTop).toBe(bounds.bottom);
        expect(getCoverCell(aiTable, coordinate)).toBeUndefined();
        expect(aiTable.expendCell().path).toEqual([RECORD_ID, FIELD_ID]);
    });

    it('原单元格完全滚出顶部后不再作为 cover', () => {
        const rowOffset = coordinate.getRowOffset(0);
        const bounds = getGridVisibleBounds(container);
        const containerTop = container.getBoundingClientRect().top;
        scrollState.set({
            scrollTop: containerTop + rowOffset + AI_TABLE_ROW_HEIGHT - bounds.top,
            scrollLeft: 0,
            isScrolling: false
        });

        expect(getCoverCell(aiTable, coordinate)).toBeUndefined();
    });
});
