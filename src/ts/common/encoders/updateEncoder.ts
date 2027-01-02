import {
	BinaryWriter, writeInt16, writeUint32, writeUint16, writeUint8, writeObject, writeUint8Array, writeLength
} from 'ag-sockets/dist/packet/binaryWriter';
import { Action, Entity, EntityOrPonyOptions, EntityPlayerState, TileUpdate, UpdateFlags } from '../interfaces';
import { tileWidth, tileHeight, MAX_VELOCITY } from '../constants';

// Read the wire fields in place to avoid allocating a copy for every update.
interface UpdateSource extends Pick<Entity, 'id' | 'state' | 'options' | 'type' | 'crc'> {
	nameBad?: boolean;
	encodedName?: Uint8Array;
	encryptedInfoSafe?: Uint8Array;
}

function writeVelocity(writer: BinaryWriter, value: number) {
	if (value >= MAX_VELOCITY || value <= -MAX_VELOCITY) {
		throw new Error(`Exceeded max velocity (${value})`);
	}

	writeInt16(writer, (value * 0x8000) / MAX_VELOCITY);
}

function writeCoordX(writer: BinaryWriter, value: number) {
	writeInt16(writer, (value * tileWidth) | 0);
}

function writeCoordY(writer: BinaryWriter, value: number) {
	writeInt16(writer, (value * tileHeight) | 0);
}

/** Start the region packet with its column and row. */
export function writeRegionHeader(writer: BinaryWriter, x: number, y: number) {
	writeUint16(writer, x);
	writeUint16(writer, y);
}

/** Write one entity change using the selected update fields. */
export function writeOneUpdate(
	writer: BinaryWriter, entity: UpdateSource, flags: UpdateFlags, x: number, y: number, vx: number, vy: number,
	options: EntityOrPonyOptions | undefined, action: Action, playerState: EntityPlayerState
) {
	if ((flags & UpdateFlags.Position) !== 0) {
		flags |= UpdateFlags.State;

		if (vx || vy) {
			flags |= UpdateFlags.Velocity;
		}
	}

	if ((flags & UpdateFlags.Name) !== 0 && entity.nameBad === true) {
		flags |= UpdateFlags.NameBad;
	}

	writeUint16(writer, flags);
	writeUint32(writer, entity.id);

	if ((flags & UpdateFlags.Position) !== 0) {
		writeCoordX(writer, x);
		writeCoordY(writer, y);
	}

	if ((flags & UpdateFlags.Velocity) !== 0) {
		writeVelocity(writer, vx);
		writeVelocity(writer, vy);
	}

	if ((flags & UpdateFlags.State) !== 0) {
		writeUint8(writer, entity.state);
	}

	if ((flags & UpdateFlags.Expression) !== 0) {
		writeUint32(writer, entity.options!.expr!);
	}

	if ((flags & UpdateFlags.Type) !== 0) {
		writeUint16(writer, entity.type);
	}

	if ((flags & UpdateFlags.Options) !== 0) {
		writeObject(writer, options);
	}

	if ((flags & UpdateFlags.Info) !== 0) {
		writeUint16(writer, entity.crc!);
		writeUint8Array(writer, entity.encryptedInfoSafe!);
	}

	if ((flags & UpdateFlags.Action) !== 0) {
		writeUint8(writer, action);
	}

	if ((flags & UpdateFlags.Name) !== 0) {
		writeUint8Array(writer, entity.encodedName!);
	}

	if ((flags & UpdateFlags.PlayerState) !== 0) {
		writeUint8(writer, playerState);
	}
}

/** End the entity stream and write removals, tile changes and optional tile data. */
export function writeRegionEnd(
	writer: BinaryWriter, tileData: Uint8Array | null,
	delta?: { entityRemoves: number[]; tileUpdates: TileUpdate[]; }
) {
	writeUint16(writer, 0); // end of entities

	if (delta) {
		const { entityRemoves, tileUpdates } = delta;
		writeLength(writer, entityRemoves.length);

		for (const remove of entityRemoves) {
			writeUint32(writer, remove);
		}

		writeLength(writer, tileUpdates.length);

		for (const { x, y, type: tile } of tileUpdates) {
			writeUint8(writer, x);
			writeUint8(writer, y);
			writeUint8(writer, tile);
		}
	} else {
		writeLength(writer, 0); // removes
		writeLength(writer, 0); // tile updates
	}

	writeUint8Array(writer, tileData);
}
