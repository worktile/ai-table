import { WebsocketProvider } from 'y-websocket';
import * as Y from 'yjs';

const DEMO_USER_LOCAL_STORAGE_KEY = 'ai-table-demo-collaborator-user';

export const DEMO_COLLABORATOR_COLORS = [
    '#5AD8A6',
    '#5B8FF9',
    '#5D7092',
    '#F6BD16',
    '#6F5EF9',
    '#6DC8EC',
    '#945FB9',
    '#FF9845',
    '#1E9493'
];

function hexToRgba(hex: string, alpha: number): string {
    const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
    if (!match) {
        return hex;
    }
    let value = match[1];
    if (value.length === 3) {
        value = value
            .split('')
            .map((char) => char + char)
            .join('');
    }
    const r = parseInt(value.slice(0, 2), 16);
    const g = parseInt(value.slice(2, 4), 16);
    const b = parseInt(value.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${alpha})`;
}

function getDemoUser(): { uid: string; name: string; display_name: string } {
    try {
        const stored = localStorage.getItem(DEMO_USER_LOCAL_STORAGE_KEY);
        if (stored) {
            const parsed = JSON.parse(stored);
            if (parsed?.uid && (parsed?.display_name || parsed?.name)) {
                const displayName = parsed.display_name || parsed.name;
                return { uid: parsed.uid, name: parsed.name || displayName, display_name: displayName };
            }
        }
    } catch {
        // ignore invalid localStorage
    }

    const uid = `demo-${Math.random().toString(36).slice(2, 10)}`;
    const display_name = `协作者${uid.slice(-4)}`;
    const user = { uid, name: display_name, display_name };
    try {
        localStorage.setItem(DEMO_USER_LOCAL_STORAGE_KEY, JSON.stringify(user));
    } catch {
        // ignore storage failures
    }
    return user;
}

export const getProvider = (doc: Y.Doc, room: string, isDev: boolean) => {
    // 在线地址：wss://demos.yjs.dev/ws
    const prodUrl = `ws${location.protocol.slice(4)}//${location.host}/collaboration`;
    const devUrl = `ws${location.protocol.slice(4)}//${location.hostname}:3000`;
    const provider = new WebsocketProvider(isDev ? devUrl : prodUrl, room, doc);

    // 同一 provider 会话内颜色固定
    const color = DEMO_COLLABORATOR_COLORS[Math.floor(Math.random() * DEMO_COLLABORATOR_COLORS.length)];
    const user = getDemoUser();
    provider.awareness.setLocalState({
        ...(provider.awareness.getLocalState() || {}),
        user,
        color,
        alphaColor: hexToRgba(color, 0.2)
    });

    return provider;
};
