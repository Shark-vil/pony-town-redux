import '../lib';
import { expect } from 'chai';
import { CookieChoices } from '../../components/services/cookieChoices';
import { StorageService } from '../../components/services/storageService';

describe('cookie choices', () => {
	it('keeps drafts private, restores choices and clears only optional tab data on withdrawal', () => {
		const storage = new StorageService();
		const choices = new CookieChoices(storage);
		const tab = 'character-active-tab';
		expect(choices.visible).true;
		choices.preferences = true;
		expect(choices.rememberTab(tab)).false;
		choices.save();
		storage.setItem(tab, '2');
		storage.setItem('browser-settings', 'saved');
		const reopened = new CookieChoices(storage);
		expect(reopened.visible).false;
		expect(reopened.rememberTab(tab)).true;
		reopened.save(false);
		expect(storage.getItem(tab)).undefined;
		expect(storage.getItem('browser-settings')).equal('saved');
		expect(new CookieChoices(storage).rememberTab(tab)).false;
	});
});
