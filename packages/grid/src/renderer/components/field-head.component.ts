import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { StageConfig } from 'konva/lib/Stage';
import { KoContainer, KoShape } from '../../angular-konva';
import {
    AI_TABLE_ACTION_COMMON_SIZE,
    AI_TABLE_CELL_PADDING,
    AI_TABLE_FIELD_HEAD,
    AI_TABLE_FIELD_HEAD_DESCRIPTION,
    AI_TABLE_FIELD_HEAD_ICON_GAP_SIZE,
    AI_TABLE_FIELD_HEAD_MORE,
    AI_TABLE_FIELD_HEAD_OPACITY_LINE,
    AI_TABLE_ICON_COMMON_SIZE,
    AI_TABLE_OFFSET,
    AI_TABLE_ROW_HEAD_EXPAND_WIDTH,
    AI_TABLE_TEXT_LINE_HEIGHT,
    Colors,
    DEFAULT_FONT_SIZE,
    IconPathMap,
    InfoCirclePath,
    MoreStandOutlinedPath
} from '../../constants';
import { AITableFieldHeadConfig } from '../../types';
import { generateTargetName, getFieldHeadLayout, TextMeasure, truncateFieldHeadText } from '../../utils';
import { AITableFieldIcon } from './field-icon.component';
import { AITableIcon } from './icon.component';
import { AITableTextComponent } from './text.component';

@Component({
    selector: 'ai-table-field-head',
    template: `
        <ko-group [config]="groupConfig()">
            <ko-rect [config]="bgConfig()"></ko-rect>
            <ko-group>
                @if (layout().showFieldTypeIcon) {
                    <ai-table-field-icon [config]="fieldIconConfig()"></ai-table-field-icon>
                }
                <ai-table-text [config]="textConfig()"></ai-table-text>
                @if (hasDescription()) {
                    <ai-table-icon [config]="descriptionIconConfig()"></ai-table-icon>
                }
                @if (config().iconVisible) {
                    <ai-table-icon [config]="moreIconConfig()"></ai-table-icon>
                }
            </ko-group>
            <ko-line [config]="fieldOpacityLineConfig()"></ko-line>
        </ko-group>
    `,
    imports: [KoContainer, KoShape, AITableFieldIcon, AITableTextComponent, AITableIcon],
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class AITableFieldHead {
    config = input.required<AITableFieldHeadConfig>();

    textMeasure = TextMeasure();

    hasDescription = computed(() => !!this.config().field.description?.trim());

    layout = computed(() => {
        const { width, iconVisible } = this.config();
        return getFieldHeadLayout({
            width,
            hasDescription: this.hasDescription(),
            iconVisible: !!iconVisible
        });
    });

    textData = computed(() => {
        const fieldName = this.config().field.name;
        const available = Math.max(this.layout().availableTextWidth, 0);
        this.textMeasure.setFont({ fontSize: DEFAULT_FONT_SIZE });
        const ctx = this.textMeasure.context;
        return truncateFieldHeadText(fieldName, available, (text) => ctx?.measureText(text).width ?? 0);
    });

    textLayoutWidth = computed(() => {
        const available = Math.max(this.layout().availableTextWidth, 0);
        const measured = Math.max(this.textData().width, 0);
        if (this.textData().isOverflow || measured >= available) {
            return available;
        }
        // 使用实测宽度，避免短列名被 TEXT_MIN_WIDTH 撑开导致 description 图标离文字过远
        return measured;
    });

    groupConfig = computed<Partial<StageConfig>>(() => {
        return {
            x: this.config().x,
            y: this.config().y
        };
    });

    bgConfig = computed(() => {
        const { field, width, height, stroke, isSelected, iconVisible, isFirstHead, showExpandIcon } = this.config();
        const shouldExtendLeft = isFirstHead && showExpandIcon && !isSelected;
        const bgWidth = shouldExtendLeft ? width + AI_TABLE_ROW_HEAD_EXPAND_WIDTH : width;
        const bgX = shouldExtendLeft ? AI_TABLE_OFFSET - AI_TABLE_ROW_HEAD_EXPAND_WIDTH : AI_TABLE_OFFSET;

        return {
            x: bgX,
            y: AI_TABLE_OFFSET,
            name: generateTargetName({
                targetName: AI_TABLE_FIELD_HEAD,
                fieldId: field._id
            }),
            width: bgWidth,
            height: height,
            fill: isSelected ? Colors.headSelectedBgColor : iconVisible ? Colors.gray80 : Colors.white,
            stroke: stroke || Colors.gray200,
            strokeWidth: 1,
            opacity: 1
        };
    });

    fieldIconConfig = computed(() => {
        const { field, height } = this.config();
        return {
            field: field,
            x: AI_TABLE_CELL_PADDING,
            y: (height - AI_TABLE_ICON_COMMON_SIZE) / 2,
            width: AI_TABLE_ICON_COMMON_SIZE,
            height: AI_TABLE_ICON_COMMON_SIZE,
            fill: Colors.gray600,
            path: IconPathMap[field.icon!]
        };
    });

    textConfig = computed(() => {
        const { height } = this.config();
        return {
            x: this.layout().textOffset,
            y: undefined,
            width: this.textLayoutWidth(),
            height: height + 2,
            text: this.textData().text,
            ellipsis: false,
            lineHeight: AI_TABLE_TEXT_LINE_HEIGHT
        };
    });

    descriptionIconConfig = computed(() => {
        const { field, height, isHoverDescriptionIcon } = this.config();
        const afterText = this.layout().textOffset + this.textLayoutWidth() + AI_TABLE_FIELD_HEAD_ICON_GAP_SIZE;
        return {
            name: generateTargetName({
                targetName: AI_TABLE_FIELD_HEAD_DESCRIPTION,
                fieldId: field._id
            }),
            x: Math.min(afterText, this.layout().trailingIconsStartX),
            y: (height - AI_TABLE_ICON_COMMON_SIZE) / 2,
            data: InfoCirclePath,
            fill: isHoverDescriptionIcon ? Colors.primary : Colors.gray600,
            background: Colors.transparent,
            backgroundWidth: AI_TABLE_ICON_COMMON_SIZE,
            backgroundHeight: AI_TABLE_ICON_COMMON_SIZE,
            size: AI_TABLE_ICON_COMMON_SIZE
        };
    });

    moreIconConfig = computed(() => {
        const { field, width, height, isHoverIcon, isSelected } = this.config();
        const commonIconOffsetY = (height - AI_TABLE_ACTION_COMMON_SIZE) / 2;
        return {
            name: generateTargetName({
                targetName: AI_TABLE_FIELD_HEAD_MORE,
                fieldId: field._id
            }),
            x: width - AI_TABLE_ACTION_COMMON_SIZE,
            y: commonIconOffsetY,
            data: MoreStandOutlinedPath,
            fill: isHoverIcon ? Colors.primary : Colors.gray600,
            background: Colors.transparent,
            backgroundWidth: AI_TABLE_ACTION_COMMON_SIZE,
            backgroundHeight: AI_TABLE_ACTION_COMMON_SIZE,
            cornerRadius: 4
        };
    });

    fieldOpacityLineConfig = computed(() => {
        const { field, width, height } = this.config();
        return {
            x: AI_TABLE_OFFSET + width,
            y: AI_TABLE_OFFSET,
            name: generateTargetName({
                targetName: AI_TABLE_FIELD_HEAD_OPACITY_LINE,
                fieldId: field._id
            }),
            points: [0, 0, 0, height],
            stroke: Colors.transparent,
            strokeWidth: 6
        };
    });
}
