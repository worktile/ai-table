import { AIRecordFieldIdPath, AITableAwarenessCursorPayload, AITableAwarenessState, AITableCollaborator, AITableCollaboratorCursor } from '../types';

const MAX_FIELD_ID_LENGTH = 64;

function isValidId(value: unknown): value is string {
    return typeof value === 'string' && value.length > 0 && value.length <= MAX_FIELD_ID_LENGTH;
}

function isValidPath(value: unknown): value is AIRecordFieldIdPath {
    return Array.isArray(value) && value.length === 2 && isValidId(value[0]) && isValidId(value[1]);
}

function parseCellKey(key: string): AIRecordFieldIdPath | null {
    if (typeof key !== 'string') {
        return null;
    }
    const index = key.indexOf(':');
    if (index <= 0 || index === key.length - 1) {
        return null;
    }
    const recordId = key.slice(0, index);
    const fieldId = key.slice(index + 1);
    if (!isValidId(recordId) || !isValidId(fieldId)) {
        return null;
    }
    return [recordId, fieldId];
}

/** 本地选区 → awareness cursor 负载；无 activeCell 返回 null */
export function encodeCursor(selection: {
    activeCell: AIRecordFieldIdPath | null;
    selectedCells: ReadonlySet<string>;
}): AITableAwarenessCursorPayload | null {
    const activeCell = selection?.activeCell;
    if (!isValidPath(activeCell)) {
        return null;
    }

    const payload: AITableAwarenessCursorPayload = {
        activeCell: [activeCell[0], activeCell[1]]
    };

    const cells = selection.selectedCells;
    if (!cells || typeof cells[Symbol.iterator] !== 'function') {
        return payload;
    }

    let first: AIRecordFieldIdPath | null = null;
    let last: AIRecordFieldIdPath | null = null;
    let count = 0;
    for (const key of cells) {
        const path = parseCellKey(key);
        if (!path) {
            continue;
        }
        count++;
        if (!first) {
            first = path;
        }
        last = path;
    }

    if (count > 1 && first && last && (first[0] !== last[0] || first[1] !== last[1])) {
        payload.selection = [first, last];
    }

    return payload;
}

/** 校验并解码 awareness 的 cursor 字段；非法返回 null（不抛错） */
export function decodeCursor(raw: unknown): AITableCollaboratorCursor | null {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        return null;
    }

    const record = raw as Record<string, unknown>;
    if (!isValidPath(record['activeCell'])) {
        return null;
    }

    const cursor: AITableCollaboratorCursor = {
        activeCell: [record['activeCell'][0], record['activeCell'][1]]
    };

    const selection = record['selection'];
    if (Array.isArray(selection) && selection.length === 2 && isValidPath(selection[0]) && isValidPath(selection[1])) {
        cursor.selection = [[selection[0][0], selection[0][1]], [selection[1][0], selection[1][1]]];
    }

    return cursor;
}

/** awareness states → 远端协作者列表 */
export function buildCollaboratorsFromAwareness(
    states: Iterable<readonly [number, AITableAwarenessState | null | undefined]>,
    selfClientId?: number
): AITableCollaborator[] {
    const collaborators: AITableCollaborator[] = [];

    for (const entry of states) {
        if (!entry) {
            continue;
        }
        const [clientId, state] = entry;
        if (selfClientId !== undefined && clientId === selfClientId) {
            continue;
        }
        if (!state || typeof state !== 'object') {
            continue;
        }
        const uid = state.user?.uid;
        if (typeof uid !== 'string' || !uid) {
            continue;
        }
        if (typeof state.color !== 'string' || !state.color) {
            continue;
        }

        const collaborator: AITableCollaborator = {
            uid,
            display_name: state.user?.display_name || state.user?.name || '',
            color: state.color,
            cursor: decodeCursor(state.cursor)
        };
        if (typeof state.alphaColor === 'string' && state.alphaColor) {
            collaborator.alphaColor = state.alphaColor;
        }
        collaborators.push(collaborator);
    }

    return collaborators;
}
