import { ponyColliders } from '../../../common/colliders';
import { PONY_TYPE } from '../../../common/constants';
import { isPonyFallen } from '../../../common/entityUtils';
import { placementFootprint } from '../../../common/elevation';
import { lanternOnWall, window1, woodenWalls } from '../../../common/entities';
import { Entity, Point, TileType } from '../../../common/interfaces';
import { toScreenX, toScreenY } from '../../../common/positionUtils';
import { obstruction } from '../../../common/trace';
import { WallController } from '../../../server/controllers/wallController';
import { liveClearance } from '../../../server/placement';
import { findEntitiesInBounds } from '../../../server/serverMap';
import type { ServerMap } from '../../../server/serverInterfaces';
import type { World } from '../../../server/world';
import { barricade, doorway, gates, Side, store } from '../shared/district';

type Edge = { x: number; y: number; type: TileType; };
interface Block { edges: Edge[]; hits: number; }

// Match the expanded ground pixels in generateRegionCollider. A nearby wall behind a rock is out of reach.
function covers(wall: Entity, hit: Point) {
	const dx = toScreenX(hit.x) - toScreenX(wall.x), dy = toScreenY(hit.y) - toScreenY(wall.y);
	return wall.colliders!.some(c => ponyColliders.some(p => {
		const x = dx - c.x - p.x, y = dy - c.y - p.y;
		return x >= 0 && y >= 0 && x < c.w + p.w && y < c.h + p.h;
	}));
}

export class Defenses {
	private walls: WallController;
	private blocks = new Set<Block>();
	revision = 0;

	constructor(private world: World, private map: ServerMap) {
		this.walls = new WallController(world, map, woodenWalls);
		this.walls.top = store.top;
		map.controllers.push(this.walls);
	}

	wall(x: number, y: number, type: TileType) {
		this.walls.setWall(x, y, type, { material: 4, color: 1, height: 0, season: 0 });
		this.blocks.add({ edges: [{ x, y, type }], hits: 3 });
	}

	check(side: Side): string {
		const gate = gates[side];
		for (const { x, y, type } of doorway(side)) {
			if (!this.walls.canEdit(x, y, type) || this.walls.hasWall(x, y, type)) return 'Already barricaded.';
			const wall = gate.horizontal ? woodenWalls.wallHShort(x + .5, y + .125) : woodenWalls.wallVShort(x, y + .5);
			const area = liveClearance(placementFootprint(wall));
			if (findEntitiesInBounds(this.map, area).some(e => e.type === PONY_TYPE && !isPonyFallen(e))) return 'Move clear of the doorway.';
		}
		const at = (delta: number) => gate.horizontal ? { x: gate.x + delta, y: gate.y } : { x: gate.x, y: gate.y + delta };
		return obstruction(this.map, at(-.5), at(.5)) ? 'The entrance is blocked.' : '';
	}

	barricade(side: Side): string | undefined {
		const refused = this.check(side);
		if (refused) return refused;
		const edges = doorway(side);
		for (const { x, y, type } of edges) this.walls.setWall(x, y, type, barricade);
		this.blocks.add({ edges, hits: 5 });
		this.revision++;
		return undefined;
	}

	strike(hit: Point) {
		for (const block of this.blocks) {
			if (!block.edges.some(({ x, y, type }) => {
				const wall = this.walls.entityAt(x, y, type);
				return wall && covers(wall, hit);
			})) continue;
			if (--block.hits === 0) {
				for (const { x, y, type } of block.edges) {
					this.walls.setWall(x, y, type, undefined);
					if (type === TileType.WallH && y === this.walls.top) {
						const fixtures = findEntitiesInBounds(this.map, { x: x - .1, y, w: 1.2, h: .3 });
						for (const e of fixtures) if (e.type === window1.type || e.type === lanternOnWall.type) this.world.removeEntity(e, this.map);
					}
				}
				this.blocks.delete(block);
				this.revision++;
			}
			return true;
		}
		return false;
	}
}
