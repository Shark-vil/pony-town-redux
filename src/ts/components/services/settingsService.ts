import { Inject, Injectable } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { AccountSettings } from '../../common/interfaces';
import { BrowserSettings, InterfaceTheme } from '../../client/interfaces';
import { StorageService } from './storageService';
import { Model } from './model';

@Injectable({ providedIn: 'root' })
export class SettingsService {
	private browserSettings: BrowserSettings;
	private save: (settings: AccountSettings, immediate: boolean) => boolean = () => false;
	constructor(
		private storage: StorageService,
		private model: Model,
		@Inject(DOCUMENT) private document: Pick<Document, 'documentElement'>,
	) {
		this.browserSettings = this.storage.getJSON('browser-settings', {});
		this.applyInterfaceTheme();
	}
	get browser() {
		return this.browserSettings;
	}
	set browser(value: BrowserSettings) {
		this.browserSettings = value;
		this.applyInterfaceTheme();
	}
	get interfaceTheme(): InterfaceTheme {
		const theme = this.browser.interfaceTheme;
		return theme === 'light' || theme === 'dark' ? theme : 'auto';
	}
	setInterfaceTheme(theme: InterfaceTheme) {
		this.browser.interfaceTheme = theme;
		this.applyInterfaceTheme();
		this.saveBrowserSettings();
	}
	applyInterfaceTheme() {
		const root = this.document.documentElement;
		const theme = this.interfaceTheme;
		if (theme === 'auto') {
			root.removeAttribute('data-interface-theme');
		} else {
			root.setAttribute('data-interface-theme', theme);
		}
	}
	get account(): AccountSettings {
		return this.model.account ? this.model.account.settings : {};
	}
	set account(value) {
		if (this.model.account) {
			this.model.account.settings = value;
		}
	}
	saving(save: (settings: AccountSettings, immediate: boolean) => boolean) {
		this.save = save;
	}
	saveAccountSettings(settings: AccountSettings, immediate = false) {
		if (this.model.account) {
			this.model.account.settings = settings;
		}

		if (settings.filterWords) {
			settings.filterWords = settings.filterWords.trim();
		}

		if (this.save(settings, immediate)) {
			return Promise.resolve();
		} else {
			return this.model.saveSettings(settings);
		}
	}
	saveBrowserSettings(settings?: BrowserSettings) {
		if (settings) this.browser = settings;
		this.storage.setJSON('browser-settings', this.browser);
	}
}
