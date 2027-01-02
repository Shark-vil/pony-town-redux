import { Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
import type { PanelState, UiEvent } from '../../../common/logicUi';
import type { ModePanel } from '../../../client/modeNetwork';

/** Shows the server-owned panel for one player. Labels are rendered as text. */
@Component({
	standalone: false,
	selector: 'game-ui',
	templateUrl: 'game-ui.pug',
	styleUrls: ['game-ui.scss'],
})
export class GameUi implements OnChanges {
	@Input() panel?: PanelState;
	@Input() mode?: ModePanel;
	@Output() action = new EventEmitter<UiEvent>();
	value = '';
	ngOnChanges() { this.value = ''; }
	// Keep focus across timer ticks, but don't transfer a held key to a different action.
	trackAction(_index: number, action: ModePanel['actions'][number]) { return action.label; }
	press() {
		if (this.panel?.enabled) this.action.emit({ generation: this.panel.generation, element: 'button', value: '' });
	}
	submit() {
		if (this.panel?.enabled) this.action.emit({ generation: this.panel.generation, element: 'input', value: this.value.slice(0, 96) });
	}
	// Escape leaves the field without passing the key to the game.
	onEscape(event: Event) {
		event.preventDefault();
		event.stopPropagation();
		(event.target as HTMLElement).blur();
	}
}
