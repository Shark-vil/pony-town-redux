import '../lib';
import { expect } from 'chai';
import { floorId } from '../../common/buildMaterials';
import { EntityPlayerState, MapType, Season, TileType } from '../../common/interfaces';
import { BodyAnimationFrame, Pony } from '../../client/interfaces';
import { backLegs, frontLegs } from '../../generated/sprites';
import { stand, trot } from '../../client/ponyAnimations';
import { hoofContact, hoofMix, hoofSurface } from '../../client/hoofSounds';
import { createAnimator, getAnimationFrame, setAnimatorState, updateAnimator } from '../../client/animator';
import { flyingDown, flyingToSwimming, flyingToTrotting, standing, swimming, trotting } from '../../client/ponyStates';

describe('Hoof sounds', () => {
	function movingPony() {
		const animator = createAnimator();
		setAnimatorState(animator, trotting);
		return { animator, vx: 2, vy: 0, ponyState: { animationFrame: 0 } } as Pony;
	}

	it('marks the first grounded frame of each diagonal pair in the sprite sheet', () => {
		const pony = movingPony();
		function feet(frame: BodyAnimationFrame) {
			const front = frontLegs[frame.frontLeg]![0]![0].color;
			const back = backLegs[frame.backLeg]![0]![0].color;
			return [
				front.oy + front.h + frame.bodyY + frame.frontLegY,
				back.oy + back.h + frame.bodyY + frame.backLegY,
			];
		}
		const ground = feet(stand.frames[0]);
		trot.frames.forEach((frame, index) => {
			const previous = (index + trot.frames.length - 1) % trot.frames.length;
			const before = feet(trot.frames[previous]);
			const touches = feet(frame).some((y, leg) => before[leg] < ground[leg] && y === ground[leg]);
			pony.ponyState.animationFrame = index;
			expect(hoofContact(pony, trotting, previous) === 'step', `frame ${index}`).equal(touches);
		});
	});

	it('keeps self audible and excludes pending invitations, hidden and ignored players', () => {
		const player = { x: 40, y: 28 } as Pony;
		const pony = { id: 2, x: 44, y: 28 } as Pony;
		const member = { id: 2, pony, self: false, leader: false, pending: true, offline: false };
		const party = { leaderId: 1, members: [member] };
		expect(hoofMix(player, player, 'friends')).deep.equal({ gain: 1, pan: 0, remote: false });
		expect(hoofMix(player, pony, undefined)).undefined;
		expect(hoofMix(player, pony, 'friends', party)).undefined;
		member.pending = false;
		expect(hoofMix(player, pony, 'friends', party)).include({ gain: .1375, pan: .5 });
		pony.playerState = EntityPlayerState.Friend;
		expect(hoofMix(player, pony, 'friends')).not.undefined;
		expect(hoofMix(player, pony, 'self')).undefined;
		for (const flag of [EntityPlayerState.Hidden, EntityPlayerState.Ignored]) {
			pony.playerState = flag;
			expect(hoofMix(player, pony, 'everyone')).undefined;
		}
	});

	it('attenuates from the local pony and cuts off at eight tiles in any direction', () => {
		const player = { x: 30, y: 20 } as Pony;
		const pony = { x: 28, y: 20 } as Pony;
		const near = hoofMix(player, pony, 'everyone')!;
		expect(near.pan).equal(-.25);
		player.y += 4;
		expect(hoofMix(player, pony, 'everyone')!.gain).lessThan(near.gain);
		player.y += 4;
		expect(hoofMix(player, pony, 'everyone')).undefined;
		player.x = pony.x;
		expect(hoofMix(player, pony, 'everyone')).undefined;
	});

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
