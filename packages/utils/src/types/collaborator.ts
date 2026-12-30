import { AIRecordFieldIdPath } from './core';

export interface AITableCollaboratorCursor {
    /** 当前活动单元格 [recordId, fieldId]；无则 null */
    activeCell: AIRecordFieldIdPath | null;
    /** 选区首尾两格 [first, last]；单格选区或无选区时省略/null */
    selection?: [AIRecordFieldIdPath, AIRecordFieldIdPath] | null;
}

export interface AITableCollaborator {
    /** 协作者 uid（来自 awareness.user.uid；排序与去重 key） */
    uid: string;
    /** 姓名标签文本（user.display_name，回退 user.name） */
    display_name: string;
    /** 主色：活动单元格描边 + 姓名标签底色 */
    color: string;
    /** 选区底色（rgba 0.2）；缺省时按 color 派生 */
    alphaColor?: string;
    /** 远端光标；null/缺省表示该协作者当前无光标（不绘制） */
    cursor?: AITableCollaboratorCursor | null;
}

/** awareness 的 cursor 字段（JSON 可序列化） */
export interface AITableAwarenessCursorPayload {
    activeCell: AIRecordFieldIdPath;
    selection?: [AIRecordFieldIdPath, AIRecordFieldIdPath];
}

/** awareness state 读取用的宽松结构 */
export interface AITableAwarenessState {
    user?: { uid?: string; name?: string; display_name?: string; avatar?: string };
    color?: string;
    alphaColor?: string;
    cursor?: unknown;
}
