import { NgClass, NgTemplateOutlet } from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    DestroyRef,
    OnInit,
    TemplateRef,
    booleanAttribute,
    computed,
    inject,
    input,
    model,
    output,
    signal
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ThyButton } from 'ngx-tethys/button';
import { ThyDialog, ThyDialogSizes } from 'ngx-tethys/dialog';
import { ThyNotifyService } from 'ngx-tethys/notify';
import {
    ThyDropdownDirective,
    ThyDropdownMenuComponent,
    ThyDropdownMenuGroup,
    ThyDropdownMenuItemDirective,
    ThyDropdownMenuItemExtendIconDirective,
    ThyDropdownMenuItemIconDirective,
    ThyDropdownMenuItemNameDirective
} from 'ngx-tethys/dropdown';
import { ThyFormModule, ThyUniqueCheckValidator } from 'ngx-tethys/form';
import { ThyIcon } from 'ngx-tethys/icon';
import { ThyInputCount, ThyInputDirective, ThyInputGroup } from 'ngx-tethys/input';
import { ThySwitch } from 'ngx-tethys/switch';
import { ThyPopoverRef } from 'ngx-tethys/popover';
import { ThyAutofocusDirective } from 'ngx-tethys/shared';
import { of } from 'rxjs';
import {
    AITableField,
    AITableFieldOption,
    AITableFieldSettings,
    AITableFieldType,
    AITableSelectOptionStyle,
    CascadeSelectFieldBase,
    CascadeSelectSettings,
    FieldModelBaseMap,
    IsMultiple,
    MemberSettings,
    SetFieldOptions,
    AITableReferences,
    isUndefinedOrNull
} from '@ai-table/utils';
import { AITableFieldIsSameOptionPipe } from '../../pipes';
import * as _ from 'lodash';
import { AITableGridI18nKey, getI18nTextByKey } from '../../utils/i18n';
import { AITable, createDefaultFieldName, getFieldOptionByField, getFieldOptions } from '../../core';
import { getOptionsByFieldAndRecords, isCascadeCustomColorEnabled } from '../../utils';
import { AITableCascadeOptionModal } from '../cascade-option-modal/cascade-option-modal.component';
import { AITableFieldSettingBase } from './field-setting-base.component';

@Component({
    selector: 'ai-table-field-setting',
    templateUrl: './field-setting.component.html',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        NgClass,
        FormsModule,
        ThyIcon,
        ThyInputGroup,
        ThyInputCount,
        ThyInputDirective,
        ThyUniqueCheckValidator,
        ThyDropdownMenuComponent,
        ThyDropdownMenuGroup,
        ThyDropdownDirective,
        ThyDropdownMenuItemDirective,
        ThyDropdownMenuItemIconDirective,
        ThyDropdownMenuItemNameDirective,
        ThyDropdownMenuItemExtendIconDirective,
        ThyButton,
        ThySwitch,
        ThyFormModule,
        NgTemplateOutlet,
        ThyAutofocusDirective,
        AITableFieldIsSameOptionPipe
    ],
    host: {
        class: 'field-setting d-block pl-5 pr-5 pb-5 pt-4'
    },
    styles: [
        `
            :host {
                width: 350px;
            }
        `
    ]
})
export class AITableFieldSetting extends AITableFieldSettingBase implements OnInit {
    readonly aiExternalTemplate = input<TemplateRef<any> | null>(null);

    readonly selectedFieldOption = computed(() => {
        return getFieldOptionByField(this.aiTable(), this.aiEditField())!;
    });

    fieldMaxLength = 32;

    readonly validatorConfig = computed(() => {
        return {
            validationMessages: {
                fieldName: {
                    required: getI18nTextByKey(this.aiTable(), AITableGridI18nKey.fieldNameRequired),
                    thyUniqueCheck: getI18nTextByKey(this.aiTable(), AITableGridI18nKey.fieldNameDuplicate)
                }
            }
        };
    });

    readonly fieldOptions = computed<{
        base: AITableFieldOption[];
        advanced: AITableFieldOption[];
    }>(() => {
        const fieldOptions = getFieldOptions(this.aiTable());
        return _.groupBy(fieldOptions, 'group') as {
            base: AITableFieldOption[];
            advanced: AITableFieldOption[];
        };
    });

    aITableFieldType = AITableFieldType;

    isMultipleMember = false;

    allowSelectParent = false;

    showParent = false;

    customColor = false;

    private cascadeOptionStyle: AITableSelectOptionStyle = AITableSelectOptionStyle.tag;

    isCascadeSelect = computed(() => this.aiEditField().type === AITableFieldType.cascadeSelect);

    private thyDialog = inject(ThyDialog);

    private notifyService = inject(ThyNotifyService);

    private destroyRef = inject(DestroyRef);

    private isManualInputName = signal(false);

    override ngOnInit(): void {
        super.ngOnInit();
        this.isMultipleMember =
            this.aiEditField().type === AITableFieldType.member && !!(this.aiEditField().settings as MemberSettings)?.is_multiple;
        if (this.isCascadeSelect()) {
            this.syncCascadeSelectSwitches(this.aiEditField().settings as CascadeSelectSettings | undefined);
        }
    }

    private syncCascadeSelectSwitches(settings?: CascadeSelectSettings) {
        this.allowSelectParent = !!settings?.allow_select_parent;
        this.showParent = !!settings?.show_parent;
        this.customColor = isCascadeCustomColorEnabled(settings);
        const optionStyle = settings?.option_style;
        this.cascadeOptionStyle = optionStyle && optionStyle !== AITableSelectOptionStyle.text ? optionStyle : AITableSelectOptionStyle.tag;
    }

    checkUniqueName = (fieldName: string) => {
        fieldName = fieldName?.trim();
        return of(
            !!this.aiTable()
                .fields()
                ?.find((field) => field.name === fieldName && this.aiEditField()?._id !== field._id)
        );
    };

    selectFieldType(field: AITableFieldOption) {
        this.aiEditField.update((item) => {
            const name = this.isManualInputName() || this.isUpdate() ? item.name : createDefaultFieldName(this.aiTable(), field);
            let settings: AITableFieldSettings = field.settings || {};

            if (this.isUpdate()) {
                const originField = this.originField!;
                if (
                    field.type === AITableFieldType.cascadeSelect &&
                    originField.type === AITableFieldType.cascadeSelect
                ) {
                    const originSettings = (originField.settings || {}) as CascadeSelectSettings;
                    const isMultiple = !!(field.settings as IsMultiple | undefined)?.is_multiple;
                    settings = {
                        ...originSettings,
                        is_multiple: isMultiple,
                        options: originSettings.options || []
                    };
                } else if (field.type === AITableFieldType.select || field.type === AITableFieldType.cascadeSelect) {
                    const { options, optionStyle } = getOptionsByFieldAndRecords(
                        this.aiTable(),
                        originField,
                        this.aiReferences()!
                    );

                    let selectOptions = options;
                    if (field.type === AITableFieldType.select) {
                        const maxCount = this.aiTable().context?.maxSelectOptions();
                        if (!isUndefinedOrNull(maxCount) && selectOptions.length > maxCount!) {
                            selectOptions = selectOptions.slice(0, maxCount!);
                        }
                    }

                    settings = {
                        ...settings,
                        options: selectOptions,
                        option_style: optionStyle
                    };
                }
            }

            return _.omit({ ...item, ...field, name, settings }, 'path');
        });
        if (field.type === AITableFieldType.cascadeSelect) {
            this.syncCascadeSelectSwitches(this.aiEditField().settings as CascadeSelectSettings | undefined);
        }
        setTimeout(() => {
            this.thyPopoverRef.updatePosition();
        }, 0);
    }

    multipleMemberChange() {
        this.aiEditField.set({
            ...this.aiEditField(),
            settings: {
                ...(this.aiEditField().settings || {}),
                is_multiple: this.isMultipleMember
            }
        });
    }

    private updateCascadeSelectSettings(settings: Partial<CascadeSelectSettings>) {
        this.aiEditField.set({
            ...this.aiEditField(),
            settings: {
                ...((this.aiEditField().settings || {}) as CascadeSelectSettings),
                ...settings
            }
        });
    }

    allowSelectParentChange() {
        this.updateCascadeSelectSettings({ allow_select_parent: this.allowSelectParent });
    }

    showParentChange() {
        this.updateCascadeSelectSettings({ show_parent: this.showParent });
    }

    customColorChange(enabled?: boolean) {
        const customColor = enabled === undefined ? this.customColor : enabled;
        this.customColor = customColor;
        if (customColor) {
            this.updateCascadeSelectSettings({ option_style: this.cascadeOptionStyle });
            return;
        }
        const currentStyle = (this.aiEditField().settings as CascadeSelectSettings | undefined)?.option_style;
        if (currentStyle && currentStyle !== AITableSelectOptionStyle.text) {
            this.cascadeOptionStyle = currentStyle;
        }
        this.updateCascadeSelectSettings({ option_style: AITableSelectOptionStyle.text });
    }

    protected override validateBeforeSave(): boolean {
        if (!this.isCascadeSelect()) {
            return true;
        }
        const field = this.aiEditField();
        const model = FieldModelBaseMap[AITableFieldType.cascadeSelect];
        if (!(model instanceof CascadeSelectFieldBase)) {
            return true;
        }
        const aiTable = this.aiTable();
        const validation = model.validateOptions(field.settings as CascadeSelectSettings, aiTable.context?.maxSelectOptions());
        if (validation.valid) {
            return true;
        }
        const message = getI18nTextByKey(aiTable, AITableGridI18nKey.cascadeOptionOverLimit).replace(
            /\{\{?\s*max\s*\}?\}/g,
            String(validation.maxCount ?? '')
        );
        this.notifyService.error(message);
        return false;
    }

    fieldTypeClick(e: Event) {
        e.preventDefault();
        e.stopPropagation();
    }

    nameChange(event: Event) {
        this.isManualInputName.set(true);
    }

    submitField() {
        if (this.isCascadeSelect()) {
            this.openCascadeOptionModal();
        } else {
            this.editFieldProperty();
        }
    }

    openCascadeOptionModal() {
        const aiTable = this.aiTable();
        const dialogRef = this.thyDialog.open<
            AITableCascadeOptionModal,
            { aiTable: AITable; aiEditField: AITableField },
            CascadeSelectSettings
        >(AITableCascadeOptionModal, {
            header: {
                title: getI18nTextByKey(aiTable, AITableGridI18nKey.optionEditTitle)
            },
            size: ThyDialogSizes.sm,
            initialState: {
                aiTable,
                aiEditField: this.aiEditField()
            }
        });
        dialogRef
            .afterClosed()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((settings?: CascadeSelectSettings) => {
                if (!settings) {
                    return;
                }
                this.aiEditField.update((field) => ({
                    ...field,
                    settings: {
                        ...(field.settings || {}),
                        ...settings,
                        allow_select_parent: this.allowSelectParent,
                        show_parent: this.showParent
                    }
                }));
                this.editFieldProperty();
            });
    }

    i18nTexts = computed(() => {
        return {
            columnName: getI18nTextByKey(this.aiTable(), AITableGridI18nKey.fieldColumnName),
            columnNamePlaceholder: getI18nTextByKey(this.aiTable(), AITableGridI18nKey.fieldColumnNamePlaceholder),
            fieldType: getI18nTextByKey(this.aiTable(), AITableGridI18nKey.fieldType),
            allowMultipleMembers: getI18nTextByKey(this.aiTable(), AITableGridI18nKey.allowMultipleMembers),
            allowSelectParent: getI18nTextByKey(this.aiTable(), AITableGridI18nKey.allowSelectParent),
            showParent: getI18nTextByKey(this.aiTable(), AITableGridI18nKey.showParent),
            customColor: getI18nTextByKey(this.aiTable(), AITableGridI18nKey.customColor),
            cancel: getI18nTextByKey(this.aiTable(), AITableGridI18nKey.cancel),
            confirm: getI18nTextByKey(this.aiTable(), AITableGridI18nKey.confirm),
            nextStep: getI18nTextByKey(this.aiTable(), AITableGridI18nKey.nextStep),
            base: getI18nTextByKey(this.aiTable(), AITableGridI18nKey.fieldGroupBase),
            advanced: getI18nTextByKey(this.aiTable(), AITableGridI18nKey.fieldGroupAdvanced)
        };
    });
}
