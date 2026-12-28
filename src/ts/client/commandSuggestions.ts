import { canFly, canMagic } from '../common/characterRules';
import { MapType, PartyPermission } from '../common/interfaces';
import { SAY_MAX_LENGTH } from '../common/constants';
import { PonyTownGame } from './game';
import { findMatchingEntityNames } from './handlers';
import { canParty, isInParty, isPartyLeader } from './partyUtils';

export interface CommandOption {
	label: string;
	hint: string;
	text: string;
}

export interface CommandMenu {
	options: CommandOption[];
	hint: string;
	teleportPrefix?: string;
}

function available(game: PonyTownGame, name: string) {
	const managesMap = game.map.useOwnMap || !game.party || isPartyLeader(game);
	switch (name) {
		case 'p': case 'party': return isInParty(game);
		case 'joinparty': return !isInParty(game);
		case 'r': case 'reply': return !!game.lastWhisperFrom;
		case 'savehouse': case 'savemap': return managesMap || canParty(game, PartyPermission.Save);
		case 'loadhouse': case 'loadmap': return managesMap || canParty(game, PartyPermission.Load);
		case 'lockhouse': case 'lockmap': case 'unlockhouse': case 'unlockmap':
			return managesMap || canParty(game, PartyPermission.Lock);
		case 'resethouse': case 'resetmap': case 'clearmap': return managesMap;
		case 'removetoolbox': case 'restoretoolbox': return managesMap && game.map.type === MapType.House;
		case 'fly': case 'magic': {
			const info = game.player && game.player.palettePonyInfo;
			return !!info && (name === 'fly' ? canFly(info) : canMagic(info));
		}
		default: return true;
	}
}

const kinds = ['gift', 'egg', 'clover', 'candy', 'toy'];
const expressionCommands = ['e', 'boop', ')', 'sleep', 'zzz', 'love', '<3', 'blush', 'cry'];
const messageCommands = ['s', 'say', 'p', 'party', 't', 'think', 'r', 'reply', 'ss', 's1', 's2', 's3', 's4',
	'm', 'a', 'announce', 'throwerror'];

function syntax(name: string): string {
	if (expressionCommands.includes(name)) return '[expression]';
	if (messageCommands.includes(name)) return '<message>';
	switch (name) {
		case 'shrug': return '[message]';
		case 'w': case 'whisper': return '<player> <message>';
		case 'joinparty': return '<invite code>';
		case 'swap': return '<character>';
		case 'roll': case 'rand': case 'random': return '[max or min-max]';
		case 'toys': case 'toylist': return '[list]';
		case 'goto': return '<map ID> [instance]';
		case 'tp': return '<location | x y | to player | here player | ?>';
		case 'speed': return '0 < speed ≤ 4 or reset';
		case 'time': return '<HH:MM [stop] | day | night>';
		case 'collect': return '<kind> <amount | clear>';
		case 'setplaytime': return '<seconds | reset>';
		case 'setcreated': return '<YYYY-MM-DD | reset>';
		case 'season': return '<season> [holiday]';
		case 'weather': return '<none | rain>';
		case 'savemapbin': case 'saveentities': return '<file name>';
		case 'hold': return '<item name>';
		case 'toy': return '<number>';
		case 'info': return '<entity ID>';
		default: return '';
	}
}

export function commandSuggestions(game: PonyTownGame, message: string, teleportTargets: string[] = []): CommandMenu | undefined {
	if (!message.startsWith('/')) return;
	const space = message.indexOf(' ');
	const name = message.slice(1, space < 0 ? message.length : space).toLowerCase();
	const names = game.chatCommands.value;
	if (!names.length) return;
	if (space < 0) {
		// /sit is handled entirely by handleActionCommand on the client.
		const options = [...names, 'sit'].filter(n => n.startsWith(name) && available(game, n)).sort()
			.map(n => {
				const hint = syntax(n);
				return { label: '/' + n, hint, text: '/' + n + (hint ? ' ' : '') };
			});
		return options.length ? { options, hint: '' } : undefined;
	}
	if (!names.includes(name) || !available(game, name)) return;
	const args = message.slice(space + 1).replace(/^\s+/, '');
	let hint = syntax(name);
	if (!hint || (args && (messageCommands.includes(name) || name === 'shrug'))) return;
	let term = args;
	let values: string[] = [];
	let more = false;
	let teleportPrefix: string | undefined;
	const [first, second] = args.split(/\s+/);
	if (name === 'w' || name === 'whisper') {
		values = findMatchingEntityNames(game, args);
		more = true;
		if (!values.length && args.includes(' ')) return;
	} else if (name === 'swap') {
		values = game.model.ponies.map(p => p.name);
	} else if (second !== undefined) {
		term = args.slice(first.length).replace(/^\s+/, '');
		switch (name) {
			case 'collect':
				if (/^(-?\d+|clear)$/i.test(first)) {
					hint = '<kind>';
					values = kinds;
				} else {
					hint = '<amount | clear>';
					values = ['clear'];
				}
				break;
			case 'tp':
				if (/^(to|here)$/i.test(first)) {
					hint = '<account name>';
					teleportPrefix = term.replace(/\s+/g, ' ');
					values = teleportTargets;
				}
				else if (/^\d+([.,]\d+)?$/.test(first)) hint = '<y>';
				else return;
				break;
			case 'goto': hint = '[instance]'; break;
			case 'time':
				if (/^\d{1,2}$/.test(first)) {
					hint = '<minutes (00–59)>';
					break;
				}
				if (!/^\d{1,2}:\d{2}$/.test(first)) return;
				hint = '[stop]';
				values = ['stop'];
				break;
			case 'season': hint = '[holiday]'; values = ['none', 'halloween', 'christmas', 'stpatricks', 'easter']; break;
			default: return;
		}
	} else {
		switch (name) {
			case 'toys': case 'toylist': values = ['list']; break;
			case 'collect': values = kinds; more = true; break;
			case 'time': values = ['day', 'night']; break;
			case 'tp': values = ['spawn', 'to', 'here', '?']; break;
			case 'speed': case 'setplaytime': case 'setcreated': values = ['reset']; break;
			case 'season': values = ['spring', 'summer', 'autumn', 'winter']; more = true; break;
			case 'weather': values = ['none', 'rain']; break;
			default:
				if (expressionCommands.includes(name)) values = [':)', ':D', ':(', ':P', 'XD', '^^'];
		}
	}
	const prefix = message.slice(0, message.length - term.length);
	const match = (teleportPrefix === undefined ? term : teleportPrefix).toLowerCase();
	const options = Array.from(new Set(values)).filter(v => v && v.toLowerCase().startsWith(match))
		.slice(0, 50).map(label => {
			const next = more || (name === 'tp' && (label === 'to' || label === 'here'));
			return { label, hint: '', text: prefix + label + (next ? ' ' : '') };
		}).filter(o => o.text.length <= SAY_MAX_LENGTH && o.text !== message);
	return { options, hint, teleportPrefix };
}
