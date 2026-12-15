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
            const ids = this.resolveIdsFromCascadeOrigin(originData.cellValue, originData.field, targetField);
            if (ids === null) {
                return null;
            }
            return isMultiple ? ids : ids.slice(0, 1);
        }
        const texts = this.splitPlainText(plainText);
        if (!texts.length) {
            return [];
        }
        const ids = this.idsMatchingUniquePath(texts, targetField);
        if (!ids) {
            return null;
        }
        return isMultiple ? ids : ids.slice(0, 1);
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

    private resolveIdsFromCascadeOrigin(cellValue: FieldValue, originField: AITableField, targetField: AITableField): string[] | null {
        if (!Array.isArray(cellValue) || !cellValue.length) {
            return [];
        }
        const targetOptionsMap = keyBy(this.options(targetField), '_id');
        const targetPaths = this.uniqueIdsByPath(targetField);
        const originOptionsMap = keyBy(this.options(originField), '_id');
        const resolved: string[] = [];
        for (const optionId of cellValue) {
            if (typeof optionId !== 'string') {
                continue;
            }
            if (targetOptionsMap[optionId]) {
                resolved.push(optionId);
                continue;
            }
            if (!originOptionsMap[optionId]) {
                continue;
            }
            const path = this.optionPath(originOptionsMap, optionId);
            const matchedIds = path ? targetPaths.get(path) : undefined;
            if (!matchedIds || matchedIds.length !== 1) {
                return null;
            }
            resolved.push(matchedIds[0]);
        }
        return resolved;
    }

    private splitPlainText(plainText: string): string[] {
        return (plainText || '')
            .split(/[,，]/)
            .map((text) => text.trim())
            .filter((text) => !!text);
    }

    private uniqueIdsByPath(field: AITableField): Map<string, string[]> {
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
        return idsByPath;
    }

    private idsMatchingUniquePath(texts: string[], field: AITableField): string[] | null {
        const idsByPath = this.uniqueIdsByPath(field);
        const matched: string[] = [];
        for (const text of texts) {
            const ids = idsByPath.get(text);
            if (!ids || ids.length !== 1) {
                return null;
            }
            matched.push(ids[0]);
        }
        return matched;
    }

    private options(field: AITableField): CascadeSelectOption[] {
        return (field.settings as CascadeSelectSettings | undefined)?.options || [];
    }
}
