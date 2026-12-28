import { Injectable } from '@angular/core';
import { StorageService } from './storageService';
import { ROLLBAR_TOKEN } from '../../generated/rollbarConfig';

declare global {
	interface Window {
		stopAnalytics?: () => void;
		startAnalytics?: () => void;
	}
}

interface Choices {
	preferences: boolean;
	analytics: boolean;
	diagnostics: boolean;
}

const key = 'cookie-choices-v1';
const tabs = ['character-active-tab', 'character-active-accessory-tab', 'actions-active-tab'];

@Injectable({ providedIn: 'root' })
export class CookieChoices {
	readonly analyticsAvailable = typeof window !== 'undefined' && !!window.startAnalytics;
	readonly diagnosticsAvailable = !DEVELOPMENT && !!ROLLBAR_TOKEN && ROLLBAR_TOKEN !== 'undefined';
	visible = true;
	settings = false;
	preferences = false;
	analytics = false;
	diagnostics = false;
	onDiagnostics?: (enabled: boolean) => void;
	private saved = { preferences: false, analytics: false, diagnostics: false };

	constructor(private storage: StorageService) {
		const choice = storage.getJSON<Choices | null>(key, null);
		if (choice && typeof choice.preferences === 'boolean') {
			this.saved = {
				preferences: choice.preferences,
				analytics: this.analyticsAvailable && choice.analytics === true,
				diagnostics: this.diagnosticsAvailable && choice.diagnostics === true,
			};
			this.visible = false;
			this.restore();
			if (this.saved.analytics) window.startAnalytics!();
		}
	}

	rememberTab(name: string) {
		return !tabs.includes(name) || this.saved.preferences;
	}

	get reportErrors() {
		return this.saved.diagnostics;
	}

	restore() {
		Object.assign(this, this.saved);
	}

	save(all?: boolean) {
		const preferences = all === undefined ? this.preferences : all;
		const analytics = this.analyticsAvailable && (all === undefined ? this.analytics : all);
		const diagnostics = this.diagnosticsAvailable && (all === undefined ? this.diagnostics : all);
		const start = analytics && !this.saved.analytics;
		this.saved = { preferences, analytics, diagnostics };
		this.storage.setJSON(key, this.saved);
		if (this.onDiagnostics) this.onDiagnostics(diagnostics);
		if (!preferences) tabs.forEach(name => this.storage.removeItem(name));
		if (this.analyticsAvailable) {
			if (start) window.startAnalytics!();
			if (!analytics) {
				window.stopAnalytics!();
				for (const name of document.cookie.split(';').map(item => item.trim().split('=')[0])) {
					if (!/^(_ga|_gid|_gat|_gat_.+)$/.test(name)) continue;
					document.cookie = name + '=; Max-Age=0; path=/';
					const parts = location.hostname.split('.');
					while (parts.length > 1) {
						document.cookie = name + '=; Max-Age=0; path=/; domain=' + parts.join('.');
						parts.shift();
					}
				}
			}
		}
		this.restore();
		this.visible = this.settings = false;
	}
}
