import { AITableField, CascadeSelectFieldBase, FieldValue } from '@ai-table/utils';
import { SelectField } from './select';

export class CascadeSelectField extends SelectField {
    private readonly cascadeField = new CascadeSelectFieldBase();

    override cellFullText(transformValue: string[], field: AITableField): string[] {
        return this.cascadeField.cellFullText(transformValue, field);
    }

    override toFieldValue(
        plainText: string,
        targetField: AITableField,
        originData?: { field: AITableField; cellValue: FieldValue } | null
    ): FieldValue | null {
        return this.cascadeField.toStoredValue(plainText, targetField, originData);
    }
}
