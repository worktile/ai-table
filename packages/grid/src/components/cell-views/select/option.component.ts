import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ThyDot } from 'ngx-tethys/dot';
import { ThyFlexibleText } from 'ngx-tethys/flexible-text';
import { ThyIcon } from 'ngx-tethys/icon';
import { ThyTag } from 'ngx-tethys/tag';
import { ThyTooltipModule } from 'ngx-tethys/tooltip';
import { AITableField, AITableSelectOption, AITableSelectOptionStyle } from '@ai-table/utils';
import { AITableSelectField } from '../../../types';

@Component({
    selector: 'select-option',
    templateUrl: './option.component.html',
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        class: 'select-option thy-text',
        '[class.select-option-tag]': 'optionStyle() === AITableSelectOptionStyle.tag'
    },
    imports: [ThyTag, ThyIcon, ThyTooltipModule, ThyDot, ThyFlexibleText]
})
export class SelectOptionComponent {
    field = input.required<AITableField>();

    displayOption = input.required<AITableSelectOption>();

    displayText = input<string | null>(null);

    text = computed(() => {
        return this.displayText() ?? this.displayOption().text;
    });

    optionStyle = computed(() => {
        return (this.field() as AITableSelectField).settings.option_style || AITableSelectOptionStyle.text;
    });

    AITableSelectOptionStyle = AITableSelectOptionStyle;
}
