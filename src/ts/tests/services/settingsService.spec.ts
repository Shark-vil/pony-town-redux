import { stubClass, resetStubMethods } from '../lib';
import { expect } from 'chai';
import { assert, stub } from 'sinon';
import { SettingsModal } from '../../components/shared/settings-modal/settings-modal';
import { PlayerStatus } from '../../common/interfaces';
import { SettingsService } from '../../components/services/settingsService';
import { StorageService } from '../../components/services/storageService';
import { Model } from '../../components/services/model';

describe('SettingsService', () => {
	let model = stubClass(Model);
	let storage = stubClass(StorageService);
	let service: SettingsService;
	const root = { setAttribute: stub(), removeAttribute: stub() };
	const document = { documentElement: root } as any;

	beforeEach(() => {
		resetStubMethods(model, 'saveSettings');
		resetStubMethods(storage, 'getJSON', 'setJSON');
		storage.getJSON.returns({});
		root.setAttribute.resetHistory();
		root.removeAttribute.resetHistory();
		service = new SettingsService(storage as any, model as any, document);
	});

	it('resets status and both highlights without publishing a hidden player', () => {
		const dialog = Object.assign(Object.create(SettingsModal.prototype), {
			settingsService: service, model: { supporter: 0 }, game: { audio: { hooves: { stop: stub() } } },
			account: { hidden: true, status: PlayerStatus.Busy, highlightChat: true, highlightRoleplay: true },
			applyBackgroundModeClass() { },
		});
		dialog.reset();
		expect(dialog.account).include({ hidden: true, status: PlayerStatus.Online, highlightChat: false, highlightRoleplay: false });
	});

	it('loads browser settings from storage', () => {
		const settings = { foo: 'bar' };
		storage.getJSON.returns(settings);

		service = new SettingsService(storage as any, model as any, document);

		expect(service.browser).equal(settings);
	});

	it('defaults legacy sound settings and preserves independent mutes and zero volume', () => {
		const dialog = Object.assign(Object.create(SettingsModal.prototype), { browser: { soundEffects: true } });
		dialog.setupSoundDefaults();
		expect(dialog.browser).deep.equal({
			soundEffects: true, playerSounds: true, uiSounds: true, playerSoundAudience: 'self', playerSoundVolume: 60,
		});
		Object.assign(dialog.browser, { playerSoundVolume: 0, uiSounds: false, playerSoundAudience: 'friends' });
		dialog.setupSoundDefaults();
		expect(dialog.browser).include({ playerSoundVolume: 0, uiSounds: false, playerSoundAudience: 'friends' });
	});

	it('defaults to Auto for existing browser settings without a theme', () => {
		expect(service.interfaceTheme).equal('auto');
		assert.calledWithExactly(root.removeAttribute, 'data-interface-theme');
	});

	it('applies a theme, preserves other browser settings, and restores the saved theme on reload', () => {
		service.browser.volume = 35;
		service.setInterfaceTheme('dark');
		assert.calledWithExactly(root.setAttribute, 'data-interface-theme', 'dark');
		assert.calledWithExactly(storage.setJSON, 'browser-settings', { volume: 35, interfaceTheme: 'dark' });

		storage.getJSON.returns({ volume: 35, interfaceTheme: 'light' });
		service = new SettingsService(storage as any, model as any, document);
		expect(service.interfaceTheme).equal('light');
		assert.calledWithExactly(root.setAttribute, 'data-interface-theme', 'light');

		service.setInterfaceTheme('auto');
		expect(service.interfaceTheme).equal('auto');
		assert.calledWithExactly(root.removeAttribute, 'data-interface-theme');
	});

	it('previews reset and restores the theme when browser settings are restored', () => {
		service.browser = { interfaceTheme: 'dark' };
		const backup = service.browser;
		service.browser = {};
		expect(service.interfaceTheme).equal('auto');
		service.browser = backup;
		expect(service.interfaceTheme).equal('dark');
		assert.calledWithExactly(root.setAttribute.lastCall, 'data-interface-theme', 'dark');
		assert.notCalled(storage.setJSON);
	});

	it('returns account settings', () => {
		const settings = { foo: 'bar' };
		model.account = { settings } as any;

		expect(service.account).equal(settings);
	});

	it('returns empty settings if account is empty', () => {
		model.account = undefined as any;

		expect(service.account).eql({});
	});

	it('update account settings field', async () => {
		const settings = { foo: 'bar' };
		model.account = {} as any;

		await service.saveAccountSettings(settings as any);

		expect((model.account as any).settings).equal(settings);
	});

	it('does not update account settings field if account is empty', async () => {
		const settings = { foo: 'bar' };
		model.account = undefined as any;

		await service.saveAccountSettings(settings as any);

		expect(model.account).undefined;
	});

	it('saves settings to model', async () => {
		const settings = { foo: 'bar' };

		await service.saveAccountSettings(settings as any);

		assert.calledWith(model.saveSettings, settings as any);
	});

	it('calls saving callback', async () => {
		const settings = { foo: 'bar' };
		const save = stub().returns(true);
		service.saving(save);

		await service.saveAccountSettings(settings as any);

		assert.calledOnce(save);
		assert.notCalled(model.saveSettings);
	});

	it('saves settings to model if saving callback returns false', async () => {
		const settings = { foo: 'bar' };
		const save = stub().returns(false);
		service.saving(save);

		await service.saveAccountSettings(settings as any);

		assert.calledOnce(save);
		assert.calledWith(model.saveSettings, settings as any);
	});

	it('saves current browser settings', () => {
		const settings = { foo: 'bar' };
		service.browser = settings as any;

		service.saveBrowserSettings();

		assert.calledWith(storage.setJSON, 'browser-settings', settings);
	});

	it('saves given browser settings', () => {
		const settings = { foo: 'bar' };

		service.saveBrowserSettings(settings as any);

		expect(service.browser).equal(settings);
		assert.calledWith(storage.setJSON, 'browser-settings', settings);
	});
});
