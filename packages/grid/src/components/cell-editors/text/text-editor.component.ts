import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, input, OnDestroy, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ThyInputDirective } from 'ngx-tethys/input';
import { ThyAutofocusDirective, ThyEnterDirective } from 'ngx-tethys/shared';
import { AbstractEditCellEditor } from '../abstract-cell-editor.component';

@Component({
    selector: 'text-cell-editor',
    template: `
        <textarea
            #textarea
            placeholder=""
            rows="1"
            thyInput
            [thyAutofocus]="autoFocus()"
            [(ngModel)]="modelValue"
            (ngModelChange)="valueChange()"
            (thyEnter)="onEnter($event)"
            (blur)="updateValue()"
            thySize="lg"
        ></textarea>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [FormsModule, ThyAutofocusDirective, ThyInputDirective, ThyEnterDirective],
    host: {
        class: 'text-cell-editor'
    }
})
export class TextCellEditorComponent extends AbstractEditCellEditor<string> implements AfterViewInit, OnDestroy {
    isSelectAll = input(false);

    private readonly textareaRef = viewChild<ElementRef<HTMLTextAreaElement>>('textarea');

    private committedValue = '';

    private resizeObserver: ResizeObserver | null = null;

    private lastObservedWidth = 0;

    private isDestroyed = false;

    constructor() {
        super();
    }

    override ngOnInit(): void {
        super.ngOnInit();
        this.committedValue = this.normalizeValue(this.modelValue);
        this.applyContainerClass('has-text-cell');
    }

    ngAfterViewInit() {
        // 解决闪烁线问题
        queueMicrotask(() => {
            if (this.isDestroyed) {
                return;
            }
            this.updateStyle();
            this.handleSelectAll();
            this.setupResizeObserver();
        });
    }

    ngOnDestroy(): void {
        this.isDestroyed = true;
        this.teardownResizeObserver();
        this.flushPendingValue();
    }

    updateStyle() {
        if (this.inRecordDetail()) {
            this.fitContentHeight();
            return;
        }
        this.adjustElementHeight('textarea', true);
    }

    private setupResizeObserver() {
        if (!this.inRecordDetail()) {
            return;
        }
        const textarea = this.textareaRef()?.nativeElement;
        if (!textarea) {
            return;
        }
        this.teardownResizeObserver();
        this.lastObservedWidth = textarea.offsetWidth;
        this.resizeObserver = new ResizeObserver(() => {
            const width = textarea.offsetWidth;
            if (width === this.lastObservedWidth) {
                return;
            }
            this.lastObservedWidth = width;
            this.fitContentHeight();
        });
        this.resizeObserver.observe(textarea);
    }

    private teardownResizeObserver() {
        this.resizeObserver?.disconnect();
        this.resizeObserver = null;
    }

    private fitContentHeight() {
        const textarea = this.textareaRef()?.nativeElement;
        if (!textarea) {
            return;
        }
        const scrollParent = textarea.closest('.record-detail-body') as HTMLElement | null;
        const scrollTop = scrollParent?.scrollTop ?? 0;
        const prevHeight = textarea.offsetHeight;
        const minHeight = 41;

        let offsetTopInScrollParent = 0;
        if (scrollParent) {
            const parentRect = scrollParent.getBoundingClientRect();
            const textareaRect = textarea.getBoundingClientRect();
            offsetTopInScrollParent = textareaRect.top - parentRect.top + scrollTop;
        }

        this.render2.setStyle(textarea, 'max-height', 'none');
        this.render2.setStyle(textarea, 'overflow-y', 'hidden');
        this.render2.setStyle(textarea, 'height', '0px');
        const borderHeight = textarea.offsetHeight - textarea.clientHeight;
        const nextHeight = Math.max(minHeight, textarea.scrollHeight + borderHeight);
        this.render2.setStyle(textarea, 'height', `${nextHeight}px`);

        if (scrollParent) {
            const heightDelta = nextHeight - prevHeight;
            if (heightDelta !== 0 && offsetTopInScrollParent < scrollTop) {
                scrollParent.scrollTop = scrollTop + heightDelta;
                return;
            }
            scrollParent.scrollTop = scrollTop;
            if (heightDelta > 0 && document.activeElement === textarea) {
                const overflowBottom = textarea.getBoundingClientRect().bottom - scrollParent.getBoundingClientRect().bottom;
                if (overflowBottom > 0) {
                    scrollParent.scrollTop = scrollTop + Math.min(heightDelta, overflowBottom);
                }
            }
        }
    }

    handleSelectAll() {
        if (this.isSelectAll()) {
            const textarea = this.elementRef.nativeElement.querySelector('textarea')!;
            textarea.select();
        }
    }

    valueChange() {
        this.updateStyle();
    }

    onEnter(event: KeyboardEvent) {
        if (this.inRecordDetail() || event.shiftKey) {
            return;
        }
        event.preventDefault();
        this.updateValue();
    }

    updateValue() {
        super.update();
        this.committedValue = this.normalizeValue(this.modelValue);
        this.closePopover();
    }

    private flushPendingValue(): void {
        if (this.normalizeValue(this.modelValue) === this.committedValue) {
            return;
        }
        this.updateValue();
    }

    private normalizeValue(value: string | null | undefined): string {
        return value ?? '';
    }
}
