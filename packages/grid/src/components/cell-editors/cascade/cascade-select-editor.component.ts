import { AfterViewInit, ChangeDetectionStrategy, ChangeDetectorRef, Component, computed, inject, viewChild } from '@angular/core';
import { ThyCascader, ThyCascaderModule, ThyCascaderOption } from 'ngx-tethys/cascader';
import { AITableSelectOptionStyle, CascadeSelectSettings } from '@ai-table/utils';
import { AITableQueries } from '../../../core';
import { AITableSelectField } from '../../../types';
import {
    buildCascadeOptionTree,
    CascadeOptionNode,
    collectCascadeOptionDisplayNodes,
    getCascadeOptionDisplayText,
    getCascadeOptionPathIds,
    isCascadeOptionSelectable
} from '../../../utils/field/cascade-option';
import { SelectOptionComponent } from '../../cell-views/select/option.component';
import { AbstractEditCellEditor } from '../abstract-cell-editor.component';

interface CascadeCascaderOption extends ThyCascaderOption {
    _id: string;
    text: string;
    children?: CascadeCascaderOption[];
}

function toCascaderOption(node: CascadeOptionNode): CascadeCascaderOption {
    const children = node.children?.map(toCascaderOption) || [];
    return {
        ...node,
        value: node._id,
        label: node.text,
        isLeaf: children.length === 0,
        children
    };
}

@Component({
    selector: 'cascade-select-cell-editor',
    templateUrl: './cascade-select-editor.component.html',
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        class: 'd-block h-100 select-cell-editor cascade-select-cell-editor'
    },
    imports: [ThyCascaderModule, SelectOptionComponent]
})
export class CascadeSelectCellEditorComponent
    extends AbstractEditCellEditor<string[] | string, AITableSelectField>
    implements AfterViewInit
{
    settings = computed(() => {
        return (this.field().settings || {}) as CascadeSelectSettings;
    });

    private optionTree = computed(() => {
        return buildCascadeOptionTree(this.settings().options || []);
    });

    displayNodes = computed(() => {
        return collectCascadeOptionDisplayNodes(this.optionTree());
    });

    cascaderOptions = computed(() => {
        return this.optionTree().map(toCascaderOption);
    });

    preset = computed(() => {
        return this.settings().is_multiple && this.settings().option_style === AITableSelectOptionStyle.tag ? 'tag' : '';
    });

    cascaderValue: string[] | string[][] = [];

    cascader = viewChild(ThyCascader);

    private cdr = inject(ChangeDetectorRef);

    get isMultiple() {
        return !!this.settings().is_multiple;
    }

    get isOnlySelectLeaf() {
        return this.settings().allow_select_parent !== true;
    }

    override ngOnInit(): void {
        super.ngOnInit();
        this.applyContainerClass('has-select-cell');
        this.modelValue = computed(() => {
            const value = AITableQueries.getFieldValue(this.aiTable, [this.record()._id, this.field()._id]);
            if (!this.isMultiple) {
                return value?.length > 0 ? value[0] : null;
            }
            return value || [];
        })();
        this.cascaderValue = this.getCascaderValue(this.modelValue);
    }

    ngAfterViewInit(): void {
        this.cascader()?.writeValue(this.cascaderValue);
        this.cdr.detectChanges();
        setTimeout(() => {
            this.updateStyle();
        });
    }

    isNodeSelectable(node: { children?: unknown[] }): boolean {
        return isCascadeOptionSelectable(node as any, this.settings().allow_select_parent === true);
    }

    getOptionDisplayText(optionId: string | null | undefined): string {
        if (!optionId) {
            return '';
        }
        return getCascadeOptionDisplayText(this.field(), optionId);
    }

    getLastSelectedOption(selectedOptions?: CascadeCascaderOption[] | null): CascadeCascaderOption | null {
        return selectedOptions?.length ? selectedOptions[selectedOptions.length - 1] : null;
    }

    getSelectedDisplayText(labels?: string[] | null, selectedOption?: CascadeCascaderOption | null): string {
        if (!labels?.length) {
            return selectedOption ? this.getOptionDisplayText(selectedOption._id) : '';
        }
        if (this.settings().show_parent === true) {
            return labels.join(' / ');
        }
        return labels[labels.length - 1] || (selectedOption ? this.getOptionDisplayText(selectedOption._id) : '');
    }

    onCascaderChange(value: string[] | string[][] | null | undefined): void {
        if (this.isMultiple) {
            const paths = Array.isArray(value) ? (value as string[][]) : [];
            this.modelValue = paths.map((path) => path?.[path.length - 1]).filter((id): id is string => !!id);
        } else {
            const path = Array.isArray(value) ? (value as string[]) : [];
            this.modelValue = (path[path.length - 1] || null) as any;
        }
        this.cascaderValue = value || (this.isMultiple ? [] : []);
        this.onModelChange();
    }

    onOpenChange(value: boolean): void {
        if (!value) {
            this.closePopover();
        }
    }

    onModelChange(): void {
        this.updateValueFn();
        setTimeout(() => {
            this.updateStyle();
        });
    }

    updateValueFn(): void {
        const value = (this.isMultiple ? this.modelValue : (this.modelValue && [this.modelValue]) || []) as string[];
        const originValue = AITableQueries.getFieldValue(this.aiTable, [this.record()._id, this.field()._id]) || [];
        if (value.length !== originValue.length || !value.every((v, i) => v === originValue[i])) {
            this.updateFieldValues.emit([
                {
                    value,
                    path: [this.record()._id, this.field()._id]
                }
            ]);
        }
    }

    updateStyle(): void {
        this.adjustElementHeight('.form-control', false, () => {
            this.thyPopoverRef?.updatePosition();
        });
    }

    private getCascaderValue(value: string[] | string | null | undefined): string[] | string[][] {
        if (this.isMultiple) {
            const values = Array.isArray(value) ? value : [];
            return values
                .map((id) => getCascadeOptionPathIds(this.optionTree(), id))
                .filter((path) => path.length > 0);
        }
        return typeof value === 'string' && value ? getCascadeOptionPathIds(this.optionTree(), value) : [];
    }
}
