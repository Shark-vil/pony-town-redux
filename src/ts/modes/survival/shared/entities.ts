import { collider, mixColliderRect, mixColliders } from '../../../common/colliders';
import { CreateEntityMethod, EntityFlags, MixinEntity } from '../../../common/interfaces';

const pavement: MixinEntity = base => {
	base.flags |= EntityFlags.Decal | EntityFlags.StaticY;
	base.order = -3;
};
const markings: MixinEntity = base => { base.flags |= EntityFlags.Decal | EntityFlags.StaticY; };
// The station roof hides the spawn. Only the outbound horde can cross the platform.
const platform = mixColliders({ ...collider(-64, -102, 128, 104, true, true), playersOnly: true });

export function registerCity(register: (key: string, ...mixins: MixinEntity[]) => CreateEntityMethod) {
	return {
		tower: register('survival:tower'),
		hotel: register('survival:hotel'),
		tunnelWest: register('survival:tunnelWest', platform),
		tunnelEast: register('survival:tunnelEast', platform),
		marketWest: register('survival:marketWest'),
		marketSign: register('survival:marketSign'),
		marketEast: register('survival:marketEast'),
		tiles: register('survival:tiles', pavement),
		asphalt: register('survival:asphalt', pavement),
		curb: register('survival:curb', markings),
		line: register('survival:line', markings),
		register: register('survival:register', mixColliderRect(-32, -14, 64, 15)),
		sedan: register('survival:sedan', mixColliderRect(-56, -23, 112, 23)),
		van: register('survival:van', mixColliderRect(-56, -23, 112, 23)),
		light: register('survival:light', mixColliderRect(-7, -6, 14, 7)),
		barrier: register('survival:barrier', mixColliderRect(-30, -5, 60, 6)),
		litter: register('survival:litter', markings),
	};
}
