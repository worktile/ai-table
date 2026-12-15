import { Dictionary } from 'lodash';
import { AITableField, AITableFieldType, CascadeSelectOption, CascadeSelectSettings, FieldValue, SelectFieldValue } from '../../types';
import { keyBy } from '../../helps';
import { SelectFieldBase } from './select';

const CASCADE_PATH_SEPARATOR = '/';

export interface CascadeSelectOptionsValidationResult {
    valid: boolean;
    count: number;
    maxCount?: number;
}

export class CascadeSelectFieldBase extends SelectFieldBase {
    override cellFullText(transformValue: SelectFieldValue | null, field: AITableField): string[] {
        if (!Array.isArray(transformValue) || !transformValue.length) {
            return [];
        }
        const settings = field.settings as CascadeSelectSettings | undefined;
        const optionsMap = keyBy(settings?.options || [], '_id');
        const showParent = settings?.show_parent === true;
        const fullText: string[] = [];
        transformValue.forEach((optionId) => {
            const text = this.optionText(optionsMap, optionId, showParent);
            if (text) {
                fullText.push(text);
            }
        });
        return fullText;
    }

    private optionText(optionsMap: Dictionary<CascadeSelectOption>, optionId: string, showParent: boolean): string | null {
        const option = optionsMap[optionId];
        if (!option) {
            return null;
        }
        if (!showParent) {
            return option.text || null;
        }
        return this.optionPath(optionsMap, optionId) || null;
    }

    private optionPath(optionsMap: Dictionary<CascadeSelectOption>, optionId: string): string | null {
        const texts: string[] = [];
        const visited = new Set<string>();
        let currentId: string | null | undefined = optionId;
        while (currentId && !visited.has(currentId)) {
            const current: CascadeSelectOption | undefined = optionsMap[currentId];
            if (!current) {
                break;
            }
            visited.add(currentId);
            texts.unshift(current.text ?? '');
            currentId = current.parent_id;
        }
        if (!optionsMap[optionId]) {
            return null;
        }
        return texts.join(CASCADE_PATH_SEPARATOR);
    }

    toStoredValue(
        plainText: string,
        targetField: AITableField,
        originData?: { field: AITableField; cellValue: FieldValue } | null
    ): SelectFieldValue | null {
        const isMultiple = !!(targetField.settings as CascadeSelectSettings | undefined)?.is_multiple;
        if (originData?.field?.type === AITableFieldType.cascadeSelect) {
            const ids = this.validIds(originData.cellValue, targetField);
            return isMultiple ? ids : ids.slice(0, 1);
        }
        const ids = this.idsMatchingUniquePath(plainText, targetField);
        if (!ids.length) {
            return null;
        }
        return isMultiple ? ids : [ids[0]];
    }

    validateOptions(
        settings: CascadeSelectSettings | undefined,
        maxCount: number | null | undefined
    ): CascadeSelectOptionsValidationResult {
        const count = settings?.options?.length ?? 0;
        const hasLimit = maxCount !== null && maxCount !== undefined;
        return {
            valid: !hasLimit || count <= maxCount,
            count,
            maxCount: hasLimit ? maxCount : undefined
        };
    }

    /**
     * @deprecated 不再静默截断选项，仅保留兼容入口；保存前请使用 validateOptions 校验。
     */
    limitOptions(settings: CascadeSelectSettings, maxCount: number | null | undefined): CascadeSelectSettings {
        this.validateOptions(settings, maxCount);
        return settings;
    }

    private validIds(cellValue: FieldValue, field: AITableField): string[] {
        if (!Array.isArray(cellValue)) {
            return [];
        }
        const optionsMap = keyBy(this.options(field), '_id');
        return cellValue.filter((optionId) => !!optionsMap[optionId]);
    }

    private idsMatchingUniquePath(plainText: string, field: AITableField): string[] {
        const texts = plainText
            .split(',')
            .map((text) => text.trim())
            .filter((text) => !!text);
        if (!texts.length) {
            return [];
        }
        const options = this.options(field);
        const optionsMap = keyBy(options, '_id');
        const idsByPath = new Map<string, string[]>();
        options.forEach((option) => {
            const path = this.optionPath(optionsMap, option._id);
            if (!path) {
                return;
            }
            const ids = idsByPath.get(path) ?? [];
            ids.push(option._id);
            idsByPath.set(path, ids);
        });
        const matched: string[] = [];
        texts.forEach((text) => {
            const ids = idsByPath.get(text);
            if (ids?.length === 1) {
                matched.push(ids[0]);
            }
        });
        return matched;
    }

    private options(field: AITableField): CascadeSelectOption[] {
        return (field.settings as CascadeSelectSettings | undefined)?.options || [];
    }
}
