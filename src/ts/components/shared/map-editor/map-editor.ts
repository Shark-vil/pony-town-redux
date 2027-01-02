import {
	OnInit, ChangeDetectorRef, ChangeDetectionStrategy, Component, ElementRef, EventEmitter, HostListener, OnDestroy, Output, ViewChild
} from '@angular/core';
import { isEqual } from 'lodash';
import { Subscription } from 'rxjs';
import { PonyTownGame } from '../../../client/game';
import * as icons from '../../../client/icons';
import { MapPreview } from '../../../client/mapPreview';
import type { Entity } from '../../../client/interfaces';
import { getAnyBounds } from '../../../client/worldMap';
import { compareEntities } from '../../../common/entityUtils';
import { REGION_SIZE, tileHeight, tileWidth } from '../../../common/constants';
import { elevate, elevationPlan } from '../../../common/elevation';
import { cat, editorEntities, getEntityKeys, holly, lanternOnWall, modeEntities } from '../../../common/entities';
import { Point, TileType } from '../../../common/interfaces';
import { addRect, rect } from '../../../common/rect';
import { editorTiles, SceneryObject, EditorAccess, EditorCommand, EditorEdge, EditorGrant, EditorImpact, EditorLayout, EditorResult, ElevationStroke, GraphBinding, MapObject, MapOperation, ObjectLogic } from '../../../common/mapEditor';
import { clamp, cloneDeep } from '../../../common/utils';
import { directUse } from '../../../common/blueprint';
import { Offer, readTrader, TraderPrefab, TRADER_FILE_BYTES, traderOperation } from '../../../common/trader';
import { selectedPack } from '../../../generated/pack';

type Tool = 'Objects' | 'Terrain' | 'Inspect' | 'Resize' | 'Access';

@Component({
	standalone: false,
	changeDetection: ChangeDetectionStrategy.Eager,
	selector: 'map-editor',
	templateUrl: 'map-editor.pug',
	styleUrls: ['map-editor.scss'],
})
export class MapEditor implements OnInit, OnDestroy {
	@ViewChild('view', { static: true }) view!: ElementRef<HTMLCanvasElement>;
	@ViewChild('board') private board?: { history: (ObjectLogic | GraphBinding)[]; binding: ObjectLogic | GraphBinding };
	@ViewChild('graphOpener') graphOpener?: ElementRef<HTMLButtonElement>;
	// Disabling the inspector blurs the opener. Keep Esc and Tab in the editor throughout confirmation.
	@ViewChild('keepEditing') set keepEditing(button: ElementRef<HTMLButtonElement> | undefined) {
		button?.nativeElement.focus();
	}
	@Output() close = new EventEmitter<void>();
	readonly icons = icons;
	readonly tiles = editorTiles;
	readonly palette = editorEntities.map(({ name, type }) => ({ type, name, key: getEntityKeys()[type] }));
	readonly wallKey = getEntityKeys()[modeEntities.invisibleWall.type];
	readonly access: EditorAccess;
	readonly tools: Tool[] = ['Objects', 'Terrain', 'Inspect', 'Resize'];
	items = this.palette;
	search = '';
	sprite = '';
	tile: TileType | undefined = this.tiles[0].type;
	readonly terrainTools = ['paint', 'raise', 'lower', 'step'] as const;
	terrain: 'paint' | ElevationStroke['tool'] = 'paint';
	stroke?: { error: string; label: string; plan?: ReturnType<typeof elevationPlan> };
	tool: Tool = 'Objects';
	people: EditorGrant[] = [];
	preview?: MapPreview;
	layout: EditorLayout = { width: 0, height: 0, offsetX: 0, offsetY: 0, tiles: [], objects: [] };
	edge: EditorEdge = 'east';
	regions = 1;
	shrink = false;
	impact?: EditorImpact;
	confirmation?: { command: Extract<EditorCommand, { confirm: boolean }>; question: string; label: string };
	selected?: MapObject;
	inspectable: MapObject[] = [];
	matches: MapObject[] = [];
	find = '';
	trackObject(_index: number, item: MapObject) { return item.id; }
	findObjects() {
		const query = this.find.trim().toLowerCase();
		this.matches = query ? this.inspectable.filter(item =>
			[item.id, (item as SceneryObject).source, item.sprite, item.label, item.logic?.key,
				this.signInfo(item)?.name, ...this.siteNames(item) || []]
				.some(text => text?.toLowerCase().includes(query))) : this.inspectable;
	}
	blueprint?: 'use' | 'logic';
	pausedUse?: GraphBinding;
	pausedLogic?: ObjectLogic;
	get paused() { return !!(this.pausedUse || this.pausedLogic); }
	dropPaused() {
		this.pausedUse = this.pausedLogic = undefined;
	}
	backToMap() {
		const draft = !this.script && this.board && !isEqual(this.board.binding, this.board.history[0]) ? this.board.binding : undefined;
		this.finishGraph();
		if (!draft) return;
		if ('event' in draft) this.pausedUse = draft;
		else this.pausedLogic = draft;
	}
	openBlueprint() {
		if (!this.selected || this.scenery || !this.access.bind) return;
		this.traderRead++; // A late Studio import must not replace the board being edited.
		this.blueprint = this.pausedUse || this.selected.binding ? 'use' : 'logic';
	}
	trader?: TraderPrefab;
	operations: MapOperation[] = [];
	private original?: MapObject;
	dirty = false;
	undo = false;
	redo = false;
	busy = false;
	confirmClose = false;
	message = '';
	error = '';
	pan = false;
	grid = true;
	zoom = 1;
	panelOpen = true;
	center = { x: 0, y: 0 };
	cursor = { x: 0, y: 0 };
	playing?: Point;
	private origin = { x: 0, y: 0 };
	private drag?: { id: number; start: Point; center: Point; pointer: Point; pan: boolean; object?: MapObject };
	private frame = 0;
	private focusAfterGraph = false;
	private resize?: ResizeObserver;
	private changes?: Subscription;
	private token?: string;
	private disposed = false;
	private traderRead = 0;

	constructor(private game: PonyTownGame, private cd: ChangeDetectorRef) {
		this.access = game.mapEditorAccess.value!;
		if (this.access?.manage) this.tools.push('Access');
		if (this.palette.some(item => item.key === game.editor.type)) this.sprite = game.editor.type;
	}
	ngOnInit() {
		this.changes = this.game.mapEditorAccess.subscribe(access => {
			if (!access || access !== this.access) this.close.emit();
		});
		if (!this.access) return;
		this.game.editingMap = true;
		this.resize = new ResizeObserver(() => { this.lost(); this.draw(); });
		this.resize.observe(this.view.nativeElement);
		window.visualViewport?.addEventListener('resize', this.fitDialog);
		window.visualViewport?.addEventListener('scroll', this.fitDialog);
		this.fitDialog();
		this.send({ action: 'open' });
	}
	// The software keyboard can shrink and pan the visible area without resizing the page.
	private fitDialog = () => {
		const view = window.visualViewport;
		const dialog = this.view.nativeElement.closest<HTMLElement>('.map-editor-dialog');
		if (!dialog || !view || view.scale !== 1) return;
		dialog.style.top = view.offsetTop + 'px';
		dialog.style.height = view.height + 'px';
		const field = document.activeElement;
		if (field?.matches('input, textarea, select') && dialog.contains(field)) field.scrollIntoView({ block: 'nearest' });
	};
	ngOnDestroy() {
		this.disposed = true;
		this.game.editingMap = false;
		this.lost();
		this.changes?.unsubscribe();
		this.resize?.disconnect();
		window.visualViewport?.removeEventListener('resize', this.fitDialog);
		window.visualViewport?.removeEventListener('scroll', this.fitDialog);
		cancelAnimationFrame(this.frame);
		this.preview?.dispose();
	}
	async discard() {
		if (this.busy) return;
		if (!this.token) this.close.emit();
		else await this.send({ action: 'close' });
	}
	async send(command: EditorCommand) {
		if (this.busy || this.disposed || this.game.mapEditorAccess.value !== this.access) return;
		// Every layout reply replaces the inspected copy. Only Apply or closing may discard these fields.
		if (this.paused && command.action !== 'close') return;
		if (this.pendingObject && command.action !== 'close' && !(command.action === 'change' && command.object === this.selected)) return;
		this.lost();
		this.busy = true;
		this.message = this.error = '';
		const { key, revision } = this.access;
		if (this.confirmation || command.action === 'playtest') this.view.nativeElement.focus({ preventScroll: true });
		this.confirmation = undefined;
		try {
			const result = await this.game.send(s => s.mapEditor({ key, revision, token: this.token, ...command }));
			if (!result) throw new Error();
			if (result.token) this.token = result.token;
			if (this.disposed || this.game.mapEditorAccess.value !== this.access) return;
			if (result.error) this.error = result.error;
			else if (command.action === 'close') {
				this.token = undefined;
				this.close.emit();
			} else this.apply(command, result);
		} catch {
			this.error = command.action === 'close' ? 'Draft still open. Wait a second and try again.' : 'Could not update the draft. Try again.';
		} finally {
			this.busy = false;
		}
	}
	private apply(command: EditorCommand, result: EditorResult) {
		const { scene, layout, people, selected, impact } = result;
		if (result.operations) this.operations = result.operations;
		this.impact = impact;
		if (impact) {
			const { width, height } = this.layout;
			const d = this.shrink ? this.regions * REGION_SIZE : 0;
			if (this.edge === 'east' || this.edge === 'west') this.center.x = this.edge === 'east' ? width - d : d;
			else this.center.y = this.edge === 'south' ? height - d : d;
		}
		if (command.action === 'elevate') this.message = 'Elevation updated. Use Playtest to check the edges.';
		if (command.action === 'defaults') this.message = 'Map defaults in draft. Review the scene before publishing.';
		if (command.action === 'restore') this.message = 'Object restored in draft.';
		if (command.action === 'revert') this.message = 'Draft matches the current publication. Undo to recover your edits.';
		if (command.action === 'resize') this.message = 'Draft resized. Publish to update the live map.';
		if (people) this.people = people;
		if (command.action === 'grant') this.message = 'Access updated.';
		if (scene) {
			this.preview?.dispose();
			this.preview = new MapPreview(scene);
			this.center = layout && this.layout.width && command.action !== 'playtest' ? {
				x: this.center.x + layout.offsetX - this.layout.offsetX, y: this.center.y + layout.offsetY - this.layout.offsetY,
			} : { x: scene.x, y: scene.y };
			this.cursor = this.cell(this.center);
			if (command.action === 'playtest') this.playing = this.center;
		}
		if (layout) {
			this.layout = layout;
			this.dirty = !!result.dirty;
			this.undo = !!result.undo;
			this.redo = !!result.redo;
			this.preview?.update(layout);
			this.inspectable = [...this.preview?.visibleScenery || [], ...layout.objects, ...Object.values(this.preview?.scene.scripts || {})];
			this.find = '';
			this.findObjects();
			const item = this.inspectable.find(o => o.id === (selected || this.selected?.id)) || layout.objects[layout.objects.length - 1];
			const moved = command.action === 'change' && command.object === this.selected &&
				(command.object.x !== this.original?.x || command.object.y !== this.original?.y);
			if (item && (moved || command.action === 'restore' || command.action === 'duplicate')) this.centerOn(item);
			this.inspect(item);
			if (command.action === 'duplicate') this.message = 'Duplicate selected. Drag it or enter its position.';
			if (command.action === 'change') this.message = 'Object updated.';
			if (command.action === 'place') this.setTool('Inspect');
			this.draw();
		}
	}
	ask(action: 'publish' | 'rollback' | 'defaults' | 'revert' | 'restore', id?: string) {
		if (!this.preview || this.busy || this.pendingObject || this.playing) return;
		this.lost();
		const { baseWidth, baseHeight } = this.preview.scene;
		const { objects, tiles, raised, removedScenery, scenery } = this.layout;
		const labels = {
			publish: 'Confirm publication', rollback: 'Confirm rollback', restore: 'Restore object',
			defaults: 'Restore map defaults', revert: 'Reset draft',
		};
		const questions = {
			publish: 'Publish this draft and refresh this map for all players? Other drafts will close.',
			rollback: 'Restore the previous map and refresh it for all players? Other drafts will close.',
			restore: 'Restore ' + id?.slice(5) + ' at its original site in this draft?',
			revert: 'Replace your draft with publication ' + this.access.revision + '? You can undo this.',
			defaults: 'Restore ' + this.access.map + ' · ' + this.access.instance + ' to ' + baseWidth + ' × ' + baseHeight +
				' in this draft? Clear copies (' + objects.length + '), scenery edits (' + (scenery?.length || 0) +
				'), paint (' + tiles.length + ') and raised cells (' +
				(raised?.length || 0) + '). Restore hidden scenery (' + (removedScenery?.length || 0) + '). Keep private slots, grants and saved variables.',
		};
		const command = action === 'restore' ? { action, confirm: true, id: id! } as const : { action, confirm: true };
		this.confirmation = { command, label: labels[action], question: questions[action] };
	}
	resizeDraft(action: 'previewResize' | 'resize') {
		this.send({ action, edge: this.edge, regions: this.shrink ? -this.regions : this.regions, confirm: action === 'resize' });
	}
	cancelResize() {
		this.impact = undefined;
		this.error = '';
		this.draw();
	}
	cancel() {
		if (this.drag) return this.lost();
		if (this.busy) return;
		if (this.blueprint) {
			this.backToMap();
			return;
		}
		if (this.confirmation || this.confirmClose) {
			this.confirmation = undefined;
			this.confirmClose = false;
			this.view?.nativeElement.focus({ preventScroll: true });
			return;
		}
		if (this.impact) return this.cancelResize();
		if (this.playing) {
			this.playing = undefined;
			this.view.nativeElement.focus({ preventScroll: true });
			this.message = '';
			this.draw();
		} else if (this.dirty || this.pendingObject) {
			this.error = '';
			this.confirmClose = true;
		} else this.discard();
	}
	setTool(tool: Tool) {
		if (this.pendingObject) return;
		this.impact = undefined;
		this.lost();
		this.tool = tool;
		this.panelOpen = true;
		this.pan = false;
		if (tool === 'Access') this.send({ action: 'people' });
		this.draw();
	}
	filter() {
		const query = this.search.trim().toLowerCase();
		this.items = this.palette.filter(i => i.name.toLowerCase().includes(query) || i.key.toLowerCase().includes(query));
	}
	private centerOn(item: MapObject) {
		this.center = { x: item.x, y: item.y };
		this.cursor = this.cell(item);
	}
	selectById(id: string) {
		if (this.busy || this.pendingObject) return;
		const item = this.inspectable.find(item => item.id === id);
		if (item) {
			this.centerOn(item);
			this.select(item);
		}
	}
	select(item: MapObject) {
		if (this.busy || this.pendingObject) return;
		this.find = '';
		this.findObjects();
		this.inspect(item);
		this.setTool('Inspect');
	}
	resetFields() {
		this.inspect(this.original);
		this.message = this.error = '';
	}
	private inspect(item?: MapObject) {
		this.dropPaused();
		this.original = item;
		this.selected = item && cloneDeep(item);
	}
	get locked() {
		return this.script || !this.access.bind && !!(this.selected?.binding || this.selected?.logic || this.dock?.route || this.site || this.sign || this.crop || this.hasCat);
	}
	get script() {
		return !!(this.selected && this.preview?.scriptEntities.has(this.selected.id));
	}
	private signInfo(item: MapObject) {
		return 'source' in item ? this.preview?.scene?.signs?.[(item as SceneryObject).source] : undefined;
	}
	get sign() {
		return this.selected && this.signInfo(this.selected);
	}
	signText(value: string) {
		const item = this.scenery;
		if (item && this.sign?.kind === 'text' && !this.locked && !this.busy) {
			if (value) item.signText = value;
			else delete item.signText;
		}
	}
	private siteNames(item: MapObject) {
		return 'source' in item ? this.preview?.scene?.sites?.[(item as SceneryObject).source] : undefined;
	}
	get site() {
		return this.selected && this.siteNames(this.selected);
	}
	get dock() {
		return this.scenery && this.preview?.scene?.docks?.find(d => d.id === this.scenery!.source);
	}
	get crop() {
		return this.scenery && this.preview?.scene?.crops?.[this.scenery.source];
	}
	grow(enabled: boolean) {
		const item = this.scenery;
		if (item && this.crop && !this.locked && !this.busy) {
			if (enabled) delete item.fallow;
			else item.fallow = true;
		}
	}
	get canDecorate() {
		return this.scenery && !!this.preview?.scene?.holly?.[this.scenery.source];
	}
	decorate(enabled: boolean) {
		const item = this.scenery;
		if (item && this.canDecorate && !this.locked && !this.busy) {
			if (enabled) item.holly = true;
			else delete item.holly;
		}
	}
	travel(enabled: boolean) {
		const item = this.scenery;
		if (item && this.dock?.route && !this.locked && !this.busy) {
			if (enabled) delete item.disabled;
			else item.disabled = true;
		}
	}
	get scenery() {
		return this.selected && 'source' in this.selected ? this.selected as SceneryObject : undefined;
	}
	get changedScenery() {
		return this.scenery && this.scenery.id === this.scenery.source && this.layout.scenery?.some(item => item.id === this.scenery!.id);
	}
	get parts() {
		return this.selected && this.preview?.baseScenery.get(this.selected.id);
	}
	get allowSolidTile() {
		return !this.parts?.some((part, i) => i > 0 && part.type !== holly.type);
	}
	private get hasCat() {
		return this.parts?.some(part => part.type === cat.type);
	}
	get partNames() {
		if (this.sign) return this.sign.name + (this.sign.kind === 'text' ? ' · Private message' : ' · Fixed item action');
		if (this.site) return 'Native · ' + this.site.join(' · ');
		if (this.dock) {
			const detail = this.scenery?.sprite === 'pier-leg' ? 'bridge, rails and deck' : 'boat, planks, lights and collision';
			return this.parts?.length + ' parts · ' + detail + '. Move in whole tiles over water.';
		}
		const parts = this.parts, sprite = this.scenery?.sprite;
		if (parts && parts.length > 5 && (sprite?.startsWith('stone-wall-') || sprite?.startsWith('wooden-fence-'))) {
			const lights = parts.filter(p => p.type === lanternOnWall.type).length;
			const material = sprite.startsWith('stone-wall-') ? 'Stone wall' : 'Wooden fence';
			const lamps = lights ? ' · ' + lights + (lights === 1 ? ' lantern' : ' lanterns') : '';
			const count = this.crop?.parts ?? parts.length;
			const plants = this.crop ? ' · ' + (parts.length - count) + ' growing' : '';
			return count + ' parts · ' + material + lamps + (this.hasCat ? ' · Cat' : '') + plants;
		}
		return parts?.map(p => getEntityKeys()[p.type].replace(/-/g, ' ')).join(' · ');
	}
	get pendingObject() {
		return this.paused || !isEqual(this.selected, this.original);
	}
	get operation() {
		return this.operations.find(op => op.id === this.selected?.binding?.operation);
	}
	get offer() {
		const op = this.operation;
		return op?.type === 'offer' ? this.selected!.binding!.args[op.field] as Offer : undefined;
	}
	get trade() {
		return !this.scenery && this.access.bind && this.operations.some(op => op.type === 'offer');
	}
	async loadTrader(input: HTMLInputElement) {
		const file = input.files?.[0];
		if (!file || !this.trade || this.pendingObject || this.busy) return;
		input.value = '';
		const current = this.selected;
		const read = ++this.traderRead;
		try {
			if (file.size > TRADER_FILE_BYTES) throw new Error('Trader file exceeds 4 KiB.');
			const trader = readTrader(await file.text(), selectedPack.fingerprint,
				sprite => this.palette.some(p => p.key === sprite), this.operations);
			if (this.disposed || read !== this.traderRead || this.selected !== current || this.pendingObject || this.busy || !this.trade) return;
			this.trader = trader;
			this.applyTrader();
		} catch (e) {
			if (!this.disposed && read === this.traderRead && this.selected === current)
				this.error = e.message || 'Cannot read this trader. Your draft is unchanged.';
		} finally {
			if (!this.disposed) this.cd.markForCheck();
		}
	}
	applyTrader() {
		const { trader, selected } = this;
		if (!this.trade || !trader || !selected || this.pendingObject || this.busy) return;
		const trade = traderOperation(trader, this.operations);
		if (!trade) {
			this.error = 'This trade or its version is unavailable.';
			return;
		}
		const { label, range, sprite, offer } = trader;
		Object.assign(selected, { label, range, sprite });
		delete selected.logic;
		selected.binding = directUse(trade, { ...offer });
		this.error = '';
	}
	removeLogic() {
		delete this.selected?.logic;
	}
	finishGraph(binding?: GraphBinding) {
		if (binding && this.selected && this.access.bind) {
			delete this.selected.logic;
			this.selected.binding = binding;
		}
		this.dropPaused();
		this.blueprint = undefined;
		this.focusAfterGraph = true;
		this.draw();
	}
	finishLogic(logic?: ObjectLogic) {
		if (logic && this.selected && !this.script && this.access.bind) {
			delete this.selected.binding;
			this.selected.logic = logic;
		}
		this.finishGraph();
	}
	setOperation(id: string) {
		if (!this.selected || this.scenery || !this.access.bind) return;
		this.message = this.error = '';
		const op = this.operations.find(o => o.id === id);
		if (op) {
			this.selected.binding = directUse(op);
		} else delete this.selected.binding;
	}
	grant(person: EditorGrant) {
		const { id, edit, bind, publish } = person;
		this.send({ action: 'grant', id, rights: { edit, bind: edit && bind, publish: edit && publish } });
	}
	private cell(p: Point) {
		return { x: Math.floor(p.x), y: Math.floor(p.y) };
	}
	private point(event: PointerEvent) {
		const canvas = this.view.nativeElement;
		const rect = canvas.getBoundingClientRect();
		return {
			x: (this.origin.x + (event.clientX - rect.left) * canvas.width / rect.width) / tileWidth,
			y: (this.origin.y + (event.clientY - rect.top) * canvas.height / rect.height) / tileHeight,
		};
	}
	private objectAt(p: Point) {
		// Prefer a part's anchor cell. In overlapping crowns use the same order as the renderer.
		let hit: MapObject | undefined;
		let top: Entity | undefined;
		let onCell = false;
		for (const item of this.inspectable) {
			const copy = this.preview?.objects.get(item.id) || this.preview?.scriptEntities.get(item.id);
			const parts = this.preview?.baseScenery.get(item.id) || (copy && [copy]);
			for (const part of parts || []) {
				const cell = Math.floor(part.x) === Math.floor(p.x) && Math.floor(part.y) === Math.floor(p.y);
				if (!cell) {
					const bounds = getAnyBounds(part);
					const dx = (p.x - part.x) * tileWidth, dy = (p.y - part.y) * tileHeight;
					if (onCell || !bounds || dx < bounds.x || dx >= bounds.x + bounds.w || dy < bounds.y || dy >= bounds.y + bounds.h) continue;
				}
				if (!top || (cell && !onCell) || compareEntities(part, top) >= 0) {
					top = part;
					onCell = cell;
					hit = item;
				}
			}
		}
		return hit;
	}
	down(event: PointerEvent) {
		if (!this.preview || this.busy || this.drag || this.blueprint || this.confirmClose || this.confirmation) return;
		const canvas = this.view.nativeElement;
		canvas.focus({ preventScroll: true });
		if (event.isTrusted) canvas.setPointerCapture(event.pointerId);
		const start = this.point(event);
		this.cursor = this.cell(start);
		const pan = this.pan || event.button !== 0 || event.shiftKey || this.tool === 'Access' || this.tool === 'Resize';
		const object = this.tool === 'Inspect' && !pan && !this.playing ? this.objectAt(start) : undefined;
		this.drag = { id: event.pointerId, start, pointer: { x: event.clientX, y: event.clientY }, center: this.center, pan, object };
		this.previewStroke();
		this.draw();
	}
	move(event: PointerEvent) {
		const drag = this.drag;
		if (!drag || drag.id !== event.pointerId) return;
		if (drag.pan && !this.playing) {
			this.center = {
				x: drag.center.x + (drag.pointer.x - event.clientX) / (this.zoom * tileWidth),
				y: drag.center.y + (drag.pointer.y - event.clientY) / (this.zoom * tileHeight),
			};
		}
		const next = this.cell(this.point(event));
		if (next.x !== this.cursor.x || next.y !== this.cursor.y) {
			this.cursor = next;
			this.previewStroke();
		}
		this.draw();
	}
	up(event: PointerEvent) {
		const drag = this.drag;
		if (!drag || drag.id !== event.pointerId) return;
		this.drag = this.stroke = undefined;
		if (this.busy || this.confirmClose || this.confirmation || this.blueprint || this.disposed) return;
		const end = this.point(event);
		this.cursor = this.cell(end);
		if (this.playing) this.walk(end);
		else if (!drag.pan) {
			if (drag.object) {
				this.select(drag.object);
				if (Math.hypot(drag.start.x - end.x, drag.start.y - end.y) > .4) {
					if (this.scenery && !this.locked && !this.pendingObject) {
						const units = this.dock ? 1 : 2;
						const x = this.scenery.x + Math.round((end.x - drag.start.x) * units) / units;
						const y = this.scenery.y + Math.round((end.y - drag.start.y) * units) / units;
						this.send({ action: 'change', object: { ...this.scenery, x, y } });
					} else this.place(this.cursor);
				}
			} else this.place(this.cell(drag.start));
		}
		this.draw();
	}
	@HostListener('window:blur')
	lost(event?: Pick<PointerEvent, 'pointerId'>) {
		if (!this.drag || event && event.pointerId !== this.drag.id) return;
		const { id } = this.drag;
		this.drag = this.stroke = undefined;
		const canvas = this.view.nativeElement;
		if (canvas.hasPointerCapture?.(id)) canvas.releasePointerCapture(id);
		this.draw();
	}
	setTerrain(tool: MapEditor['terrain']) {
		this.lost();
		this.terrain = tool;
		this.pan = false;
		this.message = this.error = '';
		this.draw();
	}
	private rectangle(start: Point) {
		const { x, y } = this.cursor;
		return {
			x: Math.min(x, start.x), y: Math.min(y, start.y),
			w: Math.abs(start.x - x) + 1, h: Math.abs(start.y - y) + 1,
		};
	}
	private previewStroke() {
		if (!this.drag || this.drag.pan || this.playing || this.tool !== 'Terrain' || this.terrain === 'paint') return;
		const area = this.rectangle(this.cell(this.drag.start));
		const next = elevate(this.layout, { ...area, action: 'elevate', version: 1, tool: this.terrain });
		const plan = typeof next === 'string' ? undefined : elevationPlan(next, this.preview!.reserved);
		const error = typeof next === 'string' ? next : plan!.error;
		const label = error || area.w + ' × ' + area.h + ' · ' + plan!.edges.length + ' cliff pieces in draft';
		this.stroke = { plan, error, label };
	}
	private place(start: Point) {
		const { x, y } = this.cursor;
		if (this.tool === 'Terrain') {
			const area = this.rectangle(start);
			if (this.terrain === 'paint') this.send(this.tile === undefined ?
				{ action: 'unpaint', ...area } : { action: 'paint', ...area, tile: this.tile });
			else {
				const command: ElevationStroke = { action: 'elevate', ...area, version: 1, tool: this.terrain };
				const next = elevate(this.layout, command);
				const error = typeof next === 'string' ? next : elevationPlan(next, this.preview!.reserved).error;
				if (error) this.error = error;
				else this.send(command);
			}
		} else if (this.tool === 'Objects' && this.sprite) {
			this.send({ action: 'place', sprite: this.sprite, x: x + .5, y: y + (this.sprite.startsWith('cliff-') ? 0 : .5) });
		} else if (this.tool === 'Inspect' && this.selected && !this.locked) {
			this.send({ action: 'change', object: { ...this.selected, x: x + .5, y: y + (this.selected.sprite.startsWith('cliff-') ? 0 : .5) } });
		} else {
			const item = this.objectAt(start);
			if (item) this.select(item);
			else this.message = 'Choose eligible scenery or a placed copy.';
		}
	}
	private walk(end: Point) {
		if (!this.preview || !this.playing || !this.game.player) return;
		const next = this.preview.walk(this.game.player, this.playing, end);
		this.message = next === this.playing ? 'Blocked.' : '';
		this.center = this.playing = next;
		this.draw();
	}
	@HostListener('keydown', ['$event'])
	key(event: KeyboardEvent) {
		event.stopPropagation();
		if (event.isComposing || event.keyCode === 229) return;
		if (event.key === 'Escape') {
			if (event.repeat) return;
			event.preventDefault();
			this.cancel();
			return;
		}
		if (this.drag || this.blueprint || this.confirmClose || this.confirmation || this.busy || /^(INPUT|TEXTAREA|SELECT)$/.test((event.target as HTMLElement).tagName)) return;
		const key = event.key.toLowerCase();
		const dx = key === 'arrowright' ? 1 : key === 'arrowleft' ? -1 : 0;
		const dy = key === 'arrowdown' ? 1 : key === 'arrowup' ? -1 : 0;
		if (dx || dy) {
			if (this.playing) this.walk({ x: this.playing.x + dx / 2, y: this.playing.y + dy / 2 });
			else {
				const step = event.shiftKey ? 8 : 1;
				this.cursor = this.cell({ x: this.center.x + dx * step, y: this.center.y + dy * step });
				this.center = { x: this.cursor.x + .5, y: this.cursor.y + .5 };
				this.draw();
			}
		} else if (this.playing) return;
		else if (key === 'enter' && event.target === this.view.nativeElement && this.tool !== 'Resize' && this.tool !== 'Access') this.place(this.cursor);
		else if ((event.ctrlKey || event.metaKey) && (key === 'z' || key === 'y')) {
			const redo = event.shiftKey || key === 'y';
			if (redo ? this.redo : this.undo) this.send({ action: redo ? 'redo' : 'undo' });
		} else if (key === 'delete' && this.tool === 'Inspect' && this.selected && !this.locked) {
			this.send({ action: 'remove', id: this.selected.id });
		} else return;
		event.preventDefault();
	}
	scrollField(event: WheelEvent) {
		const field = event.target as HTMLInputElement;
		if (event.defaultPrevented || event.ctrlKey || event.metaKey || !event.deltaY ||
			field.type !== 'number' || field !== field.ownerDocument.activeElement) return;
		const panel = field.closest<HTMLElement>('.panel > .fields, .inspector');
		if (!panel) return;
		// Chromium can step a focused number while the author scrolls to Apply.
		event.preventDefault();
		const unit = event.deltaMode === event.DOM_DELTA_LINE ? field.offsetHeight :
			event.deltaMode === event.DOM_DELTA_PAGE ? panel.clientHeight : 1;
		panel.scrollTop += event.deltaY * unit;
	}
	wheel(event: WheelEvent) {
		if (event.ctrlKey || event.metaKey || !event.deltaY) return;
		event.preventDefault();
		this.changeZoom(-event.deltaY);
	}
	changeZoom(step: number) {
		this.lost();
		this.zoom = clamp(this.zoom * (step > 0 ? 2 : .5), .5, 4);
		this.draw();
	}
	draw() {
		if (this.frame || this.disposed) return;
		this.frame = requestAnimationFrame(() => {
			this.frame = 0;
			if (this.focusAfterGraph) {
				this.focusAfterGraph = false;
				this.graphOpener?.nativeElement.focus();
			}
			if (this.preview) this.render(this.preview);
		});
	}
	private render(preview: MapPreview) {
		const c = this.view.nativeElement;
		const { width, height } = preview.map;
		this.center = { x: clamp(this.center.x, .5, width - .5), y: clamp(this.center.y, .5, height - .5) };
		c.width = Math.max(1, Math.round(c.clientWidth / this.zoom));
		c.height = Math.max(1, Math.round(c.clientHeight / this.zoom));
		this.origin = { x: Math.round(this.center.x * tileWidth - c.width / 2), y: Math.round(this.center.y * tileHeight - c.height / 2) };
		preview.draw(c, this.origin, this.game.player, this.playing);
		if (this.playing) return;
		const ctx = c.getContext('2d')!;
		ctx.translate(-this.origin.x, -this.origin.y);
		if (this.grid) {
			ctx.fillStyle = 'rgba(0, 0, 0, .18)';
			for (let x = 0; x <= width; x++) ctx.fillRect(x * tileWidth, 0, 1, height * tileHeight);
			for (let y = 0; y <= height; y++) ctx.fillRect(0, y * tileHeight, width * tileWidth, 1);
		}
		for (const item of this.inspectable) {
			const selected = item.id === this.selected?.id;
			if (item.sprite === this.wallKey) {
				this.wallMarker(ctx, item.x - .5, item.y - .5, item.collision === 'pass' ? .35 : .82);
			}
			if (('source' in item || preview.scriptEntities.has(item.id)) && (!selected || this.tool !== 'Inspect')) continue;
			if (selected && this.tool === 'Inspect' && (!this.scenery || this.sign)) {
				ctx.beginPath();
				ctx.ellipse(item.x * tileWidth, item.y * tileHeight, item.range * tileWidth, item.range * tileHeight, 0, 0, 2 * Math.PI);
				ctx.strokeStyle = 'rgba(255,255,255,.8)';
				ctx.stroke();
			}
			ctx.strokeStyle = selected ? '#ffe190' : 'rgba(255,255,255,.65)';
			ctx.lineWidth = selected ? 2 : 1;
			if (selected && this.parts) {
				const group = this.dock && rect(item.x * tileWidth, item.y * tileHeight, 0, 0);
				for (const { x, y, bounds } of this.parts) {
					if (!bounds) continue;
					const left = x * tileWidth + bounds.x, top = y * tileHeight + bounds.y;
					if (group) addRect(group, rect(left, top, bounds.w, bounds.h));
					else ctx.strokeRect(left, top, bounds.w, bounds.h);
				}
				if (group) ctx.strokeRect(group.x, group.y, group.w, group.h);
			}
			ctx.strokeRect((item.x - .5) * tileWidth, (item.y - .5) * tileHeight, tileWidth, tileHeight);
		}
		if (this.impact) {
			const { bounds, removedTiles } = this.impact;
			const left = (this.layout.offsetX - bounds.offsetX) * tileWidth;
			const top = (this.layout.offsetY - bounds.offsetY) * tileHeight;
			ctx.beginPath();
			ctx.rect(0, 0, width * tileWidth, height * tileHeight);
			ctx.rect(left, top, bounds.width * tileWidth, bounds.height * tileHeight);
			ctx.fillStyle = removedTiles ? 'rgba(200,64,36,.4)' : 'rgba(113,193,86,.45)';
			ctx.fill('evenodd');
			ctx.strokeStyle = removedTiles ? '#ff9572' : '#b5ef8a';
			ctx.lineWidth = 3;
			ctx.strokeRect(left, top, bounds.width * tileWidth, bounds.height * tileHeight);
			return;
		}
		const start = this.tool === 'Terrain' && this.drag && !this.drag.pan ? this.cell(this.drag.start) : this.cursor;
		const area = this.rectangle(start);
		if (this.stroke) {
			const { error, plan } = this.stroke;
			ctx.fillStyle = error ? 'rgba(204,60,30,.45)' : 'rgba(127,220,105,.32)';
			ctx.fillRect(area.x * tileWidth, area.y * tileHeight, area.w * tileWidth, area.h * tileHeight);
			if (plan) {
				for (const n of plan.occupied)
					ctx.fillRect(n % width * tileWidth, Math.floor(n / width) * tileHeight, tileWidth, tileHeight);
				ctx.fillStyle = 'rgba(50,27,17,.6)';
				for (const e of plan.edges) {
					for (const r of e.colliders || []) ctx.fillRect(e.x * tileWidth + r.x, e.y * tileHeight + r.y, r.w, r.h);
				}
			}
		}
		if (this.tool === 'Objects' && this.sprite === this.wallKey && !this.pan) this.wallMarker(ctx, area.x, area.y, .48);
		ctx.lineWidth = 2;
		ctx.strokeStyle = this.stroke?.error ? '#ff9572' : '#fff';
		ctx.strokeRect(area.x * tileWidth, area.y * tileHeight, area.w * tileWidth, area.h * tileHeight);
	}
	private wallMarker(ctx: CanvasRenderingContext2D, x: number, y: number, opacity: number) {
		ctx.save();
		ctx.translate(x * tileWidth, y * tileHeight);
		ctx.globalAlpha = opacity;
		ctx.fillStyle = '#382939';
		ctx.fillRect(0, 0, tileWidth, tileHeight);
		ctx.beginPath();
		ctx.rect(0, 0, tileWidth, tileHeight);
		ctx.clip();
		ctx.strokeStyle = '#ffcb68';
		ctx.lineWidth = 3;
		ctx.beginPath();
		for (let col = 2; col < tileWidth + tileHeight; col += 10) {
			ctx.moveTo(col, 0);
			ctx.lineTo(col - tileHeight, tileHeight);
		}
		ctx.stroke();
		ctx.restore();
	}
}
