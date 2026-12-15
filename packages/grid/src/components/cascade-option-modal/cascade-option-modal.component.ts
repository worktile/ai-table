import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { ThyButton } from 'ngx-tethys/button';
import { ThyDialogRef } from 'ngx-tethys/dialog';
import { ThyIcon } from 'ngx-tethys/icon';
import { ThyInputDirective } from 'ngx-tethys/input';
import { ThyAutofocusDirective } from 'ngx-tethys/shared';
import { AITableField, CascadeSelectSettings } from '@ai-table/utils';
import { AITable } from '../../core';
import { AITableGridI18nKey, getI18nTextByKey } from '../../utils/i18n';
import {
    CASCADE_OPTION_COLOR_PALETTE,
    CASCADE_SELECT_MAX_DEPTH,
    CascadeOptionNode,
    addCascadeChildOption,
    addCascadeRootOption,
    buildCascadeOptionTree,
    canAddCascadeChild,
    collectCascadeOptionDisplayNodes,
    flattenCascadeOptionTree,
    getCascadeOptionColor,
    getCascadeOptionDepth,
    isCascadeCustomColorEnabled,
    removeCascadeOption,
    updateCascadeOptionColor,
    updateCascadeOptionText
} from '../../utils/field';

@Component({
    selector: 'ai-table-cascade-option-modal',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [ThyButton, ThyIcon, ThyInputDirective, ThyAutofocusDirective],
    template: `
        <div class="ai-cascade-option-modal">
            <div class="ai-cascade-option-list">
                @for (item of displayNodes(); track item.node._id) {
                    @let optionColor = getNodeColor(item.node);
                    <div class="ai-cascade-option-row">
                        <div class="ai-cascade-option-node" [style.paddingLeft.px]="(item.depth - 1) * 20">
                            <input
                                thyInput
                                class="ai-cascade-option-input"
                                [value]="item.node.text"
                                (input)="updateNodeText(item.node._id, $event)"
                                [placeholder]="i18nTexts().childPlaceholder"
                            />
                            @if (customColorEnabled()) {
                                <button
                                    type="button"
                                    class="ai-cascade-option-color"
                                    [class.ai-cascade-option-color-active]="isColorPaletteOpen(item.node._id)"
                                    [class.ai-cascade-option-color-selected]="!!optionColor"
                                    [class.ai-cascade-option-color-empty]="!optionColor"
                                    [style.backgroundColor]="optionColor || null"
                                    [title]="i18nTexts().customColor"
                                    [attr.aria-label]="i18nTexts().customColor"
                                    (click)="toggleColorPalette(item.node._id, $event)"
                                >
                                    @if (!optionColor) {
                                        <thy-icon thyIconName="palette"></thy-icon>
                                    }
                                </button>
                            }
                            <div class="ai-cascade-option-actions">
                                @if (item.depth < maxDepth) {
                                    <button
                                        thyButton="default"
                                        thyAppearance="link"
                                        thySize="sm"
                                        type="button"
                                        (click)="startAddChild(item.node._id, $event)"
                                    >
                                        <thy-icon thyIconName="plus"></thy-icon>
                                        <span>{{ i18nTexts().addChild }}</span>
                                    </button>
                                }
                                <button
                                    thyButton="default"
                                    thyAppearance="link"
                                    thySize="sm"
                                    type="button"
                                    (click)="removeOption(item.node._id, $event)"
                                >
                                    <thy-icon thyIconName="trash"></thy-icon>
                                    <span>{{ i18nTexts().delete }}</span>
                                </button>
                            </div>
                        </div>
                        @if (customColorEnabled() && isColorPaletteOpen(item.node._id)) {
                            <div class="ai-cascade-option-palette" [style.paddingLeft.px]="item.depth * 20">
                                <button
                                    type="button"
                                    class="ai-cascade-option-swatch ai-cascade-option-swatch-default"
                                    [class.active]="!optionColor"
                                    [title]="i18nTexts().defaultColor"
                                    [attr.aria-label]="i18nTexts().defaultColor"
                                    (click)="clearNodeColor(item.node._id, $event)"
                                ></button>
                                @for (color of paletteColors; track color) {
                                    <button
                                        type="button"
                                        class="ai-cascade-option-swatch"
                                        [class.active]="isNodeColorSelected(item.node, color)"
                                        [style.backgroundColor]="color"
                                        [title]="color"
                                        [attr.aria-label]="color"
                                        (click)="selectNodeColor(item.node._id, color, $event)"
                                    ></button>
                                }
                            </div>
                        }
                        @if (isAddingChild(item.node._id)) {
                            <div class="ai-cascade-option-child-input" [style.paddingLeft.px]="item.depth * 20">
                                <input
                                    thyInput
                                    class="ai-cascade-option-input"
                                    [thyAutofocus]="true"
                                    [value]="childInput()"
                                    (input)="onChildInput($event)"
                                    (keydown.enter)="addChildOption(item.node._id, $event)"
                                    [placeholder]="i18nTexts().childPlaceholder"
                                />
                                <button
                                    thyButton="default"
                                    thyAppearance="link"
                                    thySize="sm"
                                    type="button"
                                    (click)="cancelAddChild()"
                                >
                                    {{ i18nTexts().cancel }}
                                </button>
                            </div>
                        }
                    </div>
                }
            </div>
            @if (error()) {
                <div class="ai-cascade-option-error">{{ error() }}</div>
            }
            <div class="ai-cascade-option-root-input">
                <input
                    thyInput
                    class="ai-cascade-option-input"
                    [thyAutofocus]="true"
                    [value]="rootInput()"
                    (input)="onRootInput($event)"
                    (keydown.enter)="addRootOption($event)"
                    [placeholder]="i18nTexts().rootPlaceholder"
                />
            </div>
            <div class="ai-cascade-option-footer">
                <button thyButton="default" thyAppearance="link" thySize="sm" type="button" (click)="cancel()">
                    {{ i18nTexts().cancel }}
                </button>
                <button thyButton="primary" thySize="sm" type="button" (click)="confirm()">
                    {{ i18nTexts().confirm }}
                </button>
            </div>
        </div>
    `,
    styles: [
        `
            .ai-cascade-option-modal {
                min-height: 160px;
            }

            .ai-cascade-option-list {
                max-height: 320px;
                overflow-y: auto;
                margin-bottom: 12px;
            }

            .ai-cascade-option-node {
                display: flex;
                align-items: center;
                gap: 8px;
                padding: 4px 0;
            }

            .ai-cascade-option-input {
                flex: 1;
                min-width: 0;
            }

            .ai-cascade-option-color {
                display: flex;
                align-items: center;
                justify-content: center;
                width: 22px;
                height: 22px;
                padding: 0;
                border: 1px solid #d9d9d9;
                border-radius: 50%;
                background-color: #fff;
                color: #8c8c8c;
                cursor: pointer;
                flex-shrink: 0;
            }

            .ai-cascade-option-color:hover,
            .ai-cascade-option-color-active {
                border-color: #6698ff;
            }

            .ai-cascade-option-color-selected {
                border-color: transparent;
            }

            .ai-cascade-option-color-active {
                box-shadow: 0 0 0 2px #ffffff, 0 0 0 4px #6698ff;
            }

            .ai-cascade-option-palette {
                display: flex;
                flex-wrap: wrap;
                align-items: center;
                gap: 8px;
                padding-top: 4px;
                padding-bottom: 8px;
            }

            .ai-cascade-option-swatch {
                width: 18px;
                height: 18px;
                padding: 0;
                border: none;
                border-radius: 50%;
                cursor: pointer;
                flex-shrink: 0;
            }

            .ai-cascade-option-swatch.active {
                box-shadow: 0 0 0 2px #ffffff, 0 0 0 4px #6698ff;
            }

            .ai-cascade-option-swatch-default {
                background: linear-gradient(135deg, #ffffff 44%, #ff5b57 44%, #ff5b57 56%, #ffffff 56%);
                border: 1px solid #d9d9d9;
            }

            .ai-cascade-option-actions {
                display: flex;
                align-items: center;
                flex-shrink: 0;
            }

            .ai-cascade-option-child-input {
                display: flex;
                align-items: center;
                gap: 8px;
                padding: 4px 0;
            }

            .ai-cascade-option-root-input {
                padding-top: 4px;
                padding-bottom: 12px;
            }

            .ai-cascade-option-error {
                color: #f5222d;
                font-size: 12px;
                margin-bottom: 8px;
            }

            .ai-cascade-option-footer {
                display: flex;
                justify-content: flex-end;
                gap: 8px;
                padding-top: 12px;
                border-top: 1px solid #f0f0f0;
            }
        `
    ]
})
export class AITableCascadeOptionModal implements OnInit {
    readonly aiTable = input.required<AITable>();

    readonly aiEditField = input.required<AITableField>();

    private readonly thyDialogRef = inject(ThyDialogRef, { optional: true });

    readonly maxDepth = CASCADE_SELECT_MAX_DEPTH;

    readonly paletteColors = CASCADE_OPTION_COLOR_PALETTE;

    protected readonly nodes = signal<CascadeOptionNode[]>([]);

    readonly displayNodes = computed(() => collectCascadeOptionDisplayNodes(this.nodes()));

    readonly customColorEnabled = computed(() => {
        return isCascadeCustomColorEnabled(this.aiEditField().settings as CascadeSelectSettings | undefined);
    });

    readonly rootInput = signal('');

    readonly childInput = signal('');

    protected readonly addingChildParentId = signal<string | null>(null);

    readonly expandedColorOptionId = signal<string | null>(null);

    readonly error = signal<string | null>(null);

    ngOnInit(): void {
        const settings = this.aiEditField().settings as CascadeSelectSettings | undefined;
        this.nodes.set(buildCascadeOptionTree(settings?.options || []));
    }

    i18nTexts = computed(() => {
        const aiTable = this.aiTable();
        return {
            rootPlaceholder: getI18nTextByKey(aiTable, AITableGridI18nKey.cascadeOptionRootPlaceholder),
            childPlaceholder: getI18nTextByKey(aiTable, AITableGridI18nKey.cascadeOptionChildPlaceholder),
            addChild: getI18nTextByKey(aiTable, AITableGridI18nKey.cascadeOptionAddChild),
            delete: getI18nTextByKey(aiTable, AITableGridI18nKey.cascadeOptionDelete),
            cancel: getI18nTextByKey(aiTable, AITableGridI18nKey.cancel),
            confirm: getI18nTextByKey(aiTable, AITableGridI18nKey.confirm),
            customColor: getI18nTextByKey(aiTable, AITableGridI18nKey.customColor),
            defaultColor: getI18nTextByKey(aiTable, AITableGridI18nKey.cascadeOptionDefaultColor)
        };
    });

    updateNodeText(optionId: string, event: Event): void {
        const value = (event.target as HTMLInputElement).value;
        this.nodes.update((nodes) => updateCascadeOptionText(nodes, optionId, value));
        this.error.set(null);
    }

    getNodeColor(option: CascadeOptionNode): string | undefined {
        return getCascadeOptionColor(option);
    }

    isColorPaletteOpen(optionId: string): boolean {
        return this.expandedColorOptionId() === optionId;
    }

    toggleColorPalette(optionId: string, event?: Event): void {
        event?.preventDefault();
        event?.stopPropagation();
        this.expandedColorOptionId.update((currentId) => (currentId === optionId ? null : optionId));
    }

    isNodeColorSelected(option: CascadeOptionNode, color: string): boolean {
        return getCascadeOptionColor(option)?.toLowerCase() === color.toLowerCase();
    }

    selectNodeColor(optionId: string, color: string, event?: Event): void {
        event?.preventDefault();
        event?.stopPropagation();
        this.nodes.update((nodes) => updateCascadeOptionColor(nodes, optionId, color));
        this.expandedColorOptionId.set(null);
        this.error.set(null);
    }

    clearNodeColor(optionId: string, event?: Event): void {
        event?.preventDefault();
        event?.stopPropagation();
        this.nodes.update((nodes) => updateCascadeOptionColor(nodes, optionId, null));
        this.expandedColorOptionId.set(null);
        this.error.set(null);
    }

    onRootInput(event: Event): void {
        this.rootInput.set((event.target as HTMLInputElement).value);
    }

    onChildInput(event: Event): void {
        this.childInput.set((event.target as HTMLInputElement).value);
    }

    addRootOption(event?: Event): void {
        event?.preventDefault();
        const text = this.rootInput().trim();
        if (!text) {
            return;
        }
        this.nodes.update((nodes) => addCascadeRootOption(nodes, text).nodes);
        this.rootInput.set('');
        this.error.set(null);
    }

    startAddChild(optionId: string, event?: Event): void {
        event?.preventDefault();
        event?.stopPropagation();
        if (!canAddCascadeChild(this.nodes(), optionId)) {
            return;
        }
        this.addingChildParentId.set(optionId);
        this.childInput.set('');
        this.error.set(null);
    }

    isAddingChild(optionId: string): boolean {
        return this.addingChildParentId() === optionId;
    }

    addChildOption(parentId: string, event?: Event): void {
        event?.preventDefault();
        const text = this.childInput().trim();
        if (!text || !canAddCascadeChild(this.nodes(), parentId)) {
            return;
        }
        const result = addCascadeChildOption(this.nodes(), parentId, text);
        if (!result) {
            return;
        }
        this.nodes.set(result.nodes);
        this.childInput.set('');
        this.error.set(null);
    }

    cancelAddChild(): void {
        this.addingChildParentId.set(null);
        this.childInput.set('');
    }

    removeOption(optionId: string, event?: Event): void {
        event?.preventDefault();
        event?.stopPropagation();
        this.nodes.update((nodes) => removeCascadeOption(nodes, optionId));
        const addingChildParentId = this.addingChildParentId();
        if (addingChildParentId && getCascadeOptionDepth(this.nodes(), addingChildParentId) === 0) {
            this.cancelAddChild();
        }
        const expandedColorOptionId = this.expandedColorOptionId();
        if (expandedColorOptionId && getCascadeOptionDepth(this.nodes(), expandedColorOptionId) === 0) {
            this.expandedColorOptionId.set(null);
        }
        this.error.set(null);
    }

    confirm(): void {
        const aiTable = this.aiTable();
        if (collectCascadeOptionDisplayNodes(this.nodes()).some(({ node }) => !node.text?.trim())) {
            this.error.set(getI18nTextByKey(aiTable, AITableGridI18nKey.cascadeOptionTextRequired));
            return;
        }
        const options = flattenCascadeOptionTree(this.nodes()).map((option) => ({
            ...option,
            text: (option.text || '').trim()
        }));
        const maxCount = aiTable.context?.maxSelectOptions();
        if (maxCount !== null && maxCount !== undefined && options.length > maxCount) {
            const message = getI18nTextByKey(aiTable, AITableGridI18nKey.cascadeOptionOverLimit).replace(
                /\{\{?\s*max\s*\}?\}/g,
                String(maxCount)
            );
            this.error.set(message);
            return;
        }
        const currentSettings = (this.aiEditField().settings || {}) as CascadeSelectSettings;
        const settings: CascadeSelectSettings = {
            ...currentSettings,
            is_multiple: !!currentSettings.is_multiple,
            options
        };
        this.error.set(null);
        this.thyDialogRef?.close(settings);
    }

    cancel(): void {
        this.thyDialogRef?.close();
    }
}
