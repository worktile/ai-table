import {
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    ElementRef,
    inject,
    input,
    model,
    NgZone,
    OnInit,
    output,
    Signal,
    signal
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ThyPopoverRef } from 'ngx-tethys/popover';
import { DBL_CLICK_EDIT_TYPE } from './constants';
import {
    AddFieldOptions,
    AddRecordOptions,
    AITableField,
    AITableFields,
    AITableFieldType,
    AITableRecords,
    AITableReferences,
    AITableRecordHeightType,
    AITableSelectOptionStyle,
    AITableValue,
    MoveFieldOptions,
    MoveRecordOptions,
    SetFieldStatTypeOptions,
    SetFieldWidthOptions,
    UpdateFieldValueOptions,
    CopyRecordOptions,
    IdPath
} from '@ai-table/utils';
import { AITableGridEventService } from './services/event.service';
import { AI_TABLE_GRID_FIELD_SERVICE_MAP, AITableGridFieldService } from './services/field.service';
import { AIFieldConfig, AITableFieldMenuItem, AITableContextMenuItem, AITableLinearRow, AITableRecordDetailConfig } from './types';
import { AITableFieldSetting } from './components';
import { KoEventObjectOutput } from './angular-konva';
import { AITableGridI18nKey } from './utils/i18n';
import { AIPlugin, AITable, createAITable, createDefaultField } from './core';
import { toggleSelectRecord, toggleSelectAllRecords } from './utils';

@Component({
    selector: 'ai-table-grid-base',
    template: '',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class AITableGridBase implements OnInit {
    aiRecords = model.required<AITableRecords>();

    aiFields = model.required<AITableFields>();

    aiContextMenuItems = input<(aiTable: AITable) => AITableContextMenuItem[]>();

    aiFieldConfig = input<AIFieldConfig>();

    aiReadonly = input<boolean>(false);

    aiPlugins = input<AIPlugin[]>();

    aiMaxFields = input<number | undefined>();

    aiMaxRecords = input<number | undefined>();

    aiMaxSelectOptions = input<number | undefined>();

    aiReferences = input.required<AITableReferences>();

    aiBuildRenderDataFn = input<(aiTable: AITable) => AITableValue>();

    aiBuildGroupLinearRowsFn = input<(aiTable: AITable) => AITableLinearRow[] | null>();

    aiSortKeysMap = input<Partial<Record<AITableFieldType, string>>>();

    aiGetI18nTextByKey = input<(key: AITableGridI18nKey | string) => string | undefined>();

    aiKeywords = input<string>();

    aiFrozenColumnCountFn = input<(containerWidth: number) => number>();

    aiRecordHeight = input<AITableRecordHeightType>(AITableRecordHeightType.low);

    aiRecordDetailConfig = input<AITableRecordDetailConfig>();

    AITableFieldType = AITableFieldType;

    AITableSelectOptionStyle = AITableSelectOptionStyle;

    aiTable!: AITable;

    isSelectedAll = computed(() => {
        return this.aiTable.selection().selectedRecords.size === this.aiRecords().length;
    });

    aiTableInitialized = output<AITable>();

    aiAddRecord = output<AddRecordOptions>();

    aiRemoveRecord = output<IdPath[]>();

    aiAddField = output<AddFieldOptions>();

    aiCopyRecords = output<CopyRecordOptions>();

    aiMoveField = output<MoveFieldOptions>();

    aiUpdateFieldValues = output<UpdateFieldValueOptions[]>();

    aiSetField = output<AITableField>();

    aiSetFieldWidth = output<SetFieldWidthOptions>();

    aiSetFieldStatType = output<SetFieldStatTypeOptions>();

    aiMoveRecords = output<MoveRecordOptions>();

    aiClick = output<KoEventObjectOutput<MouseEvent>>();

    aiDbClick = output<KoEventObjectOutput<MouseEvent>>();

    aiRowGroupCollapseClick = output<string>();

    fieldMenus: Signal<AITableFieldMenuItem[]> = computed(() => {
        const fieldMenusFn = this.aiFieldConfig()?.fieldMenus;
        if (fieldMenusFn && this.aiTable) {
            return fieldMenusFn(this.aiTable);
        }
        return [];
    });

    mouseoverRef!: ThyPopoverRef<any>;

    gridData = computed(() => {
        this.aiTable.recordsWillHidden();
        if (this.aiBuildRenderDataFn && this.aiBuildRenderDataFn() && this.aiTable) {
            return this.aiBuildRenderDataFn()!(this.aiTable);
        }
        return {
            records: this.aiRecords(),
            fields: this.aiFields()
        };
    });

    protected ngZone = inject(NgZone);
    protected elementRef = inject(ElementRef);
    protected destroyRef = inject(DestroyRef);
    protected aiTableGridFieldService = inject(AITableGridFieldService);
    protected aiTableGridEventService = inject(AITableGridEventService);

    ngOnInit(): void {
        this.initAITable();
        this.initService();
    }

    initAITable() {
        this.aiTable = createAITable(this.aiRecords, this.aiFields, this.gridData);
        if (this.aiGetI18nTextByKey()) {
            this.aiTable.getI18nTextByKey = this.aiGetI18nTextByKey() as (key: AITableGridI18nKey | string) => string;
        }
        if (this.aiSortKeysMap()) {
            this.aiTable.sortKeysMap = this.aiSortKeysMap();
        }
        this.aiPlugins()?.forEach((plugin) => {
            this.aiTable = plugin(this.aiTable);
        });
        this.aiTableInitialized.emit(this.aiTable);
    }

    initService() {
        this.aiTableGridEventService.initialize(this.aiTable, this.aiFieldConfig()?.fieldRenderers);
        this.aiTableGridEventService.registerEvents(this.elementRef.nativeElement);
        this.aiTableGridFieldService.initAIFieldConfig(this.aiFieldConfig());
        AI_TABLE_GRID_FIELD_SERVICE_MAP.set(this.aiTable, this.aiTableGridFieldService);
    }

    addRecord(options?: AddRecordOptions) {
        const records = this.aiTable.records();
        const recordCount = records.length;
        if (this.aiMaxRecords() && recordCount >= this.aiMaxRecords()!) {
            return;
        }
        this.aiAddRecord.emit(options || {});
    }

    copyRecords(options: CopyRecordOptions) {
        const records = this.aiTable.records();
        const recordCount = records.length;
        if (this.aiMaxRecords() && recordCount >= this.aiMaxRecords()!) {
            return;
        }
        this.aiCopyRecords.emit(options);
    }

    toggleSelectRecord(recordId: string) {
        toggleSelectRecord(this.aiTable, recordId);
    }

    toggleSelectAll(checked: boolean) {
        toggleSelectAllRecords(this.aiTable, checked);
    }

    addField(gridColumnBlank?: HTMLElement, position?: { x: number; y: number }) {
        if (this.aiMaxFields() && this.aiTable.fields().length >= this.aiMaxFields()!) {
            return;
        }
        const field = createDefaultField(this.aiTable, AITableFieldType.text);
        const popoverRef = this.aiTableGridFieldService.editFieldProperty(this.aiTable, {
            field,
            isUpdate: false,
            origin: gridColumnBlank!,
            position,
            references: this.aiReferences()
        });
        if (popoverRef) {
            (popoverRef.componentInstance as AITableFieldSetting).addField.subscribe((defaultValue) => {
                const fields = this.gridData().fields;
                const fieldCount = fields.length;
                this.aiAddField.emit({
                    originId: fieldCount > 0 ? fields[fields.length - 1]._id : '',
                    defaultValue
                });
            });
        }
    }

    canEditFieldDescription(field: AITableField): boolean {
        if (this.aiReadonly()) {
            return false;
        }
        const editDescriptionMenu = this.fieldMenus().find((menu) => menu.type === 'editFieldDescription');
        if (!editDescriptionMenu?.exec) {
            return false;
        }
        const fieldSignal = signal(field);
        if (editDescriptionMenu.hidden?.(this.aiTable, fieldSignal)) {
            return false;
        }
        if (editDescriptionMenu.disabled?.(this.aiTable, fieldSignal)) {
            return false;
        }
        return true;
    }

    openEditFieldDescription(
        field: AITableField,
        origin: HTMLElement | ElementRef<any>,
        position: { x: number; y: number }
    ) {
        if (!this.canEditFieldDescription(field)) {
            return;
        }
        const editDescriptionMenu = this.fieldMenus().find((menu) => menu.type === 'editFieldDescription');
        return editDescriptionMenu?.exec?.(this.aiTable, signal(field), origin, position);
    }

    public subscribeEvents() {
        this.ngZone.runOutsideAngular(() => {
            this.aiTableGridEventService.dblClickEvent$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
                this.dblClick(event);
            });
        });
    }

    private dblClick(event: MouseEvent) {
        const cellDom = (event.target as HTMLElement).closest('.grid-cell') as HTMLElement;
        const type = cellDom && (cellDom.getAttribute('type')! as AITableFieldType);
        if (type && DBL_CLICK_EDIT_TYPE.includes(type)) {
            this.aiTableGridEventService.openEdit(cellDom);
        }
    }
}
