import {
    AITableField,
    AITableFieldType,
    AITableSelectOptionStyle,
    CascadeSelectFieldBase,
    CascadeSelectOption,
    CascadeSelectSettings,
    DEFAULT_COLORS,
    FieldModelBaseMap,
    idCreator
} from '@ai-table/utils';

export const CASCADE_SELECT_MAX_DEPTH = 4;

export const CASCADE_OPTION_COLOR_PALETTE = DEFAULT_COLORS.slice(10, 20);

export function isCascadeCustomColorEnabled(settings?: CascadeSelectSettings | null): boolean {
    const optionStyle = settings?.option_style;
    return !!optionStyle && optionStyle !== AITableSelectOptionStyle.text;
}

export function getCascadeOptionColor(option?: CascadeSelectOption | null): string | undefined {
    return option?.bg_color || option?.color || undefined;
}

export interface CascadeOptionNode extends CascadeSelectOption {
    children: CascadeOptionNode[];
}

export interface CascadeOptionDisplayNode {
    node: CascadeOptionNode;
    depth: number;
}

export interface CascadeOptionAddResult {
    nodes: CascadeOptionNode[];
    addedId: string;
}

function hasParentCycle(option: CascadeSelectOption, optionsMap: Map<string, CascadeSelectOption>): boolean {
    const visited = new Set<string>();
    let currentId: string | null | undefined = option.parent_id;
    while (currentId) {
        if (currentId === option._id || visited.has(currentId)) {
            return true;
        }
        visited.add(currentId);
        const current = optionsMap.get(currentId);
        if (!current) {
            return false;
        }
        currentId = current.parent_id;
    }
    return false;
}

export function buildCascadeOptionTree(options: CascadeSelectOption[] = []): CascadeOptionNode[] {
    const nodesMap = new Map<string, CascadeOptionNode>();
    const optionsMap = new Map<string, CascadeSelectOption>();
    const validOptions: CascadeSelectOption[] = [];
    (options || []).forEach((option) => {
        if (!option || !option._id || optionsMap.has(option._id)) {
            return;
        }
        validOptions.push(option);
        optionsMap.set(option._id, option);
        nodesMap.set(option._id, { ...option, children: [] });
    });

    const roots: CascadeOptionNode[] = [];
    validOptions.forEach((option) => {
        const node = nodesMap.get(option._id)!;
        const parentId = option.parent_id;
        const parent = parentId && !hasParentCycle(option, optionsMap) ? nodesMap.get(parentId) : undefined;
        if (parent) {
            parent.children.push(node);
        } else {
            roots.push(node);
        }
    });
    return roots;
}

export function flattenCascadeOptionTree(nodes: CascadeOptionNode[], parentId: string | null = null): CascadeSelectOption[] {
    const result: CascadeSelectOption[] = [];
    nodes.forEach((node) => {
        const { children, parent_id, ...rest } = node;
        const option: CascadeSelectOption =
            parentId === null
                ? parent_id === null
                    ? { ...rest, parent_id: null }
                    : { ...rest }
                : {
                      ...rest,
                      parent_id: parentId
                  };
        result.push(option);
        if (children?.length) {
            result.push(...flattenCascadeOptionTree(children, node._id));
        }
    });
    return result;
}

export function collectCascadeOptionDisplayNodes(nodes: CascadeOptionNode[], depth: number = 1): CascadeOptionDisplayNode[] {
    const result: CascadeOptionDisplayNode[] = [];
    nodes.forEach((node) => {
        result.push({ node, depth });
        result.push(...collectCascadeOptionDisplayNodes(node.children || [], depth + 1));
    });
    return result;
}

export function getCascadeOptionPathIds(nodes: CascadeOptionNode[], optionId: string): string[] {
    const findPath = (items: CascadeOptionNode[], path: string[]): string[] | null => {
        for (const item of items) {
            const nextPath = [...path, item._id];
            if (item._id === optionId) {
                return nextPath;
            }
            const childPath = findPath(item.children || [], nextPath);
            if (childPath) {
                return childPath;
            }
        }
        return null;
    };
    return findPath(nodes, []) || [];
}

export function getCascadeOptionDepth(nodes: CascadeOptionNode[], optionId: string, depth: number = 1): number {
    for (const node of nodes) {
        if (node._id === optionId) {
            return depth;
        }
        const childDepth = getCascadeOptionDepth(node.children || [], optionId, depth + 1);
        if (childDepth > 0) {
            return childDepth;
        }
    }
    return 0;
}

export function getLastCascadeDescendantId(nodes: CascadeOptionNode[], optionId: string): string | null {
    const findNode = (items: CascadeOptionNode[]): CascadeOptionNode | null => {
        for (const item of items) {
            if (item._id === optionId) {
                return item;
            }
            const child = findNode(item.children || []);
            if (child) {
                return child;
            }
        }
        return null;
    };
    let current = findNode(nodes);
    if (!current) {
        return null;
    }
    while (current.children?.length) {
        current = current.children[current.children.length - 1];
    }
    return current._id;
}

export function canAddCascadeChild(nodes: CascadeOptionNode[], parentId: string): boolean {
    const depth = getCascadeOptionDepth(nodes, parentId);
    return depth > 0 && depth < CASCADE_SELECT_MAX_DEPTH;
}

function createCascadeOptionNode(text: string): CascadeOptionNode {
    return {
        _id: idCreator(),
        text: text.trim(),
        children: []
    };
}

export function addCascadeRootOption(nodes: CascadeOptionNode[], text: string): CascadeOptionAddResult {
    const newNode = createCascadeOptionNode(text);
    return {
        nodes: [...nodes, newNode],
        addedId: newNode._id
    };
}

export function addCascadeChildOption(nodes: CascadeOptionNode[], parentId: string, text: string): CascadeOptionAddResult | null {
    if (!canAddCascadeChild(nodes, parentId)) {
        return null;
    }
    const newNode = createCascadeOptionNode(text);
    let added = false;

    const visit = (items: CascadeOptionNode[], depth: number): CascadeOptionNode[] => {
        let changed = false;
        const next = items.map((item) => {
            if (item._id === parentId) {
                if (depth >= CASCADE_SELECT_MAX_DEPTH) {
                    return item;
                }
                added = true;
                changed = true;
                return {
                    ...item,
                    children: [...item.children, newNode]
                };
            }
            const nextChildren = visit(item.children, depth + 1);
            if (nextChildren !== item.children) {
                changed = true;
                return {
                    ...item,
                    children: nextChildren
                };
            }
            return item;
        });
        return changed ? next : items;
    };

    const nextNodes = visit(nodes, 1);
    return added ? { nodes: nextNodes, addedId: newNode._id } : null;
}

export function updateCascadeOptionText(nodes: CascadeOptionNode[], optionId: string, text: string): CascadeOptionNode[] {
    let changed = false;
    const visit = (items: CascadeOptionNode[]): CascadeOptionNode[] => {
        let childrenChanged = false;
        const next = items.map((item) => {
            if (item._id === optionId) {
                if (item.text === text) {
                    return item;
                }
                changed = true;
                return { ...item, text };
            }
            const nextChildren = visit(item.children);
            if (nextChildren !== item.children) {
                changed = true;
                childrenChanged = true;
                return { ...item, children: nextChildren };
            }
            return item;
        });
        return childrenChanged || next.some((item, index) => item !== items[index]) ? next : items;
    };
    const nextNodes = visit(nodes);
    return changed ? nextNodes : nodes;
}

export function removeCascadeOption(nodes: CascadeOptionNode[], optionId: string): CascadeOptionNode[] {
    let changed = false;
    const visit = (items: CascadeOptionNode[]): CascadeOptionNode[] => {
        const filtered: CascadeOptionNode[] = [];
        items.forEach((item) => {
            if (item._id === optionId) {
                changed = true;
                return;
            }
            const nextChildren = visit(item.children || []);
            if (nextChildren !== item.children) {
                changed = true;
                filtered.push({ ...item, children: nextChildren });
            } else {
                filtered.push(item);
            }
        });
        return filtered.length === items.length && filtered.every((item, index) => item === items[index]) ? items : filtered;
    };
    const nextNodes = visit(nodes);
    return changed ? nextNodes : nodes;
}

export function isCascadeOptionSelectable(node: CascadeOptionNode, allowSelectParent: boolean): boolean {
    return allowSelectParent || !(node.children && node.children.length);
}

export function updateCascadeOptionColor(
    nodes: CascadeOptionNode[],
    optionId: string,
    color: string | null | undefined
): CascadeOptionNode[] {
    const nextColor = color || '';
    let changed = false;
    const visit = (items: CascadeOptionNode[]): CascadeOptionNode[] => {
        let childrenChanged = false;
        const next = items.map((item) => {
            if (item._id === optionId) {
                if ((item.bg_color || item.color || '') === nextColor && !!item.color === !!nextColor && !!item.bg_color === !!nextColor) {
                    return item;
                }
                changed = true;
                if (!nextColor) {
                    const { color: _color, bg_color: _bgColor, ...rest } = item;
                    return rest;
                }
                return { ...item, color: nextColor, bg_color: nextColor };
            }
            const nextChildren = visit(item.children);
            if (nextChildren !== item.children) {
                changed = true;
                childrenChanged = true;
                return { ...item, children: nextChildren };
            }
            return item;
        });
        return childrenChanged || next.some((item, index) => item !== items[index]) ? next : items;
    };
    const nextNodes = visit(nodes);
    return changed ? nextNodes : nodes;
}

export function getCascadeOptionDisplayText(field: AITableField, optionId: string): string {
    return FieldModelBaseMap[AITableFieldType.cascadeSelect]?.cellFullText([optionId], field)?.[0] || '';
}

export function getCascadeOptionDisplayTextMap(field: AITableField): Map<string, string> {
    const model = FieldModelBaseMap[AITableFieldType.cascadeSelect] as CascadeSelectFieldBase | undefined;
    return model?.getDisplayTextMap(field) || new Map();
}
