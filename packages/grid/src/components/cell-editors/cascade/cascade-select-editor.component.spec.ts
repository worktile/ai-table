import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AITableField, AITableFieldType, AITableSelectOptionStyle, CascadeSelectSettings } from '@ai-table/utils';
import { CascadeSelectCellEditorComponent } from './cascade-select-editor.component';

function createEditor(field: AITableField, value: string[] = []) {
    const fields = signal([field]);
    const records = signal([{ _id: 'record-1', values: { [field._id]: value } } as any]);
    const aiTable = {
        fields,
        records,
        fieldsMap: signal({ [field._id]: field }),
        recordsMap: signal({ 'record-1': records()[0] })
    } as any;
    TestBed.configureTestingModule({
        imports: [CascadeSelectCellEditorComponent]
    });
    const fixture = TestBed.createComponent(CascadeSelectCellEditorComponent);
    fixture.componentRef.setInput('aiTable', aiTable);
    fixture.componentRef.setInput('fieldId', field._id);
    fixture.componentRef.setInput('recordId', 'record-1');
    fixture.componentRef.setInput('references', {});
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance };
}

function cascadeField(settings: CascadeSelectSettings | null): AITableField {
    return {
        _id: 'cascade-field',
        name: '级联',
        type: AITableFieldType.cascadeSelect,
        settings
    } as unknown as AITableField;
}

describe('CascadeSelectCellEditorComponent', () => {
    afterEach(() => {
        TestBed.resetTestingModule();
    });

    it('settings 为空时使用默认单选配置且不报错', () => {
        const { fixture, component } = createEditor(cascadeField(null), ['c1']);

        expect(component.settings()).toEqual({} as CascadeSelectSettings);
        expect(component.isMultiple).toBeFalse();
        expect(component.preset()).toBe('');
        expect(component.modelValue).toBe('c1');
        expect(fixture.nativeElement).toBeTruthy();
    });

    it('按 allow_select_parent 与 show_parent 控制父节点可选性和展示文本', () => {
        const field = cascadeField({
            is_multiple: true,
            option_style: AITableSelectOptionStyle.tag,
            show_parent: true,
            allow_select_parent: false,
            options: [
                { _id: 'p1', text: '父' },
                { _id: 'c1', text: '子', parent_id: 'p1' }
            ]
        });
        const { component } = createEditor(field, ['c1']);

        expect(component.settings().allow_select_parent).toBeFalse();
        expect(component.isMultiple).toBeTrue();
        expect(component.preset()).toBe('tag');
        expect(component.displayNodes().length).toBe(2);
        expect(component.isNodeSelectable(component.displayNodes()[0].node)).toBeFalse();
        expect(component.isNodeSelectable(component.displayNodes()[1].node)).toBeTrue();
        expect(component.getOptionDisplayText('c1')).toBe('父/子');

        (component.aiTable.fieldsMap as any).set({
            [field._id]: {
                ...field,
                settings: {
                    ...(field.settings as CascadeSelectSettings),
                    allow_select_parent: true
                }
            }
        });
        expect(component.settings().allow_select_parent).toBeTrue();
        expect(component.isNodeSelectable(component.displayNodes()[0].node)).toBeTrue();
    });

    it('多选非 tag 样式不设置 tag preset', () => {
        const field = cascadeField({
            is_multiple: true,
            option_style: AITableSelectOptionStyle.text,
            options: []
        });
        const { component } = createEditor(field);

        expect(component.isMultiple).toBeTrue();
        expect(component.preset()).toBe('');
    });
});
