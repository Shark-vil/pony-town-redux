import { Component, Directive, ElementRef, HostListener, Input, OnChanges, OnDestroy, ViewChild } from '@angular/core';
import { PonyTownGame } from '../../../client/game';
import { isGameShortcut } from '../../../client/htmlUtils';
import * as icons from '../../../client/icons';
import { createAnEntity, hammer, broom, shovel, saw, placeableEntities, lindenFurniture, fencePieces } from '../../../common/entities';
import { releaseEntity } from '../../../common/entityUtils';
import { Action, ChatType, defaultDrawOptions, houseTiles, MAX_FLOOR_AREA, MapSlotRequest, WorldMap, Season, autoEnvironment, mapSeasons, mapTimes } from '../../../common/interfaces';
import { mockPaletteManager } from '../../../common/ponyInfo';
import { paletteSpriteSheet } from '../../../generated/sprites';
import { drawBatch } from '../../../graphics/contextSpriteBatch';
import { getTileColor } from '../../../common/colors';
import { colorToCSS } from '../../../common/color';

@Directive({ selector: 'canvas[furniturePreview]' })
export class FurniturePreview implements OnChanges {
	@Input() furniturePreview!: number;
	@Input() previewSeason?: Season;
	constructor(private element: ElementRef<HTMLCanvasElement>, private game: PonyTownGame) {
	}
	ngOnChanges() {
		const entity = createAnEntity(this.furniturePreview, 0, 0, 0, { buildSeason: this.previewSeason }, mockPaletteManager, this.game);
		if (entity.bounds && entity.draw) {
			const { x, y, w, h } = entity.bounds;
			const canvas = this.element.nativeElement;
			canvas.width = w;
			canvas.height = h;
			drawBatch(canvas, paletteSpriteSheet, undefined, batch => {
				batch.translate(-x, -y);
				entity.draw!(batch, defaultDrawOptions);
			});
		}
		releaseEntity(entity);
	}
}

@Component({
	selector: 'build-box',
	templateUrl: 'build-box.pug',
	styleUrls: ['build-box.scss'],
})
export class BuildBox implements OnDestroy {
	@ViewChild('search', { static: false }) search?: ElementRef<HTMLInputElement>;
	readonly icons = icons;
	readonly seasons = ['Auto', 'Spring', 'Summer', 'Fall', 'Winter'];
	readonly times = mapTimes;
	get environment() { return this.game.map.state.environment || autoEnvironment; }
	get seasonIndex() { return mapSeasons.indexOf(this.environment.season); }
	setEnvironment(key: 'time' | 'season' | 'tall', index: number | boolean) {
		const value = key === 'season' ? mapSeasons[Number(index)] : index;
		this.game.send(server => server.actionParam(Action.MapEnvironment, { key, value }));
	}
	readonly maxArea = MAX_FLOOR_AREA;
	readonly tabs = [
		{ name: 'Objects', icon: icons.faHammer },
		{ name: 'Floors', icon: icons.faDrawPolygon },
		{ name: 'Walls', icon: icons.faHashtag },
		{ name: 'Settings', icon: icons.faCog },
	];
	readonly categories = ['All', 'Linden', 'Indoor', 'Outdoor', 'Storage', 'Lights', 'Fences'];
	readonly floors = houseTiles.map(tile => ({ ...tile, color: colorToCSS(getTileColor(tile.type, this.game.season)) }));
	open = false;
	compact = false;
	tab = 'Objects';
	category = 'All';
	query = '';
	items = placeableEntities;
	slotMap?: WorldMap;
	slotNames: string[] = [];
	slotIndex = 0;
	slotName = '';
	slotMessage = '';
	slotBusy = false;
	private revision = 0;
	constructor(public game: PonyTownGame) {
		game.builder = this;
	}
	get tool() {
		const held = this.game.player && this.game.player.hold;
		if (held === hammer.type) return this.game.buildMode;
		if (held === broom.type) return 'remove';
		if (held === shovel.type) return 'floor';
		if (held === saw.type) return this.game.removeWalls ? 'remove-wall' : 'wall';
		return '';
	}
	get selectedType() {
		return this.tool === 'place' ? placeableEntities[this.game.placeEntity].type : undefined;
	}
	get seasonal() {
		return this.tool === 'place' && placeableEntities[this.game.placeEntity].seasonal;
	}
	seasonName(season?: Season) {
		return season === Season.Summer ? 'Summer' : season === Season.Winter ? 'Winter' : 'Auto';
	}
	filter(value: string, category = this.category) {
		this.category = category;
		this.query = value;
		const query = value.trim().toLowerCase();
		this.items = placeableEntities.filter(item => {
			if (!item.name.toLowerCase().includes(query)) return false;
			switch (category) {
				case 'Linden': return lindenFurniture.includes(item);
				case 'Outdoor': return /plant|rock|pumpkin|bench|lantern|fence/i.test(item.name);
				case 'Fences': return fencePieces.includes(item);
				case 'Indoor': return /table|chair|sofa|bed|desk|cabinet|nightstand|dresser|cushion|window|picture|bookshelf|tea/i.test(item.name);
				case 'Storage': return /box|barrel|crate|dresser|cabinet|bookshelf/i.test(item.name);
				case 'Lights': return /lantern/i.test(item.name);
				default: return true;
			}
		});
	}
	toggle() {
		this.open = !this.open;
		this.slotMap = undefined;
		if (!this.open) this.filter('', 'All');
	}
	show(tab: string) {
		this.slotMap = undefined;
		this.tab = tab;
		this.game.resetBuildMode();
		if (tab === 'Objects') this.object();
		if (tab === 'Floors') this.equip(Action.SwitchToTileTool, shovel.type);
		if (tab === 'Walls') this.equip(Action.SwitchToSaw, saw.type);
	}
	private equip(action: Action, type: number) {
		this.game.resetBuildMode();
		if (this.game.canBuild && this.game.player!.hold !== type)
			this.game.send(server => server.action(action));
	}
	object(mode: PonyTownGame['buildMode'] = 'place') {
		this.tab = 'Objects';
		this.equip(Action.SwitchToPlaceTool, hammer.type);
		this.game.buildMode = mode;
	}
	removeWall() {
		this.equip(Action.SwitchToSaw, saw.type);
		this.game.removeWalls = true;
	}
	remove() {
		this.tab = 'Objects';
		this.equip(Action.SwitchToBroom, broom.type);
	}
	select(type: number) {
		this.object();
		this.game.selectPlaceEntity(placeableEntities.findIndex(item => item.type === type));
	}
	history(redo: boolean) {
		this.game.resetBuildMode();
		this.game.send(server => server.action(redo ? Action.RedoBuild : Action.UndoBuild));
	}
	command(name: string, warning?: string) {
		if (this.game.canBuild && (!warning || window.confirm(warning)))
			this.game.send(server => server.say(0, '/' + name, ChatType.Say));
	}
	selectSlot(index: number) {
		this.slotIndex = index;
		this.slotName = this.slotNames[index] || '';
		this.slotMessage = '';
	}
	async manage(action: MapSlotRequest['action']) {
		const map = this.game.map;
		if (!this.game.canBuild || this.slotBusy) return;
		if (action === 'list') {
			this.slotMap = map;
			this.slotNames = [];
			this.selectSlot(0);
		} else if (map !== this.slotMap) return;
		const saved = this.slotNames[this.slotIndex];
		if (action === 'save' && saved && !window.confirm('Overwrite “' + saved + '”?')) return;
		if (action === 'load' && !window.confirm('Replace the current layout with “' + saved + '”?')) return;
		if (action === 'delete' && !window.confirm('Permanently delete “' + saved + '”?')) return;
		this.slotBusy = true;
		this.slotMessage = '';
		try {
			const result = await this.game.send(server => server.mapSlot({
				action, type: map.type, index: this.slotIndex, revision: this.revision, name: this.slotName,
			}));
			if (map !== this.game.map || map !== this.slotMap) return;
			if (!result) throw new Error('Disconnected');
			if (result.names) {
				this.slotNames = result.names;
				this.revision = result.revision!;
				this.selectSlot(result.index!);
			}
			this.slotMessage = result.message;
		} catch {
			this.slotMessage = 'Could not confirm the change. Reopen Manage maps.';
		} finally {
			this.slotBusy = false;
		}
	}
	putAway() {
		this.game.resetBuildMode();
		if (this.tool) this.game.send(server => server.action(Action.PutAwayTool));
	}
	@HostListener('window:blur')
	cancelFloor() {
		this.game.floorStart = undefined;
	}
	@HostListener('document:mouseup', ['$event'])
	mouseup(event: MouseEvent) {
		if (event.target !== document.getElementById('canvas')) this.cancelFloor();
	}
	@HostListener('mousedown', ['$event'])
	keepFocus(event: MouseEvent) {
		if ((event.target as HTMLElement).closest('button')) {
			if (this.search) this.search.nativeElement.blur();
			event.preventDefault();
		}
	}
	@HostListener('document:keydown', ['$event'])
	keydown(event: KeyboardEvent) {
		if (!this.game.canBuild || this.game.editingActions || !isGameShortcut(event)) return;

		if (event.key === 'Tab') {
			if (!event.repeat) this.toggle();
		} else if ((this.open || this.tool) && event.key === 'Escape') {
			if (this.open) this.toggle();
			this.putAway();
		} else if (this.open && this.search && event.key === 'Enter') {
			this.search.nativeElement.focus();
		} else {
			switch (event.code) {
				case 'KeyF': this.object(); break;
				case 'KeyG': this.remove(); break;
				case 'KeyQ': this.show('Floors'); break;
				case 'KeyT': this.show('Walls'); break;
				case 'KeyV': this.object('move'); break;
				case 'KeyZ': if (!event.repeat) this.history(false); break;
				case 'KeyY': if (!event.repeat) this.history(true); break;
				default: return;
			}
		}
		event.preventDefault();
		event.stopPropagation();
	}
	ngOnDestroy() {
		this.game.builder = undefined;
		this.game.resetBuildMode();
	}
}
