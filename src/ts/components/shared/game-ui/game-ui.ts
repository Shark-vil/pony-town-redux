import { Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
import type { UiPanel } from '../../../common/logicUi';

/** Shows the server-owned panel for one player. Labels are rendered as text. */
@Component({
	standalone: false,
	selector: 'game-ui',
	templateUrl: 'game-ui.pug',
	styleUrls: ['game-ui.scss'],
})
export class GameUi implements OnChanges {
	@Input() panel?: UiPanel;
	@Output() action = new EventEmitter<{ element: 'button' | 'input'; value: string }>();
	value = '';
	ngOnChanges() { this.value = ''; }
	press() {
		if (this.panel?.enabled !== false) this.action.emit({ element: 'button', value: '' });
	}
	submit() {
		if (this.panel?.enabled !== false) this.action.emit({ element: 'input', value: this.value.slice(0, 96) });
	}
	// Escape leaves the field without passing the key to the game.
	onEscape(event: Event) {
		event.preventDefault();
		event.stopPropagation();
		(event.target as HTMLElement).blur();
	}
}
