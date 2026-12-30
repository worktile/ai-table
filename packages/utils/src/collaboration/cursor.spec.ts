import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AITableAwarenessState } from '../types';
import { buildCollaboratorsFromAwareness, decodeCursor, encodeCursor } from './cursor';

describe('encodeCursor', () => {
    it('无 activeCell 返回 null', () => {
        assert.equal(encodeCursor({ activeCell: null, selectedCells: new Set() }), null);
        assert.equal(encodeCursor({ activeCell: ['', 'f1'], selectedCells: new Set() }), null);
        assert.equal(encodeCursor({ activeCell: ['r1'] as any, selectedCells: new Set() }), null);
    });

    it('单格选区只写 activeCell', () => {
        assert.deepEqual(encodeCursor({ activeCell: ['r1', 'f1'], selectedCells: new Set(['r1:f1']) }), {
            activeCell: ['r1', 'f1']
        });
        assert.deepEqual(encodeCursor({ activeCell: ['r1', 'f1'], selectedCells: new Set() }), {
            activeCell: ['r1', 'f1']
        });
    });

    it('多格选区写首尾两格', () => {
        const payload = encodeCursor({
            activeCell: ['r1', 'f1'],
            selectedCells: new Set(['r1:f1', 'r1:f2', 'r2:f2'])
        });
        assert.deepEqual(payload, {
            activeCell: ['r1', 'f1'],
            selection: [
                ['r1', 'f1'],
                ['r2', 'f2']
            ]
        });
    });

    it('首尾相同不写 selection', () => {
        const payload = encodeCursor({
            activeCell: ['r1', 'f1'],
            selectedCells: new Set(['r1:f1', 'r1:f1'])
        });
        assert.deepEqual(payload, { activeCell: ['r1', 'f1'] });
    });
});

describe('decodeCursor', () => {
    it('解码正常负载', () => {
        assert.deepEqual(decodeCursor({ activeCell: ['r1', 'f1'] }), { activeCell: ['r1', 'f1'] });
        assert.deepEqual(
            decodeCursor({
                activeCell: ['r1', 'f1'],
                selection: [
                    ['r1', 'f1'],
                    ['r2', 'f2']
                ]
            }),
            {
                activeCell: ['r1', 'f1'],
                selection: [
                    ['r1', 'f1'],
                    ['r2', 'f2']
                ]
            }
        );
    });

    it('非法 selection 时忽略该字段但保留 activeCell', () => {
        assert.deepEqual(decodeCursor({ activeCell: ['r1', 'f1'], selection: 'bad' }), { activeCell: ['r1', 'f1'] });
        assert.deepEqual(decodeCursor({ activeCell: ['r1', 'f1'], selection: [['r1', 'f1']] }), { activeCell: ['r1', 'f1'] });
        assert.deepEqual(decodeCursor({ activeCell: ['r1', 'f1'], selection: [['r1', 'f1'], ['', 'f2']] }), {
            activeCell: ['r1', 'f1']
        });
    });

    it('非法输入返回 null', () => {
        assert.equal(decodeCursor(null), null);
        assert.equal(decodeCursor(undefined), null);
        assert.equal(decodeCursor('x'), null);
        assert.equal(decodeCursor([]), null);
        assert.equal(decodeCursor({}), null);
        assert.equal(decodeCursor({ activeCell: null }), null);
        assert.equal(decodeCursor({ activeCell: 'r1:f1' }), null);
        assert.equal(decodeCursor({ activeCell: ['r1'] }), null);
        assert.equal(decodeCursor({ activeCell: ['r1', 1] }), null);
        assert.equal(decodeCursor({ activeCell: ['r1', ''] }), null);
        assert.equal(decodeCursor({ activeCell: ['r1', 'x'.repeat(65)] }), null);
        assert.equal(decodeCursor({ activeCell: ['x'.repeat(65), 'f1'] }), null);
    });
});

describe('buildCollaboratorsFromAwareness', () => {
    const states: [number, AITableAwarenessState | null | undefined][] = [
        [1, { user: { uid: 'self', display_name: '我' }, color: '#111111', cursor: { activeCell: ['r1', 'f1'] } }],
        [2, { user: { uid: 'u2', display_name: '二号' }, color: '#222222', alphaColor: 'rgba(1,1,1,0.2)', cursor: { activeCell: ['r1', 'f2'] } }],
        [3, { user: { uid: 'u3', name: '三号' }, color: '#333333', cursor: { activeCell: 'bad' } }],
        [4, { user: { name: '无 uid' }, color: '#444444' }],
        [5, { user: { uid: 'u5' }, cursor: { activeCell: ['r1', 'f1'] } }],
        [6, null],
        [7, undefined]
    ];

    it('跳过自身与非法 state，回退 name，非法 cursor 置 null', () => {
        const list = buildCollaboratorsFromAwareness(states, 1);
        assert.deepEqual(list, [
            {
                uid: 'u2',
                display_name: '二号',
                color: '#222222',
                alphaColor: 'rgba(1,1,1,0.2)',
                cursor: { activeCell: ['r1', 'f2'] }
            },
            { uid: 'u3', display_name: '三号', color: '#333333', cursor: null }
        ]);
    });

    it('未传 selfClientId 时包含全部合法 state', () => {
        const list = buildCollaboratorsFromAwareness(states);
        assert.deepEqual(
            list.map((item) => item.uid),
            ['self', 'u2', 'u3']
        );
    });
});
