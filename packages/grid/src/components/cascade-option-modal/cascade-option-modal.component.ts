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
    getLastCascadeDescendantId,
    isCascadeCustomColorEnabled,
    removeCascadeOption,
    updateCascadeOptionColor,
    updateCascadeOptionText
} from '../../utils/field';

@Component({
    selector: 'ai-table-cascade-option-modal',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [ThyButton, ThyIcon, ThyInputDirective, ThyAutofocusDirective],
    templateUrl: './cascade-option-modal.component.html',
    styleUrls: ['./cascade-option-modal.component.scss']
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

    readonly addingChildAnchorId = computed(() => {
        const parentId = this.addingChildParentId();
        return parentId ? getLastCascadeDescendantId(this.nodes(), parentId) : null;
    });

    readonly addingChildPaddingLeft = computed(() => {
        const parentId = this.addingChildParentId();
        if (!parentId) {
            return 0;
        }
        const depth = getCascadeOptionDepth(this.nodes(), parentId);
        return depth > 0 ? depth * 20 : 0;
    });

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

    private isComposingEnter(event?: Event): boolean {
        const keyboardEvent = event as KeyboardEvent | undefined;
        return !!keyboardEvent?.isComposing;
    }

    private validateOptionText(text: string): boolean {
        if (text.includes('/')) {
            this.error.set(getI18nTextByKey(this.aiTable(), AITableGridI18nKey.cascadeOptionInvalidText));
            return false;
        }
        return true;
    }

    addRootOption(event?: Event): void {
        if (this.isComposingEnter(event)) {
            return;
        }
        event?.preventDefault();
        const text = this.rootInput().trim();
        if (!text) {
            return;
        }
        if (!this.validateOptionText(text)) {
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

    isAddingChildAnchor(optionId: string): boolean {
        return this.addingChildAnchorId() === optionId;
    }

    addPendingChildOption(event?: Event): void {
        const parentId = this.addingChildParentId();
        if (parentId) {
            this.addChildOption(parentId, event);
        }
    }

    addChildOption(parentId: string, event?: Event): void {
        if (this.isComposingEnter(event)) {
            return;
        }
        event?.preventDefault();
        const text = this.childInput().trim();
        if (!text || !canAddCascadeChild(this.nodes(), parentId)) {
            return;
        }
        if (!this.validateOptionText(text)) {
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

    private commitPendingInputs(): void {
        const rootText = this.rootInput().trim();
        if (rootText) {
            this.nodes.update((nodes) => addCascadeRootOption(nodes, rootText).nodes);
        }
        this.rootInput.set('');

        const parentId = this.addingChildParentId();
        const childText = this.childInput().trim();
        if (parentId && childText) {
            const result = addCascadeChildOption(this.nodes(), parentId, childText);
            if (result) {
                this.nodes.set(result.nodes);
            }
        }
        this.addingChildParentId.set(null);
        this.childInput.set('');
    }

    confirm(): void {
        const aiTable = this.aiTable();
        this.commitPendingInputs();
        const displayNodes = collectCascadeOptionDisplayNodes(this.nodes());
        if (displayNodes.some(({ node }) => !node.text?.trim())) {
            this.error.set(getI18nTextByKey(aiTable, AITableGridI18nKey.cascadeOptionTextRequired));
            return;
        }
        if (displayNodes.some(({ node }) => (node.text || '').includes('/'))) {
            this.error.set(getI18nTextByKey(aiTable, AITableGridI18nKey.cascadeOptionInvalidText));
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
