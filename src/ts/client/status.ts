import { faCircle, faComment, faMasksTheater, faMoon, faMinusCircle } from './icons';
import { PlayerStatus } from '../common/interfaces';

export const playerStatuses = [
	{ id: PlayerStatus.Online, name: 'Online', icon: faCircle, text: 'var(--ui-success)', color: '#42ad42' },
	{ id: PlayerStatus.Chat, name: 'Looking for chat', icon: faComment, text: 'var(--ui-focus)', color: '#4298df' },
	{ id: PlayerStatus.Roleplay, name: 'Looking for roleplay', icon: faMasksTheater, text: 'var(--ui-focus)', color: '#4298df' },
	{ id: PlayerStatus.Away, name: 'Away', icon: faMoon, text: 'var(--ui-link)', color: '#f29b15' },
	{ id: PlayerStatus.Busy, name: 'Busy', icon: faMinusCircle, text: 'var(--ui-danger)', color: '#ef4848' },
];
