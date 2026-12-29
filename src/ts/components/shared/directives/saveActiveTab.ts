import { CookieChoices } from '../../services/cookieChoices';
import { Directive, Input, Host, OnInit, OnDestroy } from '@angular/core';
import { Subscription } from 'rxjs';
import { Tabset } from '../tabset/tabset';
import { StorageService } from '../../services/storageService';

@Directive({
	standalone: false,
	selector: '[saveActiveTab]',
})
export class SaveActiveTab implements OnInit, OnDestroy {
	@Input('saveActiveTab') key!: string;
	private subscription?: Subscription;
	constructor(@Host() private tabset: Tabset, private storage: StorageService, private choices: CookieChoices) {
	}
	ngOnInit() {
		if (this.choices.rememberTab(this.key)) this.tabset.select(parseInt(this.storage.getItem(this.key) || '0', 10));
		this.subscription = this.tabset.activeIndexChange.subscribe((i: number) => {
			if (this.choices.rememberTab(this.key)) this.storage.setItem(this.key, i.toString());
		});
	}
	ngOnDestroy() {
		if (this.subscription) {
			this.subscription.unsubscribe();
		}
	}
}
