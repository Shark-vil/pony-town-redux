import { NgZone } from '@angular/core';
import { DebugRequest, DebugResult, houseTiles } from '../common/interfaces';
import { placeableEntities } from '../common/entities';
import { PonyTownGame } from './game';

type Destination = Extract<DebugRequest, { action: 'go' }>['destination'];
type ToolResult = DebugResult & { tool?: string; object?: string; floor?: string; tab?: string };
declare global {
	interface Window { ptDebug?: object; }
}

export class OwnerTools {
	readonly destinations = ['spawn', 'harbor', 'island', 'house'] as const;
	readonly tabs = ['objects', 'floors', 'walls', 'settings'];
	player = false;
	regions = false;
	speed = 1;
	collision = false;
	pending = false;
	expanded = false;
	message = '';
	x?: number;
	y?: number;
	private closed = false;
	constructor(private game: PonyTownGame, private zone: NgZone) { }

	teleport() {
		if (this.x != null && this.y != null) this.run({ action: 'tp', x: this.x, y: this.y });
	}

	publish() {
		const state = () => this.run({ action: 'state' });
		const mode = (mode: 'admin' | 'player') => this.run({ action: 'mode', mode });
		window.ptDebug = this.player ? { state, mode } : {
			state, mode, graphics: () => this.game.graphicsStats(),
			help: async () => ({ destinations: this.destinations.slice(), tabs: this.tabs.slice(),
				calls: ['state()', 'mode(name)', 'go(destination)', 'back()', 'tp(x,y)', 'speed(1|2|4)', 'build(tab)', 'overlay(name)'] }),
			go: (destination: Destination) => this.run({ action: 'go', destination }),
			back: () => this.run({ action: 'back' }),
			tp: (x: number, y: number) => this.run({ action: 'tp', x, y }),
			speed: (value: number) => this.run({ action: 'speed', value }),
			build: (tab: string) => this.build(tab),
			overlay: (name: string) => this.overlay(name),
		};
	}
	close() {
		this.closed = true;
		this.game.ownerTools = undefined;
		delete window.ptDebug;
		this.game.setPlayerView(false);
	}
	get position() {
		const p = this.game.player;
		return p ? p.x.toFixed(2) + ', ' + p.y.toFixed(2) : 'Loading…';
	}
	get selection() {
		const b = this.game.builder;
		return b && b.tool === 'floor' ? houseTiles[this.game.placeTile].name :
			b && b.selectedType !== undefined ? placeableEntities[this.game.placeEntity].name : b && b.tool || 'None';
	}
	async build(tab: string) {
		const result = await this.run({ action: 'state' });
		if (!result.ok || this.player || this.closed) return this.fail('denied', 'Admin mode required.');
		const builder = this.game.builder;
		if (!builder || !this.game.canBuild || this.game.editingActions)
			return this.fail('unavailable', 'Open an editable map with the UI visible.');
		if (!this.tabs.includes(tab)) return this.fail('invalid', 'Unknown building tab.');
		const name = builder.tabs[this.tabs.indexOf(tab)].name;
		this.zone.run(() => {
			builder.open = true;
			builder.show(name);
		});
		this.message = name + ' opened.';
		return { ...result, tab: name, message: this.message };
	}
	async overlay(name: string) {
		const result = await this.run({ action: 'state' });
		if (!result.ok || this.player || this.closed) return this.fail('denied', 'Admin mode required.');
		if (name === 'regions') this.regions = !this.regions;
		else if (name === 'collision') this.collision = this.game.debugToggleCollisionMap();
		else return this.fail('invalid', 'Unknown overlay.');
		return { ...result, regions: this.regions, collision: this.collision };
	}
	private fail(code: string, message: string): DebugResult {
		this.message = message;
		return { ok: false, code, message };
	}
	async run(request: DebugRequest): Promise<ToolResult> {
		if (this.closed) return this.fail('stale', 'Get a new window.ptDebug reference.');
		if (this.pending) return this.fail('busy', 'Wait for the previous action.');
		if (!this.game.loaded || !this.game.player) return this.fail('busy', 'Wait for the map to load.');
		this.pending = true;
		let timeout: number | undefined;
		try {
			const response = this.game.send(server => server.localDebug(request));
			if (!response) return this.fail('offline', 'Reconnect to the server.');
			const result = await Promise.race([response, new Promise<DebugResult>(resolve => {
				timeout = window.setTimeout(() => resolve(this.fail('timeout', 'No reply. Check state or reconnect.')), 10000);
			})]);
			if (this.closed) return this.fail('stale', 'Session ended.');
			// Run change detection before a chained build() looks up the new map's panel.
			this.zone.run(() => this.message = result.message);
			if (!result.ok) return result;
			this.speed = result.speed || 1;
			if (this.player !== (result.mode === 'player')) {
				this.player = result.mode === 'player';
				this.regions = this.collision = this.expanded = false;
				this.zone.run(() => this.game.setPlayerView(this.player));
				this.publish();
			}
			const b = this.game.builder;
			if (this.player || !b) return result;
			return { ...result, tool: b.tool, tab: b.open ? b.tab : undefined,
				object: b.selectedType === undefined ? undefined : this.selection,
				floor: b.tool === 'floor' ? this.selection : undefined };
		} catch {
			return this.fail('offline', 'Request failed. Check the connection and try again.');
		} finally {
			window.clearTimeout(timeout);
			this.pending = false;
		}
	}
}
