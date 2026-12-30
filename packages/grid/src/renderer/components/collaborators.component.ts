import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { KoShape } from '../../angular-konva';
import { AITableCellsConfig } from '../../types';
import { buildCollaboratorCursorRenderData } from '../../utils/collaborator-cursor';

@Component({
    selector: 'ai-table-collaborators',
    template: `
        @for (selection of renderData().selections; track $index) {
            <ko-rect [config]="selection"></ko-rect>
        }
        @for (activeCell of renderData().activeCells; track $index) {
            <ko-rect [config]="activeCell"></ko-rect>
        }
        @for (label of renderData().labels; track $index) {
            <ko-rect [config]="label.rect"></ko-rect>
            <ko-text [config]="label.text"></ko-text>
        }
    `,
    imports: [KoShape],
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class AITableCollaborators {
    config = input.required<AITableCellsConfig>();

    frozen = input<boolean>(false);

    renderData = computed(() => {
        const { aiTable, coordinate, rowStartIndex, rowStopIndex, columnStartIndex, columnStopIndex } = this.config();
        return buildCollaboratorCursorRenderData({
            aiTable,
            coordinate,
            rowStartIndex,
            rowStopIndex,
            columnStartIndex,
            columnStopIndex,
            frozen: this.frozen()
        });
    });
}
