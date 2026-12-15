import { AfterViewInit, ChangeDetectionStrategy, Component, computed } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ThyFormModule } from 'ngx-tethys/form';
import { ThySelect, ThySelectModule } from 'ngx-tethys/select';
import { ThyOption } from 'ngx-tethys/shared';
import { ThyTooltipModule } from 'ngx-tethys/tooltip';
import { AITableSelectOptionStyle, CascadeSelectSettings } from '@ai-table/utils';
import { AITableQueries } from '../../../core';
import { AITableSelectField } from '../../../types';
import {
    buildCascadeOptionTree,
    collectCascadeOptionDisplayNodes,
    getCascadeOptionDisplayText,
    isCascadeOptionSelectable
} from '../../../utils/field/cascade-option';
import { SelectOptionComponent } from '../../cell-views/select/option.component';
import { AbstractEditCellEditor } from '../abstract-cell-editor.component';

@Component({
    selector: 'cascade-select-cell-editor',
    templateUrl: './cascade-select-editor.component.html',
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        class: 'd-block h-100 select-cell-editor cascade-select-cell-editor'
    },
    imports: [ThySelect, ThyOption, ThyTooltipModule, SelectOptionComponent, ThyFormModule, FormsModule, ThySelectModule]
})
export class CascadeSelectCellEditorComponent
    extends AbstractEditCellEditor<string[] | string, AITableSelectField>
    implements AfterViewInit
{
    settings = computed(() => {
        return (this.field().settings || {}) as CascadeSelectSettings;
    });

    displayNodes = computed(() => {
        return collectCascadeOptionDisplayNodes(buildCascadeOptionTree(this.settings().options || []));
    });

    preset = computed(() => {
        return this.field().settings.is_multiple && this.field().settings.option_style === AITableSelectOptionStyle.tag ? 'tag' : '';
    });

    get isMultiple() {
        return !!this.field().settings.is_multiple;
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
    }

    ngAfterViewInit(): void {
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
}
