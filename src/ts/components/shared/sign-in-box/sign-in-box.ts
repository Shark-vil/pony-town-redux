import { ChangeDetectionStrategy, Component, ElementRef, ViewChild, Output, EventEmitter, Input } from '@angular/core';
import { signUpProviders, signInProviders, local, passwordAuth, captchaProvider, captchaKey } from '../../../client/data';
import { emptyIcon, oauthIcons } from '../../../client/icons';
import { faExclamationCircle } from '@fortawesome/free-solid-svg-icons';
import { OAuthProvider } from '../../../common/interfaces';

const widgets: { [name: string]: { api: string; url: string; } } = {
	turnstile: { api: 'turnstile', url: 'https://challenges.cloudflare.com/turnstile/v0/api.js' },
	hcaptcha: { api: 'hcaptcha', url: 'https://js.hcaptcha.com/1/api.js' },
	recaptcha: { api: 'grecaptcha', url: 'https://www.google.com/recaptcha/api.js' },
};

let loading: Promise<void> | undefined;
function loadWidget(url: string) {
	if (!loading) {
		loading = new Promise<void>((resolve, reject) => {
			const script = document.createElement('script');
			const callback = 'passwordCaptchaReady';
			const fail = () => {
				clearTimeout(timer);
				script.remove();
				loading = undefined;
				reject();
			};
			const timer = setTimeout(fail, 15000);
			(window as any)[callback] = () => {
				clearTimeout(timer);
				resolve();
			};
			script.onerror = fail;
			script.src = url + '?render=explicit&onload=' + callback;
			document.head.appendChild(script);
		});
	}
	return loading;
}

export function getProviderIcon(id: string) {
	return oauthIcons[id] || emptyIcon;
}

@Component({
	standalone: false,
	changeDetection: ChangeDetectionStrategy.Eager,
	selector: 'sign-in-box',
	templateUrl: 'sign-in-box.pug',
	styleUrls: ['sign-in-box.scss'],
})
export class SignInBox {
	readonly signUpProviders = signUpProviders;
	readonly signInProviders = signInProviders;
	readonly passwordAuth = passwordAuth;
	readonly local = !passwordAuth && (local || DEVELOPMENT);
	registering = false;
	pending = false;
	error = '';
	private loadingWidget = false;
	private destroyed = false;
	private widget?: string | number;
	private api: any;
	@ViewChild('challenge', { static: false }) challenge!: ElementRef;

	async prepareCaptcha() {
		if (!captchaProvider || this.loadingWidget || this.widget !== undefined) return;
		this.loadingWidget = true;
		try {
			const provider = widgets[captchaProvider];
			await loadWidget(provider.url);
			if (this.destroyed) return;
			this.api = (window as any)[provider.api];
			this.widget = this.api.render(this.challenge.nativeElement, {
				sitekey: captchaKey,
				...(captchaProvider === 'turnstile' ? { action: 'password' } : {}),
				size: window.innerWidth < 400 ? 'compact' : 'normal',
				'error-callback': () => this.error = 'Security check failed. Please try again.',
			});
		} catch {
			this.error = 'Could not load the security check. Please try again.';
		} finally {
			this.loadingWidget = false;
		}
	}

	ngOnDestroy() {
		this.destroyed = true;
		if (this.widget !== undefined && this.api.remove) this.api.remove(this.widget);
	}

	async submit(event: Event) {
		event.preventDefault();
		if (this.pending) return;
		const form = event.target as HTMLFormElement;
		const data = new FormData(form);
		this.error = '';
		if (this.registering && data.get('password') !== data.get('confirmation')) {
			this.error = 'Passwords do not match.';
			return;
		}
		this.pending = true;
		let sent = false;
		try {
			await this.prepareCaptcha();
			if (captchaProvider && this.widget === undefined) {
				if (!this.error) this.error = 'Wait for the security check and try again.';
				return;
			}
			const captcha = captchaProvider && this.api.getResponse(this.widget);
			if (captchaProvider && !captcha) {
				this.error = 'Complete the security check.';
				return;
			}
			sent = true;
			const response = await fetch(form.action, {
				method: 'POST', redirect: 'error',
				headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
				body: JSON.stringify({
					nickname: data.get('nickname'), password: data.get('password'),
					confirmation: data.get('confirmation'), captcha,
				}),
			});
			if (this.destroyed) return;
			if ((response.headers.get('content-type') || '').includes('application/json')) {
				const result = await response.json();
				if (response.ok && (result.redirect === '/' || result.redirect === '/account')) {
					location.assign(result.redirect);
					return;
				}
				this.error = result.error || 'Please try again.';
			} else {
				this.error = response.status === 429 ? 'Too many requests. Please try again later.' : 'Request failed. Please try again.';
			}
		} catch {
			this.error = 'Could not complete the request. Please try again.';
		} finally {
			this.pending = false;
			if (sent && !this.destroyed && this.widget !== undefined) this.api.reset(this.widget);
		}
	}
	readonly warningIcon = faExclamationCircle;
	@Input() showLoginWarning = false;
	showFullWarning = false;
	@Output() signIn = new EventEmitter<OAuthProvider>();
	icon(id: string) {
		return getProviderIcon(id);
	}
	signInTo(provider: OAuthProvider) {
		this.signIn.emit(provider);
	}
	toggleFullWarning() {
		this.showFullWarning = !this.showFullWarning;
	}
}
