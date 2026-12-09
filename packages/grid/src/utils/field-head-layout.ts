import {
    AI_TABLE_ACTION_COMMON_SIZE,
    AI_TABLE_CELL_PADDING,
    AI_TABLE_FIELD_HEAD_ICON_GAP_SIZE,
    AI_TABLE_FIELD_HEAD_TEXT_MIN_WIDTH,
    AI_TABLE_ICON_COMMON_SIZE
} from '../constants';

export interface AITableFieldHeadLayoutInput {
    width: number;
    hasDescription: boolean;
    iconVisible: boolean;
}

export interface AITableFieldHeadLayout {
    showFieldTypeIcon: boolean;
    textOffset: number;
    availableTextWidth: number;
    trailingIconsStartX: number;
}

export interface TruncateFieldHeadTextResult {
    text: string;
    width: number;
    isOverflow: boolean;
}

/** 表头布局：类型图标显隐不随 hover more 变化；文字宽度与右侧 info/more 对齐 */
export function getFieldHeadLayout(input: AITableFieldHeadLayoutInput): AITableFieldHeadLayout {
    const { width, hasDescription, iconVisible } = input;
    const textOffsetWithIcon = AI_TABLE_CELL_PADDING + AI_TABLE_ICON_COMMON_SIZE + AI_TABLE_FIELD_HEAD_ICON_GAP_SIZE;

    // 按非 hover 占位判断，避免 more 出现时类型图标闪烁消失
    const restEnd = hasDescription
        ? width - AI_TABLE_CELL_PADDING - AI_TABLE_ICON_COMMON_SIZE - AI_TABLE_FIELD_HEAD_ICON_GAP_SIZE
        : width - AI_TABLE_CELL_PADDING;
    const showFieldTypeIcon = restEnd - textOffsetWithIcon >= AI_TABLE_FIELD_HEAD_TEXT_MIN_WIDTH;

    const trailingIconsStartX = hasDescription
        ? iconVisible
            ? width - AI_TABLE_ACTION_COMMON_SIZE - AI_TABLE_ICON_COMMON_SIZE
            : width - AI_TABLE_CELL_PADDING - AI_TABLE_ICON_COMMON_SIZE
        : iconVisible
          ? width - AI_TABLE_ACTION_COMMON_SIZE
          : width - AI_TABLE_CELL_PADDING;

    const textOffset = showFieldTypeIcon ? textOffsetWithIcon : AI_TABLE_CELL_PADDING;
    const gap = hasDescription || iconVisible ? AI_TABLE_FIELD_HEAD_ICON_GAP_SIZE : 0;

    return {
        showFieldTypeIcon,
        textOffset,
        availableTextWidth: trailingIconsStartX - textOffset - gap,
        trailingIconsStartX
    };
}

/**
 * 表头列名截断：按码点截断，保证输出实测宽度严格 <= available。
 * measureTextWidth 由调用方注入（Canvas / 单测 mock）。
 */
export function truncateFieldHeadText(
    fieldName: string,
    availableWidth: number,
    measureTextWidth: (text: string) => number
): TruncateFieldHeadTextResult {
    const normalized = fieldName.replace(/\r|\n/g, ' ');
    const available = Math.max(availableWidth, 0);
    const natural = measureTextWidth(normalized);
    if (natural <= available) {
        return { text: normalized, width: Math.min(natural, available), isOverflow: false };
    }

    const ellipsis = '…';
    const ellipsisWidth = measureTextWidth(ellipsis);
    if (available < ellipsisWidth) {
        return { text: '', width: 0, isOverflow: true };
    }

    const chars = Array.from(normalized);
    let end = chars.length;
    while (end > 0 && measureTextWidth(chars.slice(0, end).join('') + ellipsis) > available) {
        end--;
    }
    const text = end > 0 ? `${chars.slice(0, end).join('')}${ellipsis}` : ellipsis;
    const textWidth = measureTextWidth(text);
    return { text, width: Math.min(textWidth, available), isOverflow: true };
}
