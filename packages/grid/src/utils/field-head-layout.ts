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
