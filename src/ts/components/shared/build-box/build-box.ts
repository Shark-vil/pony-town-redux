import { ChangeDetectionStrategy, Component, Directive, ElementRef, HostListener, Input, OnChanges, OnDestroy, ViewChild } from '@angular/core';
import { PonyTownGame } from '../../../client/game';
import { canParty, isPartyLeader } from '../../../client/partyUtils';
import { TILE_MAP_MAP } from '../../../common/terrain';
import { isGameShortcut } from '../../../client/htmlUtils';
import * as icons from '../../../client/icons';
import { hammer, broom, shovel, saw, placeableEntities, PlaceableEntity, woodenWalls } from '../../../common/entities';
import { createAnEntity } from '../../../client/entities';
import { releaseEntity } from '../../../client/pony';
import {
	PartyPermission, Action, ChatType, houseTiles, MAX_FLOOR_AREA, MapSlotRequest, MapType, Season, autoEnvironment,
	mapSeasons, mapTimes, mapSlotCounts, TileType
} from '../../../common/interfaces';
import { WorldMap } from '../../../client/interfaces';
import { defaultDrawOptions } from '../../../client/ponyHelpers';
import { fabrics, hasFabric, directions, floorId, floorMaterials, floorFinishes, wallMaterials, plainWood, Swatch, isTallWall } from '../../../common/buildMaterials';
import { drawFloor, drawWall } from '../../../client/buildPatterns';
import { mockPaletteManager } from '../../../graphics/paletteManager';
import { paletteSpriteSheet } from '../../../generated/sprites';
import { drawBatch } from '../../../graphics/contextSpriteBatch';
import { WHITE } from '../../../common/colors';
import { colorToCSS } from '../../../common/color';

interface Card {
	name: string;
	items: PlaceableEntity[];
	floor?: TileType;
	wall?: number;
	colors: Swatch[];
	choice: number;
	season?: Season;
	height: number;
	fabric?: number;
	direction?: number;
}

function objectCards() {
	const cards: Card[] = [];
	for (const item of placeableEntities) {
		const group = cards.find(c => item.rotatedType === c.items[0].type || (item.variant && item.variant !== 'small-crate' && item.variant === c.items[0].variant));
		if (group) {
			group.name = group.name.replace(/ \([^)]+\)$/, '');
			group.items.push(item);
		} else cards.push({
			name: item.name,
			items: [item], colors: hasFabric(item.variant) ? fabrics : [], choice: 0, height: 0,
		});
	}
	const first = ['Small table', 'Large table', 'Long table', 'Bed', 'Cushion', 'Cushioned seat', 'Armchair', 'Sofa', 'Dresser'];
	const rank = (card: Card) => first.includes(card.name) ? first.indexOf(card.name) : first.length;
	return cards.sort((a, b) => rank(a) - rank(b));
}

const filters = [
	{ name: 'All Objects', cover: 'Box of fruits', test: /./ },
	{ name: 'Indoor', cover: 'Small table', test: /table|chair|sofa|bed|desk|cabinet|nightstand|dresser|cushion|pillow|window|picture|bookshelf|tea/i },
	{ name: 'Wall Items', cover: 'Window', test: /window|picture|wall lantern/i },
	{ name: 'Outdoor', cover: 'Wooden fence', test: /bench|fence|lantern post|snowpony|pile/i },
	{ name: 'Food & Storage', cover: 'Box of lanterns', test: /box|barrel|crate|cookie|tea|basket|apple|orange|pear|banana|mango|lemon|lime|carrot|grapes|candy/i },
	{ name: 'Nature', cover: 'Large plant', test: /rock|plant|clover|pumpkin|sapling|tree|pine|leaves|crystal|sand pile|snow pile/i },
	{ name: 'Gardening', cover: 'Rose planter', test: /plant|flower|sapling|tree|pine/i },
	{ name: 'Tools & Smithing', cover: 'Pickaxe', test: /hammer|saw|shovel|pickaxe|rake|toolbox/i },
	{ name: 'Lights', cover: 'Torch (lit)', test: /lantern|torch/i },
	{ name: 'Lantern posts', cover: 'Lantern post', test: /lantern post/i },
	{ name: 'Holiday', cover: 'Box of gifts', test: /jack-o|gift|snowpony|snow pile|holly|mistletoe|basket|candy cane/i },
];

@Directive({ standalone: false, selector: 'canvas[furniturePreview]' })
export class FurniturePreview implements OnChanges {
	@Input() furniturePreview?: number;
	@Input() floorPreview?: TileType;
	@Input() wallPreview?: number;
	@Input() previewColor = 0;
	@Input() fabric = 0;
	@Input() direction = 0;
	@Input() tallWall = false;
	@Input() previewSeason?: Season;
	@Input() mapSeason!: Season;
	constructor(private element: ElementRef<HTMLCanvasElement>, private game: PonyTownGame) {}
	ngOnChanges() {
		const canvas = this.element.nativeElement;
		if (this.floorPreview !== undefined) {
			const type = this.floorPreview;
			const finish = floorFinishes[floorId(type, this.previewColor)];
			canvas.width = 32;
			canvas.height = 24;
			drawBatch(canvas, paletteSpriteSheet, undefined, batch => {
				if (finish) drawFloor(batch, finish, 0, 0, 15, this.mapSeason);
				else if (this.game.tileSets) {
					const set = this.game.tileSets[type === TileType.Water ? 2 : type === TileType.Ice ? 8 :
						type === TileType.Wood ? 3 : type === TileType.Stone || type === TileType.Stone2 ? type : 1];
					batch.drawSprite(set.sprites[type === TileType.Dirt ? TILE_MAP_MAP[47] : 0], WHITE, set.palette, 0, 0);
				}
			});
			return;
		}
		if (this.wallPreview !== undefined && this.wallPreview !== 2) {
			const style = { ...plainWood, material: this.wallPreview, color: this.previewColor, season: this.previewSeason || 0 };
			canvas.width = 48;
			const tall = this.tallWall;
			canvas.height = style.material < 2 ? 30 : tall ? 81 : 22;
			drawBatch(canvas, paletteSpriteSheet, undefined, batch => {
				const y = canvas.height - 2;
				drawWall(batch, style, 16, 24, y, tall, this.mapSeason);
				drawWall(batch, style, 4, 8, y, tall, this.mapSeason);
				drawWall(batch, style, 1, 40, y, tall, this.mapSeason);
			});
			return;
		}
		const type = this.wallPreview === 2 ? (this.tallWall ? woodenWalls.wallH.type : woodenWalls.wallHShort.type) : this.furniturePreview;
		if (!type) return;
		const entity = createAnEntity(type, 0, 0, 0, {
			buildSeason: this.previewSeason, buildColor: this.fabric, buildDirection: this.direction,
		}, mockPaletteManager, this.game);
		if (entity.bounds && entity.draw) {
			const { x, y, w, h } = entity.bounds;
			canvas.width = w;
			canvas.height = h;
			drawBatch(canvas, paletteSpriteSheet, undefined, batch => {
				batch.translate(-x, -y);
				entity.draw!(batch, { ...defaultDrawOptions, season: this.mapSeason });
			});
		}
		releaseEntity(entity);
	}
}

@Component({
	standalone: false,
	changeDetection: ChangeDetectionStrategy.Eager,
	selector: 'build-box',
	templateUrl: 'build-box.pug',
	styleUrls: ['build-box.scss'],
})
export class BuildBox implements OnDestroy {
	@ViewChild('search', { static: false }) search?: ElementRef<HTMLInputElement>;
	@ViewChild('strip', { static: false }) strip?: ElementRef<HTMLElement>;
	readonly icons = icons;
	readonly seasons = ['Auto', 'Spring', 'Summer', 'Fall', 'Winter'];
	readonly times = mapTimes;
	readonly plantSeasons = [undefined, Season.Summer, Season.Autumn, Season.Winter];
	readonly objectSeasons = [undefined, Season.Summer, Season.Winter];
	readonly heights = ['Auto', 'Short', 'Tall'];
	readonly isTallWall = isTallWall;
	readonly colorCSS = colorToCSS;
	get maxArea() {
		const { map } = this.game;
		if (map.type !== MapType.Island) return MAX_FLOOR_AREA;
		const { floorBounds, protectedFloors } = map;
		return floorBounds ? floorBounds.w * floorBounds.h - (protectedFloors?.size || 0) : map.width * map.height;
	}
	readonly tabs = [
		{ name: 'Objects', icon: icons.faHammer },
		{ name: 'Floors', path: 'M22 1l7 7-4 4-5 1-8 8 2 2-6 6Q0 32 2 23l6-6 2 2 8-8 1-6zM22 5l-1 4 4-1z' },
		{ name: 'Walls', path: 'M3 21L23 2l5 4-2 1 1 2-3 1 1 2-3 1 1 2-3 1 1 2-3 1 1 2-3 1 1 2-5 4-3 2-8-7zM4 23l5 4 2-2-5-4z' },
		{ name: 'Settings', icon: icons.faCog },
	];
	readonly objects = objectCards();
	readonly categories = filters.map(f => ({ ...f, type: this.objects.find(c => c.name === f.cover)!.items[0].type }));
	readonly floors: Card[] = floorMaterials.map(f => ({ ...f, floor: f.type, choice: 0, height: 0, items: [] }));
	readonly walls: Card[] = wallMaterials.map((w, i) => ({ ...w, wall: i, choice: 0, height: 0, items: [] }));
	readonly options = [
		{ key: 'color', title: 'Color', icon: icons.faPaintBrush },
		{ key: 'rotation', title: 'Rotation', icon: icons.faSync },
		{ key: 'season', title: 'Season', icon: icons.faCalendar },
		{ key: 'height', title: 'Height', icon: icons.faExchangeAlt },
	];
	open = false;
	compact = false;
	tab = 'Objects';
	category = '';
	query = '';
	items: Card[] = [];
	popup?: Card;
	option = '';
	pickerX?: number;
	pickerBottom?: number;
	pickerMaxHeight?: number;
	slotMap?: WorldMap;
	confirmNewIsland = false;
	slotNames: string[] = [];
	readonly slotLevels = Array.from({ length: mapSlotCounts[4] }, (_, index) => mapSlotCounts.findIndex(n => index < n));
	slotIndex = -1;
	slotName = '';
	slotMessage = '';
	slotBusy = false;
	private revision = 0;
	constructor(public game: PonyTownGame) {
		game.builder = this;
		this.syncSelection();
		window.addEventListener('mouseup', this.mouseup, true);
	}
	get managesMap() { return this.game.map.useOwnMap || !this.game.party || isPartyLeader(this.game); }
	get canSave() { return this.managesMap || canParty(this.game, PartyPermission.Save); }
	get canLoad() { return this.managesMap || canParty(this.game, PartyPermission.Load); }
	get canLock() { return this.managesMap || canParty(this.game, PartyPermission.Lock); }
	get onIsland() { return this.game.map.type === MapType.Island; }
	switchMap() {
		this.putAway();
		this.game.send(server => server.actionParam(Action.UseOwnMap, !this.game.map.useOwnMap));
	}
	get environment() { return this.game.map.state.environment || autoEnvironment; }
	get seasonIndex() { return mapSeasons.indexOf(this.environment.season); }
	setEnvironment(key: 'time' | 'season' | 'tall', index: number | boolean) {
		const value = key === 'season' ? mapSeasons[Number(index)] : index;
		if (this.managesMap) this.game.send(server => server.actionParam(Action.MapEnvironment, { key, value }));
	}
	get tool() {
		const held = this.game.heldBuildTool;
		if (held === hammer.type) return this.game.buildMode;
		if (held === broom.type) return 'remove';
		if (held === shovel.type) return 'floor';
		if (held === saw.type) return this.game.removeWalls ? 'remove-wall' : 'wall';
		return '';
	}
	get selectedType() {
		return this.tool === 'place' ? placeableEntities[this.game.placeEntity].type : undefined;
	}
	get root() { return this.tab === 'Objects' && !this.category && !this.query; }
	seasonName(season?: Season | 0) {
		return season === Season.Summer ? 'Summer' : season === Season.Autumn ? 'Fall' : season === Season.Winter ? 'Winter' : 'Auto';
	}
	filter(value: string, category = '') {
		this.popup = undefined;
		this.category = category;
		if (this.tab === 'Settings' && value) this.tab = 'Objects';
		this.query = value;
		const query = value.trim().toLowerCase();
		const group = this.categories.find(c => c.name === category);
		const cards = this.tab === 'Floors' ? this.floors : this.tab === 'Walls' ? this.walls : this.objects;
		this.items = cards.filter(c => (!group || group.test.test(c.name)) &&
			(c.name.toLowerCase().includes(query) || c.items.some(i => i.name.toLowerCase().includes(query)) ||
				(query === 'cushion' && /pillow/i.test(c.name))));
		if (this.strip) this.strip.nativeElement.scrollLeft = 0;
	}
	scroll(event: WheelEvent) {
		const row = event.currentTarget as HTMLElement;
		if (event.deltaY && !event.deltaX && row.scrollWidth > row.clientWidth) {
			row.scrollLeft += event.deltaY;
			event.preventDefault();
		}
	}
	has(card: Card, key: string) {
		const first = card.items[0];
		if (key === 'season') return card.wall !== undefined ? card.wall < 2 : !!(first && first.seasonal);
		if (key === 'height') return card.wall !== undefined && card.wall >= 2;
		if (key === 'rotation') return !!(first && (first.rotatedType || directions(first)));
		return card.colors.length > 0 || !!(first && first.variant && card.items.length > 1);
	}
	expand(card: Card, key: string, source: EventTarget | null) {
		if (!(source instanceof HTMLElement)) return;
		this.popup = this.popup === card && this.option === key ? undefined : card;
		this.option = key;
		this.resetPickerPosition();
		if ((this.compact || card.wall !== undefined) && window.innerWidth > 820 && window.innerHeight > 520) {
			const rect = source.closest('.card-wrap')!.getBoundingClientRect();
			const half = card.wall !== undefined && card.colors.length <= 14 ? 154 : 255;
			this.pickerX = Math.max(half + 8, Math.min(window.innerWidth - half - 8, rect.right - 16));
			this.pickerBottom = window.innerHeight - rect.top;
			if (this.compact) this.pickerMaxHeight = rect.top - 8;
		}
	}
	@HostListener('window:resize')
	resetPickerPosition() {
		this.pickerX = this.pickerBottom = this.pickerMaxHeight = undefined;
	}
	@HostListener('document:pointerdown', ['$event'])
	dismissPicker(event: PointerEvent) {
		if (this.popup && !(event.target as HTMLElement).closest('.picker,.variants,.dense-options')) this.popup = undefined;
		// Canvas mousedown prevents the browser from clearing focus on the previous HUD control.
		if (event.target === document.getElementById('canvas') && !this.slotMap && !document.body.classList.contains('modal-open')) {
			const active = document.activeElement as HTMLElement | null;
			if (active && active !== document.body && !active.closest('chat-box')) active.blur();
		}
	}
	applyWall(card: Card) {
		this.choose(card);
		this.popup = card;
	}
	selected(card: Card) {
		if (card.wall !== undefined) return this.tool === 'wall' && card.wall === this.game.wall.material;
		if (card.floor !== undefined) return this.tool === 'floor' && houseTiles[this.game.placeTile].type === card.floor;
		return card.items.some(i => i.type === this.selectedType);
	}
	orientation(card: Card) {
		if (card.items.length && card.items[0].mirror) return ['Left', 'Right'];
		const variant = card.items[0] && card.items[0].variant;
		if (variant === 'corner-sofa') return ['Top-left', 'Top-right', 'Bottom-right', 'Bottom-left'];
		if (variant === 'large-pillow' || variant === 'small-pillow')
			return ['1', '2', '3', '4', '5', '6'].slice(0, directions(card.items[0]));
		if (variant && variant.includes('blanket')) return ['Left', 'Right'];
		const count = directions(card.items[0]);
		if (count === 3) return ['Front', 'Vertical', 'Back'];
		return count === 4 ? ['Front', 'Right', 'Back', 'Left'] : count === 2 ? ['Horizontal', 'Vertical'] : [];
	}
	cycleWall(reverse: boolean) {
		const i = (this.game.wall.material + this.walls.length + (reverse ? -1 : 1)) % this.walls.length;
		this.choose(this.walls[i]);
	}
	private cycleColor() {
		const card = this.tool === 'wall' ? this.walls[this.game.wall.material] :
			this.floors.find(c => c.floor === houseTiles[this.game.placeTile].type);
		if (card && card.colors.length) this.chooseColor(card, (card.choice + 1) % card.colors.length);
	}
	syncSelection() {
		const style = this.game.wall;
		const wall = this.walls[style.material];
		wall.choice = style.color;
		wall.height = style.height;
		wall.season = style.season || undefined;
		const item = placeableEntities[this.game.placeEntity];
		const selected = this.objects.find(c => c.items.includes(item));
		if (selected) {
			selected.choice = selected.items.indexOf(item);
			selected.season = this.game.placeSeason;
			selected.fabric = this.game.placeColor;
			selected.direction = this.game.placeDirection;
		}
		const floor = this.floors.find(c => c.floor === houseTiles[this.game.placeTile].type);
		if (floor) floor.choice = this.game.floorColor;
	}
	chooseColor(card: Card, index: number) {
		if (card.items.length) card.fabric = index + 1;
		else card.choice = index;
		if (card.wall !== undefined && this.popup === card) this.applyWall(card);
		else this.choose(card);
	}
	chooseVariant(card: Card, index: number) {
		const rotated = card.items[card.choice].rotatedType === card.items[index].type;
		card.fabric = 0;
		card.choice = index;
		this.choose(card);
		this.game.playEffect(rotated ? 'rotate' : 'click');
	}
	chooseDirection(card: Card, direction: number) {
		const rotated = (card.direction || 0) !== direction;
		card.direction = direction;
		this.choose(card);
		this.game.playEffect(rotated ? 'rotate' : 'click');
	}
	choose(card: Card) {
		this.popup = undefined;
		if (card.wall !== undefined) {
			this.game.wall = { material: card.wall, color: card.choice, height: card.height, season: card.season || 0 };
			this.equip(Action.SwitchToSaw, saw.type);
		} else if (card.floor !== undefined) {
			this.game.placeTile = houseTiles.findIndex(t => t.type === card.floor);
			this.game.floorColor = card.choice;
			this.equip(Action.SwitchToTileTool, shovel.type);
		} else {
			this.object();
			this.game.selectPlaceEntity(placeableEntities.indexOf(card.items[card.choice]), card.season, card.fabric, card.direction);
		}
	}
	toggle() {
		this.open = !this.open;
		this.slotMap = undefined;
		this.confirmNewIsland = false;
		this.popup = undefined;
		if (!this.open) this.filter('');
	}
	show(tab: string) {
		this.slotMap = undefined;
		this.tab = tab;
		this.filter('');
		this.game.resetBuildMode();
		if (tab === 'Objects') this.object();
		if (tab === 'Floors') this.equip(Action.SwitchToTileTool, shovel.type);
		if (tab === 'Walls') this.equip(Action.SwitchToSaw, saw.type);
	}
	private equip(action: Action, type: number) {
		this.popup = undefined;
		this.game.resetBuildMode();
		this.game.equipBuildTool(action, type);
	}
	object(mode: PonyTownGame['buildMode'] = 'place') {
		this.equip(Action.SwitchToPlaceTool, hammer.type);
		this.game.buildMode = mode;
	}
	removeWall() {
		this.equip(Action.SwitchToSaw, saw.type);
		this.game.removeWalls = true;
	}
	remove() {
		this.equip(Action.SwitchToBroom, broom.type);
	}
	openMaps() {
		this.open = true;
		this.show('Settings');
		this.manage('list');
	}
	newIsland() {
		if (!this.managesMap || !this.onIsland || !this.confirmNewIsland) return;
		this.confirmNewIsland = false;
		this.manage('new');
	}
	dismissMaps() {
		if (this.confirmNewIsland) this.confirmNewIsland = false;
		else this.toggle();
	}
	history(redo: boolean) {
		this.popup = undefined;
		this.game.moveId = undefined;
		this.cancelStroke();
		this.game.send(server => server.action(redo ? Action.RedoBuild : Action.UndoBuild));
	}
	command(name: string, warning?: string) {
		if (this.game.canBuild && (!warning || window.confirm(warning)))
			this.game.send(server => server.say(0, '/' + name, ChatType.Say));
	}
	selectSlot(index: number) {
		this.slotIndex = index;
		this.slotName = this.slotNames[index] || (index >= 0 ? 'Map ' + (index + 1) : '');
		this.slotMessage = '';
	}
	async manage(action: MapSlotRequest['action']) {
		const map = this.game.map;
		if (!this.game.canBuild || this.slotBusy) return;
		if (action === 'list') {
			this.putAway();
			this.confirmNewIsland = false;
			this.slotMap = map;
			this.slotNames = [];
			this.selectSlot(-1);
		} else if (map !== this.slotMap) return;
		const saved = this.slotNames[this.slotIndex];
		if (action === 'save' && saved && !window.confirm('Overwrite “' + saved + '”?')) return;
		if (action === 'load' && !window.confirm('Replace the current layout with “' + saved + '”?')) return;
		if (action === 'delete' && !window.confirm('Permanently delete “' + saved + '”?')) return;
		this.slotBusy = true;
		this.slotMessage = '';
		try {
			const result = await this.game.send(server => server.mapSlot({
				action, type: map.type, index: Math.max(this.slotIndex, 0), revision: this.revision, name: this.slotName,
			}));
			if (map !== this.game.map || map !== this.slotMap) return;
			if (!result) throw new Error('Disconnected');
			if (result.names) {
				this.slotNames = result.names;
				this.revision = result.revision!;
				this.selectSlot(action === 'list' ? -1 : result.index!);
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
		if (this.tool) this.game.equipBuildTool(Action.PutAwayTool, 0);
	}
	@HostListener('window:blur')
	cancelStroke() {
		this.game.wallStart = undefined;
		this.game.floorStart = undefined;
	}
	hoverButton(event: PointerEvent) {
		if (event.pointerType !== 'mouse' || event.buttons || !this.game.uiSoundsEnabled ||
			!(event.target instanceof Element) || !document.hasFocus()) return;
		const button = event.target.closest('button');
		if (!button || button.matches(':disabled') ||
			(event.relatedTarget instanceof Node && button.contains(event.relatedTarget))) return;

		this.game.playEffect('hover');
	}
	private mouseup = (event: MouseEvent) => {
		if (event.button === 0 && event.target !== document.getElementById('canvas')) this.cancelStroke();
	}
	@HostListener('mousedown', ['$event'])
	keepFocus(event: MouseEvent) {
		if (!this.slotMap && (event.target as HTMLElement).closest('button')) {
			if (this.search) this.search.nativeElement.blur();
			event.preventDefault();
		}
	}
	stopButtonKey(event: Event) {
		if (event.target instanceof HTMLButtonElement) event.stopPropagation();
	}
	@HostListener('document:keydown', ['$event'])
	keydown(event: KeyboardEvent) {
		if (!this.game.canBuild || this.game.editingActions || !isGameShortcut(event, true)) return;
		// A click on a menu heading can leave the page body focused while the menu stays open.
		if (document.querySelector('.dropdown-menu.show')) return;
		if (this.slotMap && event.key !== 'Escape') return;

		if (event.key === 'Tab') {
			if (!event.repeat) this.toggle();
		} else if ((this.open || this.tool) && event.key === 'Escape') {
			if (this.popup) this.popup = undefined;
			else if (this.slotMap) this.dismissMaps();
			else {
				if (this.open) this.toggle();
				this.putAway();
			}
		} else if (this.open && this.search && event.key === 'Enter') {
			this.search.nativeElement.focus();
		} else {
			switch (event.code) {
				case 'Space':
					if (this.tool !== 'floor' && this.tool !== 'wall') return;
					if (!event.repeat) this.cycleColor();
					break;
				case 'KeyF': this.object(); break;
				case 'KeyG': this.remove(); break;
				case 'KeyQ': this.show('Floors'); break;
				case 'KeyT': this.show('Walls'); break;
				case 'KeyV': this.object('move'); break;
				case 'KeyR':
					if (this.tool !== 'place' || this.popup) return;
					if (!event.repeat) this.game.rotatePlaceEntity();
					break;
				case 'KeyZ': if (!event.repeat) this.history(false); break;
				case 'KeyY': if (!event.repeat) this.history(true); break;
				default: return;
			}
		}
		event.preventDefault();
		event.stopPropagation();
	}
	ngOnDestroy() {
		window.removeEventListener('mouseup', this.mouseup, true);
		this.game.builder = undefined;
		this.game.resetBuildMode();
	}
}
