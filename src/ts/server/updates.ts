import { BinaryWriter } from 'ag-sockets';
import { UpdateFlags, Action } from '../common/interfaces';
import { writeOneUpdate, writeRegionHeader, writeRegionEnd } from '../common/encoders/updateEncoder';
import { ServerEntity, IClient, ServerRegion, EntityUpdateBase } from './serverInterfaces';
import { getPlayerState, isEntityShadowed } from './playerVisibility';
import { getRegionTiles } from './serverRegion';
import { logger } from './consoleLogger';

function getOptionsOrUndefined(entity: ServerEntity) {
	return (entity.options !== undefined && Object.keys(entity.options).length > 0) ? entity.options : undefined;
}

/** Encode the entity snapshot for a specific viewer. */
export function writeOneEntity(writer: BinaryWriter, entity: ServerEntity, client: IClient) {
	const { x, y, vx, vy } = entity;
	const options = getOptionsOrUndefined(entity);
	const playerState = getPlayerState(client, entity);

	let flags = UpdateFlags.Position | UpdateFlags.State | UpdateFlags.Type;

	if (entity.encryptedInfoSafe !== undefined) {
		flags |= UpdateFlags.Info;
	}

	if (entity.encodedName !== undefined) {
		flags |= UpdateFlags.Name;
	}

	if (playerState !== 0) {
		flags |= UpdateFlags.PlayerState;
	}

	if (options !== undefined) {
		flags |= UpdateFlags.Options;
	}

	writeOneUpdate(writer, entity, flags, x, y, vx, vy, options, Action.None, playerState);
}

/** Encode only the fields selected by the update flags. */
export function writeEntityUpdate(writer: BinaryWriter, update: EntityUpdateBase) {
	const { entity, flags, x = 0, y = 0, vx = 0, vy = 0, options, action = 0, playerState = 0 } = update;

	if (DEVELOPMENT && flags === 0) {
		logger.error('Writing empty update');
	}

	writeOneUpdate(writer, entity, flags, x, y, vx, vy, options, action, playerState);
}

/** Write one region delta including removals and changed tiles. */
export function writeUpdate(writer: BinaryWriter, region: ServerRegion) {
	writeRegionHeader(writer, region.x, region.y);
	for (const update of region.entityUpdates) writeEntityUpdate(writer, update);
	writeRegionEnd(writer, null, region);
}

/** Write an initial region snapshot for a newly subscribed client. */
export function writeRegion(writer: BinaryWriter, region: ServerRegion, client: IClient) {
	writeRegionHeader(writer, region.x, region.y);

	for (const entity of region.entities) {
		if (!isEntityShadowed(entity) || entity === client.pony) {
			writeOneEntity(writer, entity, client);
		}
	}

	writeRegionEnd(writer, getRegionTiles(region));
}
