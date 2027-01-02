import { Method, getMethods } from 'ag-sockets/dist/method';
import { Bin } from 'ag-sockets/dist/interfaces';
import {
	PartyDetails, MapInfo, WorldState, PartyFlags, Action, NotificationFlags, LeaveReason, SayData,
	MapState, PonyData, FriendStatusData, BuildSound,
} from './interfaces';
import { ModelTypes } from './adminInterfaces';
import type { ScriptReport } from './scriptReport';
import type { EditorAccess } from './mapEditor';

const BinEntityId = Bin.U32;
const BinEntityPlayerState = Bin.U8;
const BinNotificationId = Bin.U16;
const BinSayDatas = [BinEntityId, Bin.Str, Bin.U8];

// ag-sockets assigns IDs in registration order. Append game callbacks after modeMessage below.
/**
 * Game callbacks sent to a single connection. The server chooses recipients before calling a method on each client.
 * Use the connected client supplied by the server.
 * @hideconstructor
 */
export class GameClient {
	/** Update this connection’s place in the join queue. */
	@Method({ binary: [Bin.U32] })
	queue!: (place: number) => void;
	/** Receive the initial world settings on join or a later change such as a new season. */
	@Method({ binary: [Bin.Obj, Bin.Bool] })
	worldState!: (state: WorldState, initial: boolean) => void;
	/** Install a map snapshot for this player. Any references to the previous map must be resolved again. */
	@Method({ binary: [Bin.Obj, Bin.Obj] })
	mapState!: (info: MapInfo, state: MapState) => void;
	/** Refresh current map settings such as weather and building counts. */
	@Method({ binary: [Bin.Obj] })
	mapUpdate!: (state: MapState) => void;
	/** Begin travel. Clear the minimap and suspend local movement while the next map loads. */
	@Method({ binary: [] })
	mapSwitching!: () => void;
	/** Install the minimap if the dimensions match the current map. The buffer holds four bytes per tile. */
	@Method({ binary: [Bin.I32, Bin.I32, Bin.U8Array] })
	mapTest!: (width: number, height: number, buffer: Uint8Array) => void;
	/** Identify this player’s live entity and character. A map replacement can assign a new entity ID. */
	@Method({ binary: [BinEntityId, Bin.Str, Bin.Str, Bin.Str, Bin.U16] })
	myEntity!: (id: number, name: string, info: string, characterId: string, crc: number) => void;
	/** Apply region subscription changes, per-client updates, shared region buffers and queued chat for this recipient. */
	@Method({ binary: [[Bin.U8], [Bin.U8Array], Bin.U8Array, [Bin.U8Array], BinSayDatas] })
	update!: (
		unsubscribes: number[], subscribes: Uint8Array[], updates: Uint8Array | null, regions: Uint8Array[], says: SayData[]
	) => void;
	/** Correct the local player position in tiles. The client acknowledges with fixedPosition. */
	@Method({ binary: [Bin.F32, Bin.F32, Bin.Bool] })
	fixPosition!: (x: number, y: number, safe: boolean) => void;
	/** Apply a built-in ACL or friend-list checksum instruction for this client. */
	@Method({ binary: [BinEntityId, Bin.U8, Bin.Obj] })
	actionParam!: (id: number, action: Action, param: any) => void;
	/** Leave the current world, discard its local map and report the reason to the game service. */
	@Method({ binary: [Bin.U8] })
	left!: (reason: LeaveReason) => void;
	/** Add a notification for this player. Use its ID to match a response or removal. */
	@Method({ binary: [BinNotificationId, BinEntityId, Bin.Str, Bin.Str, Bin.Str, Bin.U8] })
	addNotification!: (id: number, entityId: number, name: string, message: string, note: string, flags: NotificationFlags) => void;
	/** Remove the notification with this ID from the current player’s menu. */
	@Method({ binary: [BinNotificationId] })
	removeNotification!: (id: number) => void;
	/** Replace the selection only if it still matches currentId. Zero clears the selection. */
	@Method({ binary: [BinEntityId, BinEntityId] })
	updateSelection!: (currentId: number, newId: number) => void;
	/** Replace party membership and flags. The client requests missing appearances with getPonies. */
	@Method({ binary: [[BinEntityId, Bin.U8]] })
	updateParty!: (party: [number, PartyFlags][] | undefined) => void;
	/** Supply appearances and visibility data for requested party members. */
	@Method({ binary: [[BinEntityId, Bin.Obj, Bin.U8Array, Bin.U8Array, BinEntityPlayerState, Bin.Bool]] })
	updatePonies!: (ponies: PonyData[]) => void;
	/** Apply friend statuses. With removeMissing, also drop entries absent from this update. */
	@Method({ binary: [Bin.Obj, Bin.Bool] })
	updateFriends!: (friends: FriendStatusData[], removeMissing: boolean) => void;
	/** Supply the live name, appearance checksum and name filter flag for one entity. */
	@Method({ binary: [BinEntityId, Bin.Str, Bin.U32, Bin.Bool] })
	entityInfo!: (id: number, name: string, crc: number, nameBad: boolean) => void;
	/** Print entity positions in development or beta clients. */
	@Method({ binary: [Bin.Obj] })
	entityList!: (value: { name: string; x: number; y: number; }[]) => void;
	/** Compare client and server movement samples by frame in development. */
	@Method({ binary: [Bin.Obj] })
	testPositions!: (data: { frame: number; x: number | undefined; y: number | undefined; moved: boolean; }[]) => void;
	/** Play the requested placement, undo or rotation sound on this client. */
	@Method({ binary: [Bin.U8] })
	buildSound!: (sound: BuildSound) => void;
	/** Refresh details if this client still has a party. */
	@Method({ binary: [Bin.Obj] })
	partyDetails!: (details: PartyDetails) => void;
	/** Replace the list of command names available for chat completion. */
	@Method({ binary: [[Bin.Str]] })
	chatCommands!: (names: string[]) => void;
	/** Set this player’s map target and grants. A null value clears editor access. */
	@Method({ binary: [Bin.Obj] })
	editorAccess!: (access: EditorAccess | null) => void;
	/** Development only. Report a rule revision to eligible dev sessions on the affected map. */
	scriptReport?: (report: ScriptReport) => void;
	/** A map channel opens at sequence zero. Empty ID closes it. */
	modeMessage!: (ticket: string, sequence: number, id: string, data: string) => void;
}

export interface ClientUpdate {
	type: ModelTypes;
	id: string;
	update: any;
}

/**
 * Callbacks for admin subscriptions. ClientAdminActions routes each update to the matching model.
 * Use the connected client supplied by the server.
 * @hideconstructor
 */
export class AdminClient {
	@Method()
	updates!: (updates: ClientUpdate[]) => void;
}

/* istanbul ignore next */
if (DEVELOPMENT) {
	// Keep the original development report at 24. Production has no report slot.
	Method({ binary: [Bin.Obj] })(GameClient.prototype, 'scriptReport');
}
Method({ binary: [Bin.Str, Bin.U32, Bin.Str, Bin.Str] })(GameClient.prototype, 'modeMessage');

/* istanbul ignore next */
if (DEVELOPMENT) {
	getMethods(GameClient)
		.filter(m => !m.options.binary)
		.forEach(m => console.error(`Missing binary encoding for GameClient.${m.name}()`));
}
