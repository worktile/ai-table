import { Dictionary } from 'lodash';
import { AITableField, CascadeSelectOption, CascadeSelectSettings, SelectFieldValue } from '../../types';
import { keyBy } from '../../helps';
import { SelectFieldBase } from './select';

const CASCADE_PATH_SEPARATOR = '/';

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
}
