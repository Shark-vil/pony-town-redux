import '../lib';
import { expect } from 'chai';
import { commandSuggestions } from '../../client/commandSuggestions';
import { MapType, PartyPermission } from '../../common/interfaces';

describe('chat command suggestions', () => {
	const game: any = {
		chatCommands: { value: ['roll', 'rand', 'random', 'reply', 'w', 'toys', 'swap', 'p', 'joinparty', 'savehouse', 'resetmap', 'loadmap'] },
		map: { entities: [], type: MapType.Island },
		player: { id: 1 }, playerId: 1,
		model: { ponies: [{ name: 'Blue Sky' }], friends: [
			{ actualName: 'Birch Leaf', online: true, entityId: 2 },
			{ actualName: 'Birch Tree', online: false, entityId: 3 },
		] },
	};
	const texts = (message: string) => commandSuggestions(game, message)!.options.map(o => o.text);

	it('filters aliases and suppresses hints for unauthorized commands', () => {
		expect(texts('/RA')).eql(['/rand ', '/random ']);
		expect(texts('/')).not.include('/reply ');
		for (const input of ['hello', '//', '/collect ', '/tp to ', '/unknown']) {
			expect(commandSuggestions(game, input)).undefined;
		}
		expect(commandSuggestions(game, '/roll ')!.hint).contain('min-max');
		expect(texts('/toys l')).eql(['/toys list']);
	});

	it('keeps multiword character names and only suggests known online recipients', () => {
		expect(texts('/swap blue s')).eql(['/swap Blue Sky']);
		expect(texts('/w B')).eql(['/w Birch Leaf ']);
		expect(commandSuggestions(game, '/w Birch Leaf hi')).undefined;
	});

	it('limits map aliases for guests and updates party commands', () => {
		const party = { leaderId: 2, members: [{ id: 1 }], details: { permissions: { 1: PartyPermission.Save } } };
		const menu = commandSuggestions({ ...game, party }, '/')!;
		const names = menu.options.map(o => o.label);
		expect(names).include.members(['/p', '/savehouse']);
		for (const name of ['/joinparty', '/loadmap', '/resetmap']) expect(names).not.include(name);
	});

	it('completes later arguments and preserves the command and preceding values', () => {
		const staff = { ...game, chatCommands: { value: ['collect', 'tp', 'time'] } };
		const values = (text: string) => commandSuggestions(staff, text)!.options.map(o => o.text);
		expect(values('/collect gift c')).eql(['/collect gift clear']);
		expect(values('/collect 10  eg')).eql(['/collect 10  egg']);
		expect(values('/time 14:30 st')).eql(['/time 14:30 stop']);
		expect(values('/tp t')).eql(['/tp to ']);
		expect(commandSuggestions(staff, '/tp to ')!.hint).contain('account name');
		const teleport = commandSuggestions(staff, '/TP here  Blue S', ['Blue Sky', 'Bluebell'])!;
		expect(teleport.teleportPrefix).equal('Blue S');
		expect(teleport.options.map(o => o.text)).eql(['/TP here  Blue Sky']);
	});
});
