import { collider, mixColliderRect, mixColliders } from '../../../common/colliders';
import { CreateEntityMethod, EntityFlags, MixinEntity } from '../../../common/interfaces';

const ground = EntityFlags.Decal | EntityFlags.StaticY;
const detail: MixinEntity = base => { base.flags |= ground; };
const floor: MixinEntity = base => {
	base.flags |= ground;
	base.order = -3;
};
const platform = mixColliders({ ...collider(-63, -87, 126, 87, true, true), playersOnly: true, conceals: true });

// These keys and their registration order predate the district artwork. They are part of the shared entity table.
export const cityKeys = {
	grocer: 'survival:tower',
	apothecary: 'survival:hotel',
	tunnelWest: 'survival:tunnelWest',
	tunnelEast: 'survival:tunnelEast',
	shelf: 'survival:marketWest',
	shopSign: 'survival:marketSign',
	bin: 'survival:marketEast',
	rug: 'survival:tiles',
	crack: 'survival:asphalt',
	parapet: 'survival:curb',
	railBreak: 'survival:line',
	till: 'survival:register',
	tram: 'survival:sedan',
	cart: 'survival:van',
	streetlamp: 'survival:light',
	sandbags: 'survival:barrier',
	rubble: 'survival:litter',
	passage: 'survival:passage',
	poster: 'survival:poster',
	clock: 'survival:clock',
	ruin: 'survival:ruin',
	memorial: 'survival:memorial',
};

export function registerCity(register: (key: string, ...mixins: MixinEntity[]) => CreateEntityMethod) {
	return {
		grocer: register(cityKeys.grocer, mixColliderRect(-73, -43, 146, 42)),
		apothecary: register(cityKeys.apothecary, mixColliderRect(-68, -43, 136, 42)),
		tunnelWest: register(cityKeys.tunnelWest, platform),
		tunnelEast: register(cityKeys.tunnelEast, platform),
		shelf: register(cityKeys.shelf, mixColliderRect(-31, -14, 62, 15)),
		shopSign: register(cityKeys.shopSign),
		bin: register(cityKeys.bin, mixColliderRect(-11, -32, 23, 42)),
		rug: register(cityKeys.rug, floor),
		crack: register(cityKeys.crack, floor),
		parapet: register(cityKeys.parapet, mixColliderRect(-31, -5, 62, 6)),
		railBreak: register(cityKeys.railBreak, detail),
		till: register(cityKeys.till, mixColliderRect(-21, -17, 42, 18)),
		tram: register(cityKeys.tram, mixColliderRect(-58, -24, 117, 25)),
		cart: register(cityKeys.cart, mixColliderRect(-38, -15, 59, 15)),
		streetlamp: register(cityKeys.streetlamp, mixColliderRect(-7, -6, 14, 7)),
		sandbags: register(cityKeys.sandbags, mixColliderRect(-29, -8, 58, 8)),
		rubble: register(cityKeys.rubble, detail),
		passage: register(cityKeys.passage, floor),
		poster: register(cityKeys.poster, mixColliderRect(-30, -6, 60, 6)),
		clock: register(cityKeys.clock, mixColliderRect(-72, -41, 144, 42)),
		ruin: register(cityKeys.ruin, mixColliderRect(-64, -36, 128, 40)),
		memorial: register(cityKeys.memorial, mixColliderRect(-30, -14, 60, 15)),
		cordon: register('collider-survival-cordon', mixColliders({ ...collider(-16, -12, 32, 24, true, true), playersOnly: true })),
	};
}
