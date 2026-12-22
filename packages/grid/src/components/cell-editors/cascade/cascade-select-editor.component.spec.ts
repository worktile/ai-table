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
        const { fixture, component } = createEditor(field, ['c1']);

        expect(fixture.nativeElement.textContent).toContain('父 / 子');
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

    it('将级联树转换为 cascader 选项并标记叶子节点', () => {
        const field = cascadeField({
            allow_select_parent: false,
            options: [
                { _id: 'p1', text: '父' },
                { _id: 'c1', text: '子', parent_id: 'p1' }
            ]
        });
        const { component } = createEditor(field);

        const options = component.cascaderOptions();
        expect(options.length).toBe(1);
        expect(options[0].value).toBe('p1');
        expect(options[0].label).toBe('父');
        expect(options[0].isLeaf).toBeFalse();
        expect(options[0].children?.length).toBe(1);
        expect(options[0].children?.[0].value).toBe('c1');
        expect(options[0].children?.[0].label).toBe('子');
        expect(options[0].children?.[0].isLeaf).toBeTrue();
        expect(component.isOnlySelectLeaf).toBeTrue();

        (component.aiTable.fieldsMap as any).set({
            [field._id]: {
                ...field,
                settings: {
                    ...(field.settings as CascadeSelectSettings),
                    allow_select_parent: true
                }
            }
        });
        expect(component.isOnlySelectLeaf).toBeFalse();
    });

    it('初始化单选 cascader 值时转换为完整路径', () => {
        const singleField = cascadeField({
            options: [
                { _id: 'p1', text: '父' },
                { _id: 'c1', text: '子', parent_id: 'p1' }
            ]
        });
        const single = createEditor(singleField, ['c1']);
        expect(single.component.cascaderValue).toEqual(['p1', 'c1']);
        expect(single.fixture.nativeElement.textContent).toContain('子');
    });

    it('初始化多选 cascader 值时转换并过滤无效节点', () => {
        const multiField = cascadeField({
            is_multiple: true,
            allow_select_parent: true,
            options: [
                { _id: 'p1', text: '父' },
                { _id: 'c1', text: '子', parent_id: 'p1' },
                { _id: 'p2', text: '父2' }
            ]
        });
        const multiple = createEditor(multiField, ['c1', 'p2', 'missing']);
        expect(multiple.component.cascaderValue).toEqual([
            ['p1', 'c1'],
            ['p2']
        ]);
    });

    it('cascader 值变化时回写末级节点 ID 并触发字段更新', () => {
        const field = cascadeField({
            is_multiple: true,
            options: [
                { _id: 'p1', text: '父' },
                { _id: 'c1', text: '子', parent_id: 'p1' },
                { _id: 'p2', text: '父2' }
            ]
        });
        const { component } = createEditor(field, []);
        const emitted: any[] = [];
        const subscription = component.updateFieldValues.subscribe((events) => emitted.push(...events));

        component.onCascaderChange([['p1', 'c1'], ['p2']]);
        expect(component.modelValue).toEqual(['c1', 'p2']);
        expect(component.cascaderValue).toEqual([['p1', 'c1'], ['p2']]);
        expect(emitted.length).toBe(1);
        expect(emitted[0].value).toEqual(['c1', 'p2']);
        expect(emitted[0].path).toEqual(['record-1', field._id]);

        component.onCascaderChange([[ 'p1', 'c1' ]]);
        expect(component.modelValue).toEqual(['c1']);
        subscription.unsubscribe();
    });

    it('点击多选标签的 x 移除已选值', async () => {
        const field = cascadeField({
            is_multiple: true,
            option_style: AITableSelectOptionStyle.tag,
            options: [
                { _id: 'p1', text: '父' },
                { _id: 'c1', text: '子', parent_id: 'p1' },
                { _id: 'p2', text: '父2' }
            ]
        });
        const { fixture, component } = createEditor(field, ['c1', 'p2']);
        const emitted: any[] = [];
        const subscription = component.updateFieldValues.subscribe((events) => emitted.push(...events));
        await new Promise((resolve) => setTimeout(resolve, 0));
        fixture.detectChanges();

        expect(component.cascader()?.thyHasBackdrop()).toBeFalse();
        const removeLink = fixture.nativeElement.querySelector('.choice-remove-link') as HTMLElement;
        expect(removeLink).toBeTruthy();
        removeLink.click();
        await new Promise((resolve) => setTimeout(resolve, 150));
        fixture.detectChanges();

        expect(component.modelValue).toEqual(['p2']);
        expect(component.cascaderValue).toEqual([['p2']]);
        expect(emitted.length).toBe(1);
        expect(emitted[0].value).toEqual(['p2']);
        subscription.unsubscribe();
    });

    it('按 show_parent 控制 select-option 展示路径或末级文本', () => {
        const field = cascadeField({
            show_parent: true,
            options: [
                { _id: 'p1', text: '父' },
                { _id: 'c1', text: '子', parent_id: 'p1' }
            ]
        });
        const { component } = createEditor(field, ['c1']);
        const lastOption = component.getLastSelectedOption([
            { _id: 'p1', text: '父', value: 'p1', label: '父' },
            { _id: 'c1', text: '子', value: 'c1', label: '子' }
        ])!;

        expect(lastOption._id).toBe('c1');
        expect(component.getSelectedDisplayText(['父', '子'], lastOption)).toBe('父 / 子');

        (component.aiTable.fieldsMap as any).set({
            [field._id]: {
                ...field,
                settings: {
                    ...(field.settings as CascadeSelectSettings),
                    show_parent: false
                }
            }
        });
        expect(component.getSelectedDisplayText(['父', '子'], lastOption)).toBe('子');
    });
});
