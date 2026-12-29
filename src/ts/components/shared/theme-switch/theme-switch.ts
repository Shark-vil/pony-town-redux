import { ChangeDetectionStrategy, Component } from '@angular/core';
import { faDesktop, faSun, faMoon } from '../../../client/icons';
import { SettingsService } from '../../services/settingsService';

@Component({
	standalone: false,
	changeDetection: ChangeDetectionStrategy.Eager,
	selector: 'theme-switch',
	templateUrl: 'theme-switch.pug',
	styles: [`
		.btn { min-width: 36px; min-height: 34px; }
		.btn.active { box-shadow: inset 0 -2px 0 currentColor; }
		.btn:focus-visible { outline: 2px solid var(--ui-focus); outline-offset: -3px; }
	`],
})
export class ThemeSwitch {
	readonly options = [
		{ value: 'auto', label: 'Auto', icon: faDesktop, help: 'Auto · Follow your system appearance' },
		{ value: 'light', label: 'Light', icon: faSun, help: 'Light · Always use the light theme' },
		{ value: 'dark', label: 'Dark', icon: faMoon, help: 'Dark · Always use the dark theme' },
	] as const;
	constructor(public settings: SettingsService) {
	}
}
