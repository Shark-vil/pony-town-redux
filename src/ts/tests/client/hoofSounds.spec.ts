import '../lib';
import { expect } from 'chai';
import { floorId } from '../../common/buildMaterials';
import { MapType, Season, TileType } from '../../common/interfaces';
import { Pony } from '../../client/interfaces';
import { hoofContact, hoofSurface } from '../../client/hoofSounds';
import { createAnimator, getAnimationFrame, setAnimatorState, updateAnimator } from '../../client/animator';
import { flyingDown, flyingToSwimming, flyingToTrotting, standing, swimming, trotting } from '../../client/ponyStates';

describe('Hoof sounds', () => {
	function movingPony() {
		const animator = createAnimator();
		setAnimatorState(animator, trotting);
		return { animator, vx: 2, vy: 0, ponyState: { animationFrame: 0 } } as Pony;
	}

	for (const fps of [30, 60, 144]) {
		it(`plays one hit per diagonal pair across speed changes at ${fps} Hz`, () => {
			const pony = movingPony();
			const frames: number[] = [];
			for (let i = 0; i < fps * 2; i++) {
				const previous = pony.ponyState.animationFrame;
				if (i === fps) pony.vx = 4;
				updateAnimator(pony.animator, 1 / fps);
				pony.ponyState.animationFrame = getAnimationFrame(pony.animator);
				if (hoofContact(pony, trotting, previous)) frames.push(pony.ponyState.animationFrame);
			}
			expect(frames).deep.equal([7, 15, 7, 15, 7, 15]);
		});
	}

	it('handles skipped frames and suppresses duplicates, spawn and stopping', () => {
		const pony = movingPony();
		pony.ponyState.animationFrame = 8;
		expect(hoofContact(pony, trotting, 6)).equal('step');
		expect(hoofContact(pony, undefined, 0)).undefined;
		pony.ponyState.animationFrame = 1;
		expect(hoofContact(pony, trotting, 14)).equal('step');
		expect(hoofContact(pony, trotting, 15)).undefined;
		pony.vx = 0;
		expect(hoofContact(pony, trotting, 14)).undefined;
	});

	it('lands once while moving, hovering or descending into water', () => {
		const pony = movingPony();
		pony.animator.state = flyingToTrotting;
		pony.ponyState.animationFrame = 7;
		expect(hoofContact(pony, flyingToTrotting, 6)).equal('land');
		pony.animator.state = trotting;
		expect(hoofContact(pony, flyingToTrotting, 8)).undefined;
		pony.animator.state = standing;
		expect(hoofContact(pony, flyingDown, 6)).equal('land');
		pony.animator.state = flyingToSwimming;
		pony.ponyState.animationFrame = 4;
		expect(hoofContact(pony, flyingToSwimming, 3)).equal('splash');
		pony.animator.state = swimming;
		expect(hoofContact(pony, flyingToSwimming, 6)).undefined;
	});

	it('follows colored floors, seasonal grass and frozen island water', () => {
		const surface = (tile: TileType) => hoofSurface(tile, MapType.Island, Season.Winter);
		expect(surface(floorId(TileType.TiledWood, 1))).equal('squeakywood');
		expect(surface(floorId(TileType.Stone2, 1))).equal('concrete');
		expect(surface(TileType.Dirt)).equal('dirt');
		expect(surface(TileType.Grass)).equal('snow');
		expect(surface(TileType.Water)).undefined;
		expect(surface(TileType.Sand)).undefined;
		expect(hoofSurface(TileType.Grass, MapType.None, Season.Spring)).equal('grass');
		expect(hoofSurface(TileType.WalkableWater, MapType.None, Season.Spring)).equal('water');
	});
});
