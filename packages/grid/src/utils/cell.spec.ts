import { signal } from '@angular/core';
import { AITable } from '../core';
import { AITableCellInfo } from '../types';
import { closeExpendCell, expandCell, setExpandCellInfo } from './cell';

function createExpandTable(initial: AITableCellInfo = { path: null }): AITable {
    return {
        expendCell: signal(initial)
    } as AITable;
}

describe('expandCell / closeExpendCell', () => {
    it('展开新单元格时重置上一次的 width、height 和 offsetY', () => {
        const aiTable = createExpandTable({
            path: ['record-a', 'field-a'],
            width: 180,
            height: 220,
            offsetY: -175
        });

        expandCell(aiTable, ['record-b', 'field-b']);

        expect(aiTable.expendCell()).toEqual({
            path: ['record-b', 'field-b'],
            width: undefined,
            height: undefined,
            offsetY: 0
        });
    });

    it('关闭展开时清空 path 并重置 width、height 和 offsetY', () => {
        const aiTable = createExpandTable({
            path: ['record-a', 'field-a'],
            width: 180,
            height: 220,
            offsetY: -175
        });

        closeExpendCell(aiTable);

        expect(aiTable.expendCell()).toEqual({
            path: null,
            width: undefined,
            height: undefined,
            offsetY: 0
        });
    });

    it('仅更新展开尺寸时保留当前 path', () => {
        const aiTable = createExpandTable({
            path: ['record-a', 'field-a'],
            width: undefined,
            height: undefined,
            offsetY: 0
        });

        setExpandCellInfo(aiTable, { width: 160, height: 90, offsetY: -45 });

        expect(aiTable.expendCell()).toEqual({
            path: ['record-a', 'field-a'],
            width: 160,
            height: 90,
            offsetY: -45
        });
    });
});
