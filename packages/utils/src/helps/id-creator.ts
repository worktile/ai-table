import { shortId } from './short-id';

/**
 * 核心实体 id 长度
 * 12 位 URL 安全字符（64 进制）约 72 bit 随机熵，在缩短 JSON key 的同时保证足够低的碰撞概率
 */
export const ID_SIZE = 12;

export function idCreator() {
    return shortId(undefined, ID_SIZE);
}
