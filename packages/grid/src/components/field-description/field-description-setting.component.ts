import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AITableField } from '@ai-table/utils';
import { ThyButton } from 'ngx-tethys/button';
import { ThyFormModule } from 'ngx-tethys/form';
import { ThyInputDirective } from 'ngx-tethys/input';
import { ThyPopoverRef } from 'ngx-tethys/popover';
import { ThyAutofocusDirective } from 'ngx-tethys/shared';
import { AITable } from '../../core';
import { AITableGridI18nKey, getI18nTextByKey } from '../../utils/i18n';

@Component({
    selector: 'ai-table-field-description-setting',
    templateUrl: './field-description-setting.component.html',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [FormsModule, ThyButton, ThyFormModule, ThyInputDirective, ThyAutofocusDirective],
    host: {
        class: 'field-description-setting d-block pl-5 pr-5 pb-5 pt-4'
    },
    styles: [
        `
            :host {
                width: 320px;
            }
        `
    ]
})
export class AITableFieldDescriptionSetting {
    readonly aiTable = input.required<AITable>();

    readonly aiEditField = input.required<AITableField>();

    readonly setFieldDescription = output<string | null>();

    readonly description = linkedSignal(() => this.aiEditField().description || '');

    private thyPopoverRef = inject(ThyPopoverRef<unknown>);

    readonly i18nTexts = computed(() => {
        return {
            fieldDescription: getI18nTextByKey(this.aiTable(), AITableGridI18nKey.fieldDescription),
            fieldDescriptionPlaceholder: getI18nTextByKey(this.aiTable(), AITableGridI18nKey.fieldDescriptionPlaceholder),
            cancel: getI18nTextByKey(this.aiTable(), AITableGridI18nKey.cancel),
            confirm: getI18nTextByKey(this.aiTable(), AITableGridI18nKey.confirm)
        };
    });

    confirm() {
        const value = this.description().trim();
        const original = (this.aiEditField().description || '').trim();
        if (value === original) {
            this.thyPopoverRef.close();
            return;
        }
        this.setFieldDescription.emit(value || null);
        this.thyPopoverRef.close();
    }

    cancel() {
        this.thyPopoverRef.close();
    }
}
