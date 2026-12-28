import { escape } from 'lodash';
import { Sprite } from '../graphics/interfaces';
import { canvasToSource } from './canvasUtils';
import { drawCanvas } from '../graphics/contextSpriteBatch';
import { WHITE } from '../common/colors';
import { normalSpriteSheet } from '../generated/sprites';
import { Emoji, emojis } from '../common/emoji';
import { includes } from '../common/utils';

export function findEmoji(name: string): Emoji | undefined {
	return emojis.find(e => name === e.symbol || includes(e.names, name));
}

const emojiImages = new Map<Sprite, string>();
const emojiImagePromises = new Map<Sprite, Promise<string>>();

export function getEmojiImageAsync(sprite: Sprite, callback: (str: string) => void) {
	const src = emojiImages.get(sprite);

	if (src) {
		callback(src);
		return;
	}

	const promise = emojiImagePromises.get(sprite);

	if (promise) {
		promise.then(callback);
		return;
	}

	const width = sprite.w + sprite.ox;
	// const height = sprite.h + sprite.oy;
	const canvas = drawCanvas(width, 10, normalSpriteSheet, undefined, batch => batch.drawSprite(sprite, WHITE, 0, 0));
	const newPromise = canvasToSource(canvas);
	emojiImagePromises.set(sprite, newPromise);

	newPromise
		.then(src => {
			emojiImages.set(sprite, src);
			emojiImagePromises.delete(sprite);
			return src;
		})
		.then(callback);
}

const emojisRegex = new RegExp(`(${[
	...emojis.map(e => e.symbol),
	'♈', '♉', '♊', '♋', '♌', '♍', '♎', '♏', '♐', '♑', '♒', '♓', '⛎',
].join('|')})`, 'g');

export function splitEmojis(text: string) {
	return text.split(emojisRegex);
}

export function hasEmojis(text: string) {
	return emojisRegex.test(text);
}

export function nameToHTML(name: string) {
	return escape(name);
}

export interface AutocompleteState {
	lastEmoji?: string;
}

const names = emojis.map(e => `:${e.names[0]}:`).sort();

export function autocompleteMesssage(message: string, shift: boolean, state: AutocompleteState): string {
	return message.replace(/:[a-z0-9_]+:?$/, match => {
		state.lastEmoji = state.lastEmoji || match;
		const matches = names.filter(e => e.indexOf(state.lastEmoji!) === 0);
		const index = matches.indexOf(match);
		const offset = index === -1 ? 0 : (index + matches.length + (shift ? -1 : 1)) % matches.length;
		return matches[offset] || match;
	});
}
