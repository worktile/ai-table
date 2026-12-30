import { signal } from '@angular/core';
import { AITableCollaborator, AITableFieldType } from '@ai-table/utils';
import {
    AI_TABLE_CELL_BORDER,
    AI_TABLE_COLLABORATOR_LABEL_GAP,
    AI_TABLE_COLLABORATOR_LABEL_HEIGHT,
    AI_TABLE_COLLABORATOR_LABEL_INSET,
    AI_TABLE_FIELD_HEAD_HEIGHT,
    AI_TABLE_OFFSET,
    AI_TABLE_ROW_HEAD_WIDTH,
    AI_TABLE_ROW_HEIGHT,
    Colors
} from '../constants';
import { Coordinate } from '../core';
import { AITable } from '../core/types/ai-table';
import { AITableRowType } from '../types';
import { buildCollaboratorCursorRenderData } from './collaborator-cursor';

const ROW_HEIGHT = AI_TABLE_ROW_HEIGHT;
const COLUMN_WIDTH = 100;
const FROZEN_COLUMN_COUNT = 1;

describe('buildCollaboratorCursorRenderData', () => {
    let container: HTMLDivElement;
    let coordinate: Coordinate;
    let aiTable: AITable;
    let collaborators: ReturnType<typeof signal<AITableCollaborator[]>>;
    let linearRows: ReturnType<typeof signal<any[]>>;

    const fields = ['f0', 'f1', 'f2', 'f3', 'f4'].map((id) => ({ _id: id, name: id, type: AITableFieldType.text }));
    const recordIds = ['r0', 'r1', 'r2'];

    beforeEach(() => {
        container = document.createElement('div');
        container.style.cssText = 'position:fixed;top:0;left:0;width:600px;height:400px;';
        document.body.appendChild(container);

        const columnIndicesSizeMap: Record<number, number> = {};
        fields.forEach((_, index) => (columnIndicesSizeMap[index] = COLUMN_WIDTH));

        coordinate = new Coordinate({
            rowHeight: ROW_HEIGHT,
            rowCount: 5,
            columnCount: fields.length,
            container,
            rowInitSize: ROW_HEIGHT,
            columnInitSize: AI_TABLE_ROW_HEAD_WIDTH,
            rowIndicesSizeMap: {},
            columnIndicesSizeMap,
            frozenColumnCount: FROZEN_COLUMN_COUNT
        });

        const records = recordIds.map((id) => ({
            _id: id,
            short_id: id,
            created_at: 0,
            created_by: '',
            updated_at: 0,
            updated_by: '',
            values: {}
        }));

        linearRows = signal([
            { _id: 'r0', type: AITableRowType.record },
            { _id: 'r1', type: AITableRowType.record },
            { _id: 'g1', type: AITableRowType.group },
            { _id: 'r2', type: AITableRowType.record },
            { _id: 'add', type: AITableRowType.add }
        ]);

        const visibleRowsIndexMap = signal(
            new Map([
                ['r0', 0],
                ['r1', 1],
                ['g1', 2],
                ['r2', 3],
                ['add', 4]
            ])
        );
        const visibleColumnsIndexMap = signal(new Map(fields.map((field, index) => [field._id, index])));

        collaborators = signal<AITableCollaborator[]>([]);

        const recordsSignal = signal(records);
        const fieldsSignal = signal(fields);

        aiTable = {
            records: recordsSignal,
            fields: fieldsSignal,
            gridData: signal({ type: 'grid', records, fields }),
            recordsMap: signal({}),
            fieldsMap: signal({}),
            selection: signal({
                selectedRecords: new Set(),
                selectedFields: new Set(),
                selectedCells: new Set(),
                activeCell: null,
                selectedEndCell: null
            }),
            expendCell: signal({ path: null }),
            editingCell: signal({ path: null }),
            keywordsMatchedCells: signal(new Set()),
            keywordsMatchedCellIndex: signal(0),
            keywords: signal(null),
            recordsWillHidden: signal([]),
            recordsWillMove: signal(new Map()),
            collaborators,
            context: {
                containerRect: signal({ width: 600, height: 400 }),
                scrollState: signal({ scrollTop: 0, scrollLeft: 0, isScrolling: false }),
                linearRows,
                visibleRowsIndexMap,
                visibleColumnsIndexMap,
                pointPosition: signal({ realTargetName: null }),
                frozenColumnCount: signal(FROZEN_COLUMN_COUNT),
                rowHeadWidth: signal(AI_TABLE_ROW_HEAD_WIDTH)
            }
        } as unknown as AITable;
    });

    afterEach(() => {
        container.remove();
    });

    function build(options: Partial<{ frozen: boolean; rowStartIndex: number; rowStopIndex: number; columnStartIndex: number; columnStopIndex: number }> = {}) {
        return buildCollaboratorCursorRenderData({
            aiTable,
            coordinate,
            rowStartIndex: options.rowStartIndex ?? 0,
            rowStopIndex: options.rowStopIndex ?? 4,
            columnStartIndex: options.columnStartIndex ?? 0,
            columnStopIndex: options.columnStopIndex ?? fields.length - 1,
            frozen: options.frozen ?? false
        });
    }

    function collaborator(uid: string, activeCell: [string, string], extra: Partial<AITableCollaborator> = {}): AITableCollaborator {
        return {
            uid,
            display_name: `用户${uid}`,
            color: '#ff0000',
            cursor: { activeCell },
            ...extra
        };
    }

    it('无 color / 无 cursor / 无 display_name 的协作者跳过', () => {
        collaborators.set([
            collaborator('u1', ['r0', 'f2'], { color: '' }),
            collaborator('u2', ['r0', 'f2'], { cursor: null }),
            collaborator('u3', ['r0', 'f2'], { display_name: '' })
        ]);
        const data = build();
        expect(data.activeCells.length).toBe(0);
        expect(data.labels.length).toBe(0);
        expect(data.selections.length).toBe(0);
    });

    it('不可见单元格、分组头与新增行跳过', () => {
        collaborators.set([
            collaborator('u1', ['hidden-record', 'f2']),
            collaborator('u2', ['r0', 'hidden-field']),
            collaborator('u3', ['g1', 'f2']),
            collaborator('u4', ['add', 'f2'])
        ]);
        const data = build();
        expect(data.activeCells.length).toBe(0);
        expect(data.labels.length).toBe(0);
    });

    it('活动单元格描边与标签几何正确，标签贴在外侧上方', () => {
        collaborators.set([collaborator('u1', ['r1', 'f2'], { color: '#123456' })]);
        const data = build();
        expect(data.activeCells.length).toBe(1);
        const border = data.activeCells[0];
        const cellX = coordinate.getColumnOffset(2) + AI_TABLE_OFFSET;
        const cellY = coordinate.getRowOffset(1) + AI_TABLE_OFFSET;
        expect(border.x).toBe(cellX);
        expect(border.y).toBe(cellY);
        expect(border.width).toBe(COLUMN_WIDTH - AI_TABLE_CELL_BORDER / 2);
        expect(border.height).toBe(ROW_HEIGHT - AI_TABLE_CELL_BORDER / 2);
        expect(border.stroke).toBe('#123456');
        expect(border.strokeWidth).toBe(AI_TABLE_CELL_BORDER);
        expect(border.fillEnabled).toBe(false);
        expect(border.listening).toBe(false);

        expect(data.labels.length).toBe(1);
        const label = data.labels[0];
        expect(label.rect.x).toBe(cellX);
        expect(label.rect.y).toBe(cellY - AI_TABLE_COLLABORATOR_LABEL_HEIGHT - AI_TABLE_COLLABORATOR_LABEL_GAP);
        expect(label.rect.height).toBe(AI_TABLE_COLLABORATOR_LABEL_HEIGHT);
        expect(label.rect.fill).toBe('#123456');
        expect(label.rect.listening).toBe(false);
        expect(label.text.text).toBe('用户u1');
        expect(label.text.fill).toBe(Colors.white);
        expect(label.text.fontSize).toBe(12);
        expect(label.text.listening).toBe(false);
        expect(label.text.height).toBe(AI_TABLE_COLLABORATOR_LABEL_HEIGHT);
        expect(label.rect.width).toBe(label.text.width);
    });

    it('首行标签翻转到单元格内侧左上角', () => {
        collaborators.set([collaborator('u1', ['r0', 'f2'])]);
        const data = build();
        const cellX = coordinate.getColumnOffset(2) + AI_TABLE_OFFSET;
        const cellY = coordinate.getRowOffset(0) + AI_TABLE_OFFSET;
        expect(cellY - AI_TABLE_COLLABORATOR_LABEL_HEIGHT - AI_TABLE_COLLABORATOR_LABEL_GAP).toBeLessThan(AI_TABLE_FIELD_HEAD_HEIGHT);
        expect(data.labels[0].rect.x).toBe(cellX + AI_TABLE_COLLABORATOR_LABEL_INSET);
        expect(data.labels[0].rect.y).toBe(cellY + AI_TABLE_COLLABORATOR_LABEL_INSET);
    });

    it('冻结列只出现在冻结侧，普通侧不重复', () => {
        collaborators.set([collaborator('u1', ['r1', 'f0'])]);
        const frozenData = build({ frozen: true });
        expect(frozenData.activeCells.length).toBe(1);
        expect(frozenData.labels.length).toBe(1);
        expect(frozenData.activeCells[0].x).toBe(coordinate.getColumnOffset(0) + 0.5 + AI_TABLE_OFFSET);

        const normalData = build({ frozen: false });
        expect(normalData.activeCells.length).toBe(0);
        expect(normalData.labels.length).toBe(0);
    });

    it('普通侧单元格不在冻结侧、且受可见列范围限制', () => {
        collaborators.set([collaborator('u1', ['r1', 'f2'])]);
        expect(build({ frozen: true }).activeCells.length).toBe(0);
        expect(build({ frozen: false, columnStartIndex: 0, columnStopIndex: 1 }).activeCells.length).toBe(0);
        expect(build({ frozen: false, columnStartIndex: 2, columnStopIndex: 4 }).activeCells.length).toBe(1);
    });

    it('跨冻结边界的选区被裁剪到两侧', () => {
        collaborators.set([
            collaborator('u1', ['r0', 'f0'], {
                color: '#112233',
                cursor: {
                    activeCell: ['r0', 'f0'],
                    selection: [
                        ['r0', 'f0'],
                        ['r1', 'f2']
                    ]
                }
            })
        ]);

        const frozenData = build({ frozen: true });
        expect(frozenData.selections.length).toBe(2);
        frozenData.selections.forEach((rect) => {
            expect(rect.x).toBe(coordinate.getColumnOffset(0) + AI_TABLE_OFFSET);
            expect(rect.width).toBe(COLUMN_WIDTH);
            expect(rect.fill).toBe('rgba(17,34,51,0.2)');
            expect(rect.stroke).toBe('#112233');
            expect(rect.strokeWidth).toBe(1);
            expect(rect.listening).toBe(false);
            expect(rect.perfectDrawEnabled).toBe(false);
        });
        expect(frozenData.selections[0].y).toBe(coordinate.getRowOffset(0) + AI_TABLE_OFFSET);
        expect(frozenData.selections[1].y).toBe(coordinate.getRowOffset(1) + AI_TABLE_OFFSET);

        const normalData = build({ frozen: false });
        expect(normalData.activeCells.length).toBe(0);
        expect(normalData.labels.length).toBe(0);
        expect(normalData.selections.length).toBe(2);
        normalData.selections.forEach((rect) => {
            expect(rect.x).toBe(coordinate.getColumnOffset(1) + AI_TABLE_OFFSET);
            expect(rect.width).toBe(COLUMN_WIDTH * 2);
            expect(rect.fill).toBe('rgba(17,34,51,0.2)');
        });
    });

    it('选区优先使用 alphaColor', () => {
        collaborators.set([
            collaborator('u1', ['r1', 'f2'], {
                alphaColor: 'rgba(1,2,3,0.2)',
                cursor: {
                    activeCell: ['r1', 'f2'],
                    selection: [
                        ['r1', 'f2'],
                        ['r1', 'f3']
                    ]
                }
            })
        ]);
        const data = build();
        expect(data.selections.length).toBe(1);
        expect(data.selections[0].fill).toBe('rgba(1,2,3,0.2)');
    });

    it('跨分组行的选区逐行分段并跳过非 record 行', () => {
        collaborators.set([
            collaborator('u1', ['r1', 'f2'], {
                cursor: {
                    activeCell: ['r1', 'f2'],
                    selection: [
                        ['r1', 'f2'],
                        ['r2', 'f3']
                    ]
                }
            })
        ]);
        const data = build();
        expect(data.selections.map((rect) => rect.y)).toEqual([
            coordinate.getRowOffset(1) + AI_TABLE_OFFSET,
            coordinate.getRowOffset(3) + AI_TABLE_OFFSET
        ]);
        data.selections.forEach((rect) => {
            expect(rect.x).toBe(coordinate.getColumnOffset(2) + AI_TABLE_OFFSET);
            expect(rect.width).toBe(COLUMN_WIDTH * 2);
        });
    });

    it('选区任一端不可见时整段跳过', () => {
        collaborators.set([
            collaborator('u1', ['r1', 'f2'], {
                cursor: {
                    activeCell: ['r1', 'f2'],
                    selection: [
                        ['r1', 'f2'],
                        ['hidden-record', 'f3']
                    ]
                }
            })
        ]);
        const data = build();
        expect(data.selections.length).toBe(0);
        expect(data.activeCells.length).toBe(1);
    });

    it('单格选区不画选区只画描边', () => {
        collaborators.set([
            collaborator('u1', ['r1', 'f2'], {
                cursor: {
                    activeCell: ['r1', 'f2'],
                    selection: [
                        ['r1', 'f2'],
                        ['r1', 'f2']
                    ]
                }
            })
        ]);
        const data = build();
        expect(data.selections.length).toBe(0);
        expect(data.activeCells.length).toBe(1);
    });

    it('多人同格按 uid 排序且姓名标签横向顺延', () => {
        collaborators.set([
            collaborator('u2', ['r1', 'f2'], { display_name: '乙' }),
            collaborator('u1', ['r1', 'f2'], { display_name: '甲' })
        ]);
        const data = build();
        expect(data.activeCells.length).toBe(2);
        expect(data.labels.length).toBe(2);
        expect(data.labels.map((label) => label.text.text)).toEqual(['甲', '乙']);
        const cellX = coordinate.getColumnOffset(2) + AI_TABLE_OFFSET;
        expect(data.labels[0].rect.x).toBe(cellX);
        expect(data.labels[1].rect.x).toBe(cellX + data.labels[0].rect.width! + 4);
    });

    it('不同活动单元格的标签互不偏移', () => {
        collaborators.set([
            collaborator('u1', ['r1', 'f2'], { display_name: '甲' }),
            collaborator('u2', ['r1', 'f3'], { display_name: '乙' })
        ]);
        const data = build();
        expect(data.labels[0].rect.x).toBe(coordinate.getColumnOffset(2) + AI_TABLE_OFFSET);
        expect(data.labels[1].rect.x).toBe(coordinate.getColumnOffset(3) + AI_TABLE_OFFSET);
    });
});
