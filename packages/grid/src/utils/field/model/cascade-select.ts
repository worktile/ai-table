import { AITableField, CascadeSelectFieldBase } from '@ai-table/utils';
import { SelectField } from './select';

export class CascadeSelectField extends SelectField {
    private readonly cascadeField = new CascadeSelectFieldBase();

    override cellFullText(transformValue: string[], field: AITableField): string[] {
        return this.cascadeField.cellFullText(transformValue, field);
    }
}
