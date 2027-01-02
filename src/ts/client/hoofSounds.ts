import { floorFinishes } from '../common/buildMaterials';
import { PONY_SPEED_WALK } from '../common/constants';
import { isFriend, isHidden, isIgnored, isMoving, isPonyFlying } from '../common/entityUtils';
import { MapType, Season, TileType } from '../common/interfaces';
import { containsPoint, distance } from '../common/utils';
import { getTile } from '../common/worldMap';
import { DEFAULT_PLAYER_SOUND_VOLUME } from './constants';
import type { PonyTownGame } from './game';
import type { BrowserSettings, PartyInfo, Pony, WorldMap } from './interfaces';
import { isPonyInParty } from './partyUtils';
import {
	flyingDown, flyingToSwimming, flyingToTrotting, standing, swimming, swimmingToTrotting, trotting, trottingToSwimming,
} from './ponyStates';

export type Contact = 'step' | 'land' | 'splash' | 'swim';
const radius = 8;

export function hoofMix(player: Pony, pony: Pony, audience: BrowserSettings['playerSoundAudience'], party?: PartyInfo, npc = false) {
	if (pony === player) return { gain: 1, pan: 0, remote: false };
	if (pony.fake || isHidden(pony) || isIgnored(pony)) return undefined;
	const range = distance(player, pony);
	if (range >= radius) return undefined;
	if (!npc && audience !== 'everyone' && !(audience === 'friends' && (isFriend(pony) || isPonyInParty(party, pony, false)))) {
		return undefined;
	}
	return { gain: .55 * (1 - range / radius) ** 2, pan: (pony.x - player.x) / radius, remote: true };
}

export function hoofContact(pony: Pony, before: Pony['animator']['state'], previous: number): Contact | undefined {
	const { state } = pony.animator;
	const frame = pony.ponyState.animationFrame;
	if (!before || isPonyFlying(pony)) return;
	if (before === flyingDown && state === standing) return 'land';
	if (before === flyingToTrotting && previous < 7 && (state === trotting || frame >= 7)) return 'land';
	if (before === flyingToSwimming && previous < 4 && (state === swimming || frame >= 4)) return 'splash';
	if (state !== before) {
		if (state === trottingToSwimming || state === swimmingToTrotting) return 'splash';
		return;
	}
	if (!isMoving(pony) || previous === frame) return;
	if (state === swimming && frame === 0) return 'swim';
	if (state !== trotting || pony.swimming) return;
	// Each diagonal hoof pair first reaches the standing baseline on frame 7 or 15.
	const crossed = (previous < 7 && frame >= 7) || (previous < 15 && (frame === 15 || frame < previous));
	return crossed ? 'step' : undefined;
}

export function hoofSurface(tile: TileType, map: MapType, season: Season) {
	switch (floorFinishes[tile]?.type ?? tile) {
		case TileType.Grass: return map === MapType.Cave ? 'concrete' : season === Season.Winter ? 'snow' : 'grass';
		case TileType.SnowOnIce: return 'snow';
		case TileType.Water:
		case TileType.WalkableWater: return map === MapType.Island && season === Season.Winter ? undefined : 'water';
		case TileType.Wood:
		case TileType.TiledWood:
		case TileType.Boat: return 'squeakywood';
		case TileType.Stone:
		case TileType.Stone2:
		case TileType.Tile:
		case TileType.BorderedBrick: return 'concrete';
		case TileType.ElevatedDirt:
		case TileType.Dirt: return 'dirt';
		default: return undefined;
	}
}

export function hoofContactTile(map: WorldMap, x: number, y: number, contact: Contact) {
	if (contact === 'splash' || contact === 'swim') return TileType.Water;
	const tile = getTile(map, x, y);
	if ((tile === TileType.WalkableWater || tile === TileType.WalkableIce) &&
		map.woodenDecks?.some(deck => containsPoint(0, 0, deck, Math.floor(x) + .5, Math.floor(y) + .5))) return TileType.Wood;
	return tile;
}

export function playHoofContact(game: PonyTownGame, pony: Pony, contact: Contact, npc = false) {
	if (!game.player) return;
	const mix = hoofMix(game.player, pony, game.settings.browser.playerSoundAudience, game.party, npc);
	if (!mix) return;
	const { map, surfaceSeason } = game;
	const tile = hoofContactTile(map, pony.x, pony.y, contact);
	const surface = hoofSurface(tile, map.type, surfaceSeason);
	if (!surface) return;
	const volume = game.settings.browser.playerSoundVolume ?? DEFAULT_PLAYER_SOUND_VOLUME;
	if (!Number.isFinite(volume) || volume <= 0) return;
	const running = Math.max(Math.abs(pony.vx), Math.abs(pony.vy)) > PONY_SPEED_WALK;
	const level = contact === 'swim' ? .35 : contact === 'land' ? 1 : running ? .8 : .55;
	mix.gain *= level * Math.min(100, volume) / 100;
	game.audio.hooves.play(surface, contact, running, mix, map.type);
}
