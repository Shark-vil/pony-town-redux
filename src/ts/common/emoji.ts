export interface Emoji {
	names: string[];
	symbol: string;
}

export const emojis: Emoji[] = [
	// faces
	['🙂', 'face', 'tiny', 'tinyface', 'slight_smile'],
	['😵', 'derp', 'dizzy_face'],
	['😠', 'angry'],
	['😐', 'neutral', 'neutral_face'],
	['😑', 'expressionless'],
	['😆', 'laughing'],
	['😍', 'heart_eyes'],
	['😟', 'worried'],
	['🤔', 'thinking'],
	['🙃', 'upside_down'],
	['😈', 'evil', 'smiling_imp'],
	['👿', 'imp', 'angry_evil'],
	['👃', 'nose', 'c'],

	// cat faces
	['🐱', 'cat'],
	['😺', 'smiley_cat'],
	['😸', 'smile_cat'],
	['😹', 'joy_cat'],
	['😻', 'heart_eyes_cat'],
	['😼', 'smirk_cat'],
	['😽', 'kissing_cat'],
	['🙀', 'scream_cat'],
	['😿', 'cryingcat', 'crying_cat_face'],
	['😾', 'pouting_cat'],

	// hearts
	['❤', 'heart'],
	['💙', 'blue_heart', 'meno'],
	['💚', 'green_heart', 'chira'],
	['💛', 'yellow_heart'],
	['💜', 'purple_heart'],
	['🖤', 'black_heart', 'shino'],
	['💔', 'broken_heart'],
	['💖', 'sparkling_heart'],
	['💗', 'heartpulse'],
	['💕', 'two_hearts'],

	// food / objects
	['🥌', 'rock', 'stone'],
	['🍕', 'pizza'],
	['🍎', 'apple'],
	['🍏', 'gapple', 'green_apple'],
	['🍊', 'orange', 'tangerine'],
	['🍐', 'pear'],
	['🥭', 'mango'],
	['🥕', 'carrot'],
	['🍇', 'grapes'],
	['🍌', 'banana'],
	['⛏', 'pick'],
	['🥚', 'egg'],
	['💮', 'flower', 'white_flower'],
	['🌸', 'cherry_blossom'],
	['🍬', 'candy'],
	['🍡', 'candy_cane'],
	['🍭', 'lollipop'],
	['⭐', 'star'],
	['🌟', 'star2'],
	['🌠', 'shooting_star'],
	['⚡', 'zap'],
	['❄', 'snow', 'snowflake'],
	['⛄', 'snowpony', 'snowman'],
	['🏀', 'pumpkin'],
	['🎃', 'jacko', 'jack_o_lantern'],
	['🌲', 'evergreen_tree', 'pinetree'],
	['🎄', 'christmas_tree'],
	['🕯', 'candle'],
	['🎅', 'santa_hat', 'santa_claus'],
	['💐', 'holly'],
	['🌿', 'mistletoe'],
	['🎲', 'die', 'dice', 'game_die'],
	['✨', 'sparkles'],
	['🎁', 'gift', 'present'],
	['🔥', 'fire'],
	['🎵', 'musical_note'],
	['🎶', 'notes'],
	['🌈', 'rainbow'],
	['🐾', 'feet', 'paw', 'paws'],
	['👑', 'crown'],
	['💎', 'gem'],
	['☘', 'shamrock', 'clover'],
	['🍀', 'four_leaf_clover'],
	['🍪', 'cookie'],

	// animals
	['🦋', 'butterfly'],
	['🦇', 'bat'],
	['🕷', 'spider'],
	['👻', 'ghost'],
	['🐈', 'cat2'],

	// other
	['™', 'tm'],
	['♂', 'male'],
	['♀', 'female'],
	['⚧', 'trans', 'transgender'],

	// zodiac
	['♈', 'aries'],
	['♉', 'taurus'],
	['♊', 'gemini'],
	['♋', 'cancer'],
	['♌', 'leo'],
	['♍', 'virgo'],
	['♎', 'libra'],
	['♏', 'scorpio'],
	['♐', 'sagittarius'],
	['♑', 'capricorn'],
	['♒', 'aquarius'],
	['♓', 'pisces'],
	['⛎', 'ophiuchus'],
].map(createEmoji);

const emojiMap = new Map<string, string>();
emojis.forEach(e => e.names.forEach(name => emojiMap.set(`:${name}:`, e.symbol)));

export function replaceEmojis(text: string | undefined): string {
	return (text || '').replace(/:[a-z0-9_]+:/ig, match => emojiMap.get(match) || match);
}

function createEmoji([symbol, ...names]: string[]): Emoji {
	return { symbol, names: [...names, ...names.filter(n => /_/.test(n)).map(n => n.replace(/_/g, ''))] };
}
