import 'focus-visible';
import 'zone.js';
import { enableProdMode, provideZoneChangeDetection, Type } from '@angular/core';
import { platformBrowser } from '@angular/platform-browser';

if (!DEVELOPMENT || localStorage.production) {
	enableProdMode();
}

export function bootstrap(app: Type<unknown>) {
	return platformBrowser().bootstrapModule(app, { applicationProviders: [provideZoneChangeDetection()] });
}

// Webpack can update this module without bootstrapping a second application.
declare const module: { hot?: { accept(): void; }; };
if (DEVELOPMENT && module.hot) {
	module.hot.accept();
}
