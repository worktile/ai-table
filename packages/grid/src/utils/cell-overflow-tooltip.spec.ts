import { signal } from '@angular/core';
import { AITableField, AITableFieldType, AITableSelectOptionStyle, numberFormat } from '@ai-table/utils';
import {
    AI_TABLE_CELL_PADDING,
    DEFAULT_FONT_SIZE,
    DEFAULT_TEXT_LINE_HEIGHT
} from '../constants';
import { AITableRowType } from '../types';
import { getRichTextCoverTextMaxWidth } from './cell';
import { isCellTextOverflow, resolveCellOverflowTooltip } from './cell-overflow-tooltip';
import { TextMeasure } from './text-measure';

describe('isCellTextOverflow', () => {
    const textMeasure = TextMeasure();

    beforeEach(() => {
        textMeasure.setFont({ fontSize: DEFAULT_FONT_SIZE });
    });

    /** 构造刚好占满 maxRow 行、且未触发 isOverflow 的文本 */
    function buildExactFillText(maxWidth: number, maxRow: number): string {
        let text = 'A';
        let exactText = text;
        for (let i = 0; i < 2000; i++) {
            text += 'A';
            const fitted = textMeasure.measureText(text, maxWidth, maxRow);
            if (fitted.isOverflow) {
                break;
            }
            const full = textMeasure.measureText(text, maxWidth);
            if (full.height === Math.ceil(maxRow * DEFAULT_TEXT_LINE_HEIGHT)) {
                exactText = text;
            }
        }
        const exactHeight = textMeasure.measureText(exactText, maxWidth).height;
        expect(exactHeight).toBe(Math.ceil(maxRow * DEFAULT_TEXT_LINE_HEIGHT));
        expect(textMeasure.measureText(exactText, maxWidth, maxRow).isOverflow).toBe(false);
        return exactText;
    }

    it('should return false for empty text', () => {
        expect(isCellTextOverflow(textMeasure, '', 100, 1)).toBe(false);
    });

    it('should return false when single-line text fits', () => {
        expect(isCellTextOverflow(textMeasure, '短文本', 200, 1)).toBe(false);
    });

    it('should return true when single-line text exceeds max width', () => {
        const longText = '这是一段明显超过单元格宽度的很长很长很长的文本内容用于测试溢出';
        expect(isCellTextOverflow(textMeasure, longText, 40, 1)).toBe(true);
    });

    it('should respect maxRow when measuring multi-line overflow', () => {
        const longText = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        expect(isCellTextOverflow(textMeasure, longText, 60, 1)).toBe(true);
        // 行数足够时不应判定为溢出
        expect(isCellTextOverflow(textMeasure, longText, 60, 20)).toBe(false);
    });

    it('刚好占满 3 行时不应判定为溢出', () => {
        const maxWidth = 60;
        const maxRow = 3;
        const text = buildExactFillText(maxWidth, maxRow);
        expect(isCellTextOverflow(textMeasure, text, maxWidth, maxRow)).toBe(false);
    });

    it('刚好占满 5 行时不应判定为溢出', () => {
        const maxWidth = 60;
        const maxRow = 5;
        const text = buildExactFillText(maxWidth, maxRow);
        expect(isCellTextOverflow(textMeasure, text, maxWidth, maxRow)).toBe(false);
    });
});

describe('resolveCellOverflowTooltip select fields', () => {
    const longOptionText = '这是一段会被省略号截断的很长很长很长的选项文案内容';
    const shortOptionText = '短';
    const textMeasure = TextMeasure();

    function createSelectFixture(options: {
        isMultiple: boolean;
        columnWidth: number;
        cellValue: string[];
        optionTexts?: Record<string, string>;
    }) {
        const fieldId = 'field-select';
        const recordId = 'record-1';
        const field = {
            _id: fieldId,
            name: '选择',
            type: AITableFieldType.select,
            settings: {
                is_multiple: options.isMultiple,
                option_style: AITableSelectOptionStyle.text,
                options: [
                    { _id: 'opt-long', text: options.optionTexts?.['opt-long'] ?? longOptionText },
                    { _id: 'opt-short', text: options.optionTexts?.['opt-short'] ?? shortOptionText }
                ]
            }
        } as AITableField;

        const records = signal([
            {
                _id: recordId,
                values: {
                    [fieldId]: options.cellValue
                }
            }
        ]);
        const fields = signal([field]);

        const aiTable: any = {
            records,
            fields,
            fieldsMap: () => ({ [fieldId]: field }),
            recordsMap: () => ({
                [recordId]: records()[0]
            }),
            editingCell: () => ({ path: null }),
            expendCell: () => ({ path: null }),
            selection: () => ({
                selectedFields: new Set()
            }),
            context: {
                references: () => ({}),
                visibleColumnsIndexMap: () => new Map([[fieldId, 0]]),
                visibleRowsIndexMap: () => new Map([[recordId, 0]]),
                linearRows: () => [{ _id: recordId, type: AITableRowType.record, depth: 0 }]
            }
        };

        const coordinate: any = {
            columnCount: 1,
            rowHeight: 44,
            getColumnWidth: () => options.columnWidth,
            getColumnOffset: () => 0,
            getRowOffset: () => 0
        };

        return { aiTable, coordinate, fieldId, recordId };
    }

    it('单选：文案被截断时返回完整选项文案', () => {
        const { aiTable, coordinate, fieldId, recordId } = createSelectFixture({
            isMultiple: false,
            columnWidth: 60,
            cellValue: ['opt-long']
        });

        const result = resolveCellOverflowTooltip({
            aiTable,
            coordinate,
            fieldId,
            recordId,
            textMeasure,
            offsetLeft: 20,
            offsetTop: 20
        });

        expect(result?.content).toBe(longOptionText);
        expect(result?.keySuffix).toBe('opt-long');
        expect(result?.anchor).toBeTruthy();
    });

    it('单选：文案未截断时返回 null', () => {
        const { aiTable, coordinate, fieldId, recordId } = createSelectFixture({
            isMultiple: false,
            columnWidth: 400,
            cellValue: ['opt-short']
        });

        const result = resolveCellOverflowTooltip({
            aiTable,
            coordinate,
            fieldId,
            recordId,
            textMeasure,
            offsetLeft: 20,
            offsetTop: 20
        });

        expect(result).toBeNull();
    });

    it('多选：命中被截断选项时返回完整文案', () => {
        const { aiTable, coordinate, fieldId, recordId } = createSelectFixture({
            isMultiple: true,
            columnWidth: 80,
            cellValue: ['opt-long']
        });

        const result = resolveCellOverflowTooltip({
            aiTable,
            coordinate,
            fieldId,
            recordId,
            textMeasure,
            offsetLeft: 20,
            offsetTop: 12
        });

        expect(result?.content).toBe(longOptionText);
        expect(result?.keySuffix).toBe('opt-long');
    });

    it('多选：未命中选项区域时返回 null', () => {
        const { aiTable, coordinate, fieldId, recordId } = createSelectFixture({
            isMultiple: true,
            columnWidth: 80,
            cellValue: ['opt-long']
        });

        const result = resolveCellOverflowTooltip({
            aiTable,
            coordinate,
            fieldId,
            recordId,
            textMeasure,
            offsetLeft: 20,
            offsetTop: 200
        });

        expect(result).toBeNull();
    });
});

describe('resolveCellOverflowTooltip member fields', () => {
    const longDisplayName = '这是一段会被省略号截断的很长很长很长的成员姓名';
    const textMeasure = TextMeasure();

    function createMemberFixture(options: {
        fieldType: AITableFieldType.member | AITableFieldType.createdBy | AITableFieldType.updatedBy;
        columnWidth: number;
        isMultiple?: boolean;
        displayName?: string;
    }) {
        const fieldId = 'field-member';
        const recordId = 'record-1';
        const memberId = 'user-1';
        const field = {
            _id: fieldId,
            name: '成员',
            type: options.fieldType,
            settings: {
                is_multiple: !!options.isMultiple
            }
        } as AITableField;

        const record: any = {
            _id: recordId,
            values: {
                [fieldId]: [memberId]
            },
            created_by: memberId,
            updated_by: memberId
        };

        const records = signal([record]);
        const fields = signal([field]);

        const aiTable: any = {
            records,
            fields,
            fieldsMap: () => ({ [fieldId]: field }),
            recordsMap: () => ({ [recordId]: record }),
            editingCell: () => ({ path: null }),
            expendCell: () => ({ path: null }),
            selection: () => ({
                selectedFields: new Set()
            }),
            context: {
                references: () => ({
                    members: {
                        [memberId]: {
                            uid: memberId,
                            display_name: options.displayName ?? longDisplayName
                        }
                    }
                }),
                visibleColumnsIndexMap: () => new Map([[fieldId, 0]]),
                visibleRowsIndexMap: () => new Map([[recordId, 0]]),
                linearRows: () => [{ _id: recordId, type: AITableRowType.record, depth: 0 }]
            }
        };

        const coordinate: any = {
            columnCount: 1,
            rowHeight: 44,
            getColumnWidth: () => options.columnWidth,
            getColumnOffset: () => 0,
            getRowOffset: () => 0
        };

        return { aiTable, coordinate, fieldId, recordId, memberId };
    }

    it('创建人：姓名被截断时返回完整姓名', () => {
        const { aiTable, coordinate, fieldId, recordId, memberId } = createMemberFixture({
            fieldType: AITableFieldType.createdBy,
            columnWidth: 100
        });

        const result = resolveCellOverflowTooltip({
            aiTable,
            coordinate,
            fieldId,
            recordId,
            textMeasure,
            offsetLeft: 20,
            offsetTop: 20
        });

        expect(result?.content).toBe(longDisplayName);
        expect(result?.keySuffix).toBe(memberId);
        expect(result?.anchor).toBeTruthy();
    });

    it('创建人：姓名未截断时返回 null', () => {
        const { aiTable, coordinate, fieldId, recordId } = createMemberFixture({
            fieldType: AITableFieldType.createdBy,
            columnWidth: 400,
            displayName: '短名'
        });

        const result = resolveCellOverflowTooltip({
            aiTable,
            coordinate,
            fieldId,
            recordId,
            textMeasure,
            offsetLeft: 20,
            offsetTop: 20
        });

        expect(result).toBeNull();
    });

    it('多成员：仅头像无文案时返回 null', () => {
        const { aiTable, coordinate, fieldId, recordId } = createMemberFixture({
            fieldType: AITableFieldType.member,
            columnWidth: 60,
            isMultiple: true
        });

        const result = resolveCellOverflowTooltip({
            aiTable,
            coordinate,
            fieldId,
            recordId,
            textMeasure,
            offsetLeft: 20,
            offsetTop: 20
        });

        expect(result).toBeNull();
    });
});

describe('resolveCellOverflowTooltip date fields', () => {
    const longDateText = '2024-12-15 12:00:00 这是一段很长的日期展示文案用于溢出';
    const textMeasure = TextMeasure();

    function createDateFixture(options: {
        fieldType: AITableFieldType.date | AITableFieldType.createdAt | AITableFieldType.updatedAt;
        columnWidth: number;
        displayText: string;
    }) {
        const fieldId = 'field-date';
        const recordId = 'record-1';
        const field = {
            _id: fieldId,
            name: '日期',
            type: options.fieldType,
            settings: {}
        } as AITableField;

        const timestamp = 1734192000;
        const record: any = {
            _id: recordId,
            values: {
                [fieldId]: { timestamp }
            },
            created_at: timestamp,
            updated_at: timestamp
        };

        const aiTable: any = {
            records: signal([record]),
            fields: signal([field]),
            fieldsMap: () => ({ [fieldId]: field }),
            recordsMap: () => ({ [recordId]: record }),
            editingCell: () => ({ path: null }),
            expendCell: () => ({ path: null }),
            selection: () => ({
                selectedFields: new Set()
            }),
            context: {
                references: () => ({}),
                aiFieldConfig: () => ({
                    fieldRenderers: {
                        [options.fieldType]: {
                            toText: () => options.displayText
                        }
                    }
                }),
                visibleColumnsIndexMap: () => new Map([[fieldId, 0]]),
                visibleRowsIndexMap: () => new Map([[recordId, 0]]),
                linearRows: () => [{ _id: recordId, type: AITableRowType.record, depth: 0 }]
            }
        };

        const coordinate: any = {
            columnCount: 1,
            rowHeight: 44,
            getColumnWidth: () => options.columnWidth,
            getColumnOffset: () => 0,
            getRowOffset: () => 0
        };

        return { aiTable, coordinate, fieldId, recordId };
    }

    it('createdAt：展示文案被截断时返回完整内容', () => {
        const { aiTable, coordinate, fieldId, recordId } = createDateFixture({
            fieldType: AITableFieldType.createdAt,
            columnWidth: 80,
            displayText: longDateText
        });

        const result = resolveCellOverflowTooltip({
            aiTable,
            coordinate,
            fieldId,
            recordId,
            textMeasure
        });

        expect(result?.content).toBe(longDateText);
        expect(result?.anchor).toBeUndefined();
    });

    it('updatedAt：展示文案未截断时返回 null', () => {
        const { aiTable, coordinate, fieldId, recordId } = createDateFixture({
            fieldType: AITableFieldType.updatedAt,
            columnWidth: 400,
            displayText: '2024-12-15'
        });

        const result = resolveCellOverflowTooltip({
            aiTable,
            coordinate,
            fieldId,
            recordId,
            textMeasure
        });

        expect(result).toBeNull();
    });
});

describe('resolveCellOverflowTooltip number fields', () => {
    const textMeasure = TextMeasure();
    // 单行会被省略，但按中/高行高的 maxRow 多行测量可放下
    const overflowCellValue = 12345678.9;
    const overflowDisplayText = numberFormat(overflowCellValue)!;

    function createNumberFixture(options: { columnWidth: number; rowHeight: number; cellValue: number }) {
        const fieldId = 'field-number';
        const recordId = 'record-1';
        const field = {
            _id: fieldId,
            name: '数字',
            type: AITableFieldType.number,
            settings: {}
        } as AITableField;

        const record: any = {
            _id: recordId,
            values: {
                [fieldId]: options.cellValue
            }
        };

        const aiTable: any = {
            records: signal([record]),
            fields: signal([field]),
            fieldsMap: () => ({ [fieldId]: field }),
            recordsMap: () => ({ [recordId]: record }),
            editingCell: () => ({ path: null }),
            expendCell: () => ({ path: null }),
            selection: () => ({
                selectedFields: new Set()
            }),
            context: {
                references: () => ({}),
                aiFieldConfig: () => ({}),
                visibleColumnsIndexMap: () => new Map([[fieldId, 0]]),
                visibleRowsIndexMap: () => new Map([[recordId, 0]]),
                linearRows: () => [{ _id: recordId, type: AITableRowType.record, depth: 0 }]
            }
        };

        const coordinate: any = {
            columnCount: 1,
            rowHeight: options.rowHeight,
            getColumnWidth: () => options.columnWidth,
            getColumnOffset: () => 0,
            getRowOffset: () => 0
        };

        return { aiTable, coordinate, fieldId, recordId };
    }

    it('中行高下单行省略的数字仍判定溢出并返回完整内容', () => {
        const { aiTable, coordinate, fieldId, recordId } = createNumberFixture({
            columnWidth: 50,
            rowHeight: 88,
            cellValue: overflowCellValue
        });

        const result = resolveCellOverflowTooltip({
            aiTable,
            coordinate,
            fieldId,
            recordId,
            textMeasure
        });

        expect(result?.content).toBe(overflowDisplayText);
        expect(result?.anchor).toBeUndefined();
    });

    it('高行高下单行省略的数字仍判定溢出并返回完整内容', () => {
        const { aiTable, coordinate, fieldId, recordId } = createNumberFixture({
            columnWidth: 50,
            rowHeight: 148,
            cellValue: overflowCellValue
        });

        const result = resolveCellOverflowTooltip({
            aiTable,
            coordinate,
            fieldId,
            recordId,
            textMeasure
        });

        expect(result?.content).toBe(overflowDisplayText);
    });

    it('展示文案未截断时返回 null', () => {
        const { aiTable, coordinate, fieldId, recordId } = createNumberFixture({
            columnWidth: 200,
            rowHeight: 88,
            cellValue: 42
        });

        const result = resolveCellOverflowTooltip({
            aiTable,
            coordinate,
            fieldId,
            recordId,
            textMeasure
        });

        expect(result).toBeNull();
    });
});

describe('resolveCellOverflowTooltip rich text fields', () => {
    const textMeasure = TextMeasure();
    const columnWidth = 120;
    // 首列会扣 0.5 偏移，与复现条件一致
    const contentWidth = columnWidth - 0.5;
    const canvasTextMaxWidth = contentWidth - 2 * AI_TABLE_CELL_PADDING;
    const hoverTextMaxWidth = getRichTextCoverTextMaxWidth(contentWidth);

    function createRichTextFixture(options: {
        fieldType?: AITableFieldType.text | AITableFieldType.richText;
        displayText: string;
        isActive?: boolean;
    }) {
        const fieldId = 'field-rich-text';
        const recordId = 'record-1';
        const fieldType = options.fieldType ?? AITableFieldType.richText;
        const field = {
            _id: fieldId,
            name: '富文本',
            type: fieldType,
            settings: {}
        } as AITableField;

        const record: any = {
            _id: recordId,
            values: {
                [fieldId]:
                    fieldType === AITableFieldType.richText
                        ? [{ type: 'paragraph', children: [{ text: options.displayText }] }]
                        : options.displayText
            }
        };

        const aiTable: any = {
            records: signal([record]),
            fields: signal([field]),
            fieldsMap: () => ({ [fieldId]: field }),
            recordsMap: () => ({ [recordId]: record }),
            editingCell: () => ({ path: null }),
            expendCell: () => ({ path: null }),
            selection: () => ({
                selectedFields: new Set(),
                activeCell: options.isActive ? [recordId, fieldId] : null
            }),
            context: {
                references: () => ({}),
                aiFieldConfig: () => ({
                    fieldRenderers: {
                        [fieldType]: {
                            toText: () => options.displayText
                        }
                    }
                }),
                visibleColumnsIndexMap: () => new Map([[fieldId, 0]]),
                visibleRowsIndexMap: () => new Map([[recordId, 0]]),
                linearRows: () => [{ _id: recordId, type: AITableRowType.record, depth: 0 }]
            }
        };

        const coordinate: any = {
            columnCount: 1,
            rowHeight: 44,
            getColumnWidth: () => columnWidth,
            getColumnOffset: () => 0,
            getRowOffset: () => 0
        };

        return { aiTable, coordinate, fieldId, recordId };
    }

    function buildTextBetween(minExclusive: number, maxInclusive: number): string {
        let text = '';
        const chars = '一二三四五六七八九十';
        for (let i = 0; i < 200; i++) {
            const next = text + chars[i % chars.length];
            const width = textMeasure.context?.measureText(next).width ?? 0;
            if (width > maxInclusive) {
                break;
            }
            text = next;
            if (width > minExclusive) {
                return text;
            }
        }
        throw new Error(`无法构造宽度落在 (${minExclusive}, ${maxInclusive}] 的文本`);
    }

    beforeEach(() => {
        textMeasure.setFont({ fontSize: DEFAULT_FONT_SIZE });
    });

    it('未选中富文本悬停截断时返回完整内容', () => {
        expect(hoverTextMaxWidth).toBe(67.5);
        expect(canvasTextMaxWidth).toBe(91.5);

        const displayText = buildTextBetween(hoverTextMaxWidth, canvasTextMaxWidth);
        const { aiTable, coordinate, fieldId, recordId } = createRichTextFixture({
            displayText,
            isActive: false
        });

        const result = resolveCellOverflowTooltip({
            aiTable,
            coordinate,
            fieldId,
            recordId,
            textMeasure
        });

        expect(result?.content).toBe(displayText);
        expect(result?.preserveLineBreaks).toBe(true);
    });

    it('未选中富文本悬停未截断时返回 null', () => {
        const { aiTable, coordinate, fieldId, recordId } = createRichTextFixture({
            displayText: '短',
            isActive: false
        });

        const result = resolveCellOverflowTooltip({
            aiTable,
            coordinate,
            fieldId,
            recordId,
            textMeasure
        });

        expect(result).toBeNull();
    });

    it('普通文本在未扣除编辑按钮宽度时未截断则返回 null', () => {
        const displayText = buildTextBetween(hoverTextMaxWidth, canvasTextMaxWidth);
        const { aiTable, coordinate, fieldId, recordId } = createRichTextFixture({
            fieldType: AITableFieldType.text,
            displayText,
            isActive: false
        });

        const result = resolveCellOverflowTooltip({
            aiTable,
            coordinate,
            fieldId,
            recordId,
            textMeasure
        });

        expect(result).toBeNull();
    });
});
