import { TestBed } from '@angular/core/testing';
import { ThyDialogRef } from 'ngx-tethys/dialog';
import { AITableField, AITableFieldType, CascadeSelectSettings } from '@ai-table/utils';
import { AITableGridI18nText, AITableGridI18nKey } from '../../utils/i18n';
import { AITableCascadeOptionModal } from './cascade-option-modal.component';

function createField(options: CascadeSelectSettings['options'] = []): AITableField {
    return {
        _id: 'cascade-field',
        name: '级联',
        type: AITableFieldType.cascadeSelect,
        settings: {
            is_multiple: false,
            options
        }
    } as AITableField;
}

function createModal(field: AITableField, maxSelectOptions?: number) {
    const dialogRef = { close: jasmine.createSpy('close') };
    TestBed.configureTestingModule({
        imports: [AITableCascadeOptionModal],
        providers: [{ provide: ThyDialogRef, useValue: dialogRef }]
    });
    const fixture = TestBed.createComponent(AITableCascadeOptionModal);
    const component = fixture.componentInstance;
    const aiTable = {
        context: {
            maxSelectOptions: () => maxSelectOptions
        }
    } as any;
    fixture.componentRef.setInput('aiTable', aiTable);
    fixture.componentRef.setInput('aiEditField', field);
    fixture.detectChanges();
    return { fixture, component, dialogRef };
}

function inputEvent(value: string): Event {
    return { target: { value } } as unknown as Event;
}

function enterEvent(isComposing = false): KeyboardEvent & { preventDefault: jasmine.Spy } {
    return {
        isComposing,
        preventDefault: jasmine.createSpy('preventDefault')
    } as unknown as KeyboardEvent & { preventDefault: jasmine.Spy };
}

describe('AITableCascadeOptionModal', () => {
    afterEach(() => {
        TestBed.resetTestingModule();
    });

    it('中文输入法组合态回车不添加根节点和子节点', () => {
        const field = createField([{ _id: 'p1', text: '父' }]);
        const { component, dialogRef } = createModal(field);

        component.onRootInput(inputEvent('根'));
        const composingRoot = enterEvent(true);
        component.addRootOption(composingRoot);
        expect(composingRoot.preventDefault).not.toHaveBeenCalled();
        expect(component.displayNodes().length).toBe(1);
        expect(component.rootInput()).toBe('根');

        component.startAddChild('p1');
        component.onChildInput(inputEvent('子'));
        const composingChild = enterEvent(true);
        component.addChildOption('p1', composingChild);
        expect(composingChild.preventDefault).not.toHaveBeenCalled();
        expect(component.displayNodes().length).toBe(1);
        expect(component.childInput()).toBe('子');

        const enter = enterEvent(false);
        component.addChildOption('p1', enter);
        expect(enter.preventDefault).toHaveBeenCalled();
        expect(component.displayNodes().map(({ node }) => node.text)).toEqual(['父', '子']);
        expect(dialogRef.close).not.toHaveBeenCalled();
    });

    it('确认时先提交未回车的根节点与子节点草稿', () => {
        const field = createField([{ _id: 'p1', text: '父' }]);
        const { component, dialogRef } = createModal(field);

        component.onRootInput(inputEvent('新根'));
        component.startAddChild('p1');
        component.onChildInput(inputEvent('新子'));
        component.confirm();

        expect(dialogRef.close).toHaveBeenCalledTimes(1);
        const settings = dialogRef.close.calls.mostRecent().args[0] as CascadeSelectSettings;
        const options = settings.options;
        const root = options.find((option) => option.text === '新根')!;
        const child = options.find((option) => option.text === '新子')!;
        expect(root).toBeTruthy();
        expect(root.parent_id).toBeFalsy();
        expect(child).toBeTruthy();
        expect(child.parent_id).toBe('p1');
        expect(component.rootInput()).toBe('');
        expect(component.childInput()).toBe('');
    });

    it('输入或确认包含 / 的选项名称时提示错误且不关闭弹窗', () => {
        const field = createField([{ _id: 'p1', text: '父' }]);
        const { fixture, component, dialogRef } = createModal(field);

        component.onRootInput(inputEvent('a/b'));
        component.addRootOption(enterEvent(false));
        expect(component.error()).toBe(AITableGridI18nText[AITableGridI18nKey.cascadeOptionInvalidText]);
        expect(component.displayNodes().length).toBe(1);
        expect(component.rootInput()).toBe('a/b');

        component.confirm();
        expect(component.error()).toBe(AITableGridI18nText[AITableGridI18nKey.cascadeOptionInvalidText]);
        expect(dialogRef.close).not.toHaveBeenCalled();

        const displayList = (component as any).nodes();
        displayList[0].text = '父/子';
        (component as any).nodes.set([...displayList]);
        fixture.detectChanges();
        component.confirm();
        expect(component.error()).toBe(AITableGridI18nText[AITableGridI18nKey.cascadeOptionInvalidText]);
        expect(dialogRef.close).not.toHaveBeenCalled();
    });

    it('新建子级输入框渲染在父节点最后一个后代之后', () => {
        const field = createField([
            { _id: 'p1', text: '父' },
            { _id: 'c1', text: '子', parent_id: 'p1' },
            { _id: 'c1-1', text: '子1', parent_id: 'c1' },
            { _id: 'p2', text: '父2' }
        ]);
        const { fixture, component } = createModal(field);

        component.startAddChild('p1');
        fixture.detectChanges();

        expect(component.addingChildAnchorId()).toBe('c1-1');
        const rows = fixture.nativeElement.querySelectorAll('.ai-cascade-option-row');
        expect(rows.length).toBe(4);
        expect(rows[0].querySelector('.ai-cascade-option-child-input')).toBeNull();
        expect(rows[1].querySelector('.ai-cascade-option-child-input')).toBeNull();
        expect(rows[2].querySelector('.ai-cascade-option-child-input')).not.toBeNull();
        expect(rows[3].querySelector('.ai-cascade-option-child-input')).toBeNull();
    });

    it('选项数量超过上限时提示且不关闭弹窗', () => {
        const field = createField([{ _id: 'p1', text: '父' }]);
        const { component, dialogRef } = createModal(field, 1);

        component.onRootInput(inputEvent('第二个'));
        component.confirm();

        expect(component.error()).toContain('1');
        expect(dialogRef.close).not.toHaveBeenCalled();
    });
});
