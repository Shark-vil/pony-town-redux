import { floorFinishes } from '../common/buildMaterials';
import { PONY_SPEED_WALK } from '../common/constants';
import { isMoving, isPonyFlying } from '../common/entityUtils';
import { MapType, Season, TileType } from '../common/interfaces';
import { getTile } from '../common/worldMap';
import { DEFAULT_PLAYER_SOUND_VOLUME } from './constants';
import type { PonyTownGame } from './game';
import type { Pony } from './interfaces';
import {
	flyingDown, flyingToSwimming, flyingToTrotting, standing, swimming, swimmingToTrotting, trotting, trottingToSwimming,
} from './ponyStates';

export type Contact = 'step' | 'land' | 'splash' | 'swim';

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

export function playHoofContact(game: PonyTownGame, pony: Pony, contact: Contact) {
	const { map, surfaceSeason } = game;
	const tile = contact === 'splash' || contact === 'swim' ? TileType.Water : getTile(map, pony.x, pony.y);
	const surface = hoofSurface(tile, map.type, surfaceSeason);
	if (!surface) return;
	const volume = game.settings.browser.playerSoundVolume ?? DEFAULT_PLAYER_SOUND_VOLUME;
	if (!Number.isFinite(volume) || volume <= 0) return;
	const running = Math.max(Math.abs(pony.vx), Math.abs(pony.vy)) > PONY_SPEED_WALK;
	const level = contact === 'swim' ? .35 : contact === 'land' ? 1 : running ? .8 : .55;
	game.audio.hooves.play(surface, contact, running, level * Math.min(100, volume) / 100);
}
