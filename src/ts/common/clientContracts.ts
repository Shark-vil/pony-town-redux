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

// ag-sockets assigns method IDs in declaration order. Append new callbacks at the end.
export class GameClient {
	@Method({ binary: [Bin.U32] })
	queue!: (place: number) => void;
	@Method({ binary: [Bin.Obj, Bin.Bool] })
	worldState!: (state: WorldState, initial: boolean) => void;
	@Method({ binary: [Bin.Obj, Bin.Obj] })
	mapState!: (info: MapInfo, state: MapState) => void;
	@Method({ binary: [Bin.Obj] })
	mapUpdate!: (state: MapState) => void;
	@Method({ binary: [] })
	mapSwitching!: () => void;
	@Method({ binary: [Bin.I32, Bin.I32, Bin.U8Array] })
	mapTest!: (width: number, height: number, buffer: Uint8Array) => void;
	@Method({ binary: [BinEntityId, Bin.Str, Bin.Str, Bin.Str, Bin.U16] })
	myEntity!: (id: number, name: string, info: string, characterId: string, crc: number) => void;
	@Method({ binary: [[Bin.U8], [Bin.U8Array], Bin.U8Array, [Bin.U8Array], BinSayDatas] })
	update!: (
		unsubscribes: number[], subscribes: Uint8Array[], updates: Uint8Array | null, regions: Uint8Array[], says: SayData[]
	) => void;
	@Method({ binary: [Bin.F32, Bin.F32, Bin.Bool] })
	fixPosition!: (x: number, y: number, safe: boolean) => void;
	@Method({ binary: [BinEntityId, Bin.U8, Bin.Obj] })
	actionParam!: (id: number, action: Action, param: any) => void;
	@Method({ binary: [Bin.U8] })
	left!: (reason: LeaveReason) => void;
	@Method({ binary: [BinNotificationId, BinEntityId, Bin.Str, Bin.Str, Bin.Str, Bin.U8] })
	addNotification!: (id: number, entityId: number, name: string, message: string, note: string, flags: NotificationFlags) => void;
	@Method({ binary: [BinNotificationId] })
	removeNotification!: (id: number) => void;
	@Method({ binary: [BinEntityId, BinEntityId] })
	updateSelection!: (currentId: number, newId: number) => void;
	@Method({ binary: [[BinEntityId, Bin.U8]] })
	updateParty!: (party: [number, PartyFlags][] | undefined) => void;
	@Method({ binary: [[BinEntityId, Bin.Obj, Bin.U8Array, Bin.U8Array, BinEntityPlayerState, Bin.Bool]] })
	updatePonies!: (ponies: PonyData[]) => void;
	@Method({ binary: [Bin.Obj, Bin.Bool] })
	updateFriends!: (friends: FriendStatusData[], removeMissing: boolean) => void;
	@Method({ binary: [BinEntityId, Bin.Str, Bin.U32, Bin.Bool] })
	entityInfo!: (id: number, name: string, crc: number, nameBad: boolean) => void;
	@Method({ binary: [Bin.Obj] })
	entityList!: (value: { name: string; x: number; y: number; }[]) => void;
	@Method({ binary: [Bin.Obj] })
	testPositions!: (data: { frame: number; x: number | undefined; y: number | undefined; moved: boolean; }[]) => void;
	@Method({ binary: [Bin.U8] })
	buildSound!: (sound: BuildSound) => void;
	@Method({ binary: [Bin.Obj] })
	partyDetails!: (details: PartyDetails) => void;
	@Method({ binary: [[Bin.Str]] })
	chatCommands!: (names: string[]) => void;
	@Method({ binary: [Bin.Obj] })
	editorAccess!: (access: EditorAccess | null) => void;
	scriptReport?: (report: ScriptReport) => void;
}

export interface ClientUpdate {
	type: ModelTypes;
	id: string;
	update: any;
}

export class AdminClient {
	@Method()
	updates!: (updates: ClientUpdate[]) => void;
}

/* istanbul ignore next */
if (DEVELOPMENT) {
	// Register last so the development channel never changes a permanent callback ID.
	Method({ binary: [Bin.Obj] })(GameClient.prototype, 'scriptReport');
	getMethods(GameClient)
		.filter(m => !m.options.binary)
		.forEach(m => console.error(`Missing binary encoding for GameClient.${m.name}()`));
}
