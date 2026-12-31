import { ChangeDetectorRef, ChangeDetectionStrategy, Component, ElementRef, HostListener, NgZone, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { saveAs } from 'file-saver';
import { tileHeight, tileWidth, WATER_FPS, WATER_HEIGHT } from '../../../common/constants';
import { getEntityKeys } from '../../../common/entities';
import { Point, Rect, Season, TileType } from '../../../common/interfaces';
import { HOUR_LENGTH, isNight } from '../../../common/timeUtils';
import { TRADER_FILE_BYTES } from '../../../common/trader';
import { containsPoint, loopingFrame } from '../../../common/utils';
import { selectedPack } from '../../../generated/pack';
import { faHome } from '../../../client/icons';
import { isKeyEventInvalid } from '../../../client/input/keyboard';
import {
	exportSpriteProject, exportSpriteProjectSource, layerOptions, layersOf, MAX_SPRITE_PROJECT_BYTES,
	SpriteLayer, SpriteProjectBox,
} from '../../../client/spriteProject';
import { loadAndInitSpriteSheets } from '../../../client/spriteUtils';
import { loadTerrain } from '../../../client/terrainData';
import { StudioAtlas } from '../../../client/studioAtlas';
import { StudioDraft } from '../../../client/studioDraft';
import { regions, stageX, stageY, StudioPreview, StudioTest } from '../../../client/studioPreview';

type Tab = 'layers' | 'regions' | 'effects' | 'trader';
type BoxKind = SpriteProjectBox['type'];
const storageKey = 'redux-studio-v1-' + selectedPack.fingerprint;

@Component({
	standalone: false,
	changeDetection: ChangeDetectionStrategy.Eager,
	selector: 'tools-studio',
	templateUrl: 'tools-studio.pug',
	styleUrls: ['tools-studio.scss'],
})
export class ToolsStudio implements OnInit, OnDestroy {
	@ViewChild('canvas', { static: true }) canvas!: ElementRef<HTMLCanvasElement>;
	readonly homeIcon = faHome;
	readonly pack = selectedPack;
	readonly atlas = new StudioAtlas();
	readonly draft = new StudioDraft(this.atlas, this.pack.fingerprint);
	readonly regions = regions;
	readonly seasons = [Season.Spring, Season.Summer, Season.Autumn, Season.Winter];
	readonly terrains = [TileType.Grass, TileType.Sand, TileType.Water, TileType.Ice, TileType.Wood];
	readonly tabs: Tab[] = ['layers', 'regions', 'effects', 'trader'];
	readonly tests: StudioTest[] = ['edit', 'walk', 'fly', 'pony', 'bat'];
	readonly kinds = Object.keys(regions) as BoxKind[];
	readonly libraryLists = ['sprites', 'objects'] as const;
	readonly origins = ['ox', 'oy'] as const;
	readonly lightFields = ['x', 'y', 'radius'] as const;
	readonly regionFields = ['x', 'y', 'w', 'h'] as const;
	readonly grips = ['x', 'y', 'batX', 'batY'] as const;
	readonly palettes = ['spring', 'autumn', 'winter'] as const;
	ru = navigator.language.startsWith('ru');
	tab: Tab = 'layers';
	test: StudioTest = 'edit';
	season = Season.Summer;
	terrain = TileType.Grass;
	hour = 12;
	guides = true;
	scale = 2;
	layerIndex = 0;
	boxId = '';
	kind: BoxKind = 'colliderRect';
	drawing = false;
	list: 'sprites' | 'objects' = 'sprites';
	search = '';
	results: string[] = [];
	object = '';
	preview?: StudioPreview;
	error = '';
	notice = '';
	saved = false;
	playing = false;
	active = false;
	time = 0;
	private drag?: { pointer: number; start: Point; revision: number; resize: boolean };
	private animation = 0;
	private disposed = false;
	private importId = 0;

	constructor(private zone: NgZone, private cd: ChangeDetectorRef) {}
	t(en: string, ru: string) { return this.ru ? ru : en; }
	get tabLabels() { return this.ru ? ['Слои', 'Области', 'Эффекты', 'Торговец'] : ['Layers', 'Regions', 'Effects', 'Trader']; }
	get testLabels() { return this.ru ? ['Правка', 'Шаг', 'Полёт', 'Пони', 'Летучая мышь'] : ['Edit', 'Walk', 'Fly', 'Pony grip', 'Bat grip']; }
	regionLabel(type: BoxKind) { return regions[type][this.ru ? 2 : 1]; }
	get project() { return this.draft.project; }
	get trader() { return this.draft.trader; }
	get layers() { return layersOf(this.project); }
	get layer() { return this.layers[this.layerIndex] || this.project; }
	get entry() {
		const key = this.layer.spriteKey;
		return key === null ? { frames: undefined, paletteCount: 1 } : this.atlas.entries.get(key)!;
	}
	get box() { return this.project.boxes.find(b => b.id === this.boxId); }
	get isTrader() { return this.tab === 'trader'; }
	get target() { return this.isTrader ? this.trader.sprite : this.object; }
	get source() { return this.atlas.objectArt(this.target, this.season); }
	get hasActive() { return this.layers.some(l => !!l.active); }
	get activeClip() { return this.project.autoLight ? isNight(HOUR_LENGTH * this.hour) : this.active; }
	get clip() { return (this.activeClip && this.layer.active) || this.layer; }
	get motion() { return this.tab === 'effects' && !this.target ? this.project.bobbing : undefined; }
	get firstFrame() { return this.preview?.timing || this.target || this.motion ? 0 : this.clip.first || 0; }
	get frameRate() { return this.preview?.timing?.fps ?? this.motion?.fps ?? this.layer.fps; }
	get frames() {
		if (this.preview?.timing) return this.preview.timing.frames;
		if (this.target) return 1;
		return this.motion?.values.length ?? (this.clip.last ?? (this.entry.frames || 1) - 1) - this.firstFrame + 1;
	}
	get frame() { return loopingFrame(this.time, this.frameRate, this.frames) + this.firstFrame; }
	get testing() { return this.test === 'walk' || this.test === 'fly'; }

	async ngOnInit() {
		this.filter();
		try {
			const text = localStorage.getItem(storageKey);
			if (text) {
				this.draft.recover(text);
				this.notice = this.t('Draft recovered', 'Черновик восстановлен');
				this.saved = true;
			}
		} catch (e) {
			this.error = e.message || this.t('Cannot recover this draft.', 'Не удалось восстановить черновик.');
		}
		const loaded = await loadAndInitSpriteSheets();
		if (this.disposed) return;
		this.cd.markForCheck();
		if (!loaded) {
			this.error = this.t('The selected atlas failed to load.', 'Не удалось загрузить атлас.');
			return;
		}
		loadTerrain();
		this.preview = new StudioPreview(this.canvas.nativeElement, this.atlas);
		this.refresh();
	}
	ngOnDestroy() {
		this.disposed = true;
		this.pause();
		this.preview?.dispose();
	}
	private save() {
		try {
			localStorage.setItem(storageKey, this.draft.saved);
			this.saved = true;
		} catch {
			this.saved = false;
			this.error = this.t('Autosave failed. Export a copy now.', 'Автосохранение недоступно. Скачайте копию.');
		}
	}
	private change(apply: () => void) {
		this.error = this.notice = '';
		const before = this.draft.revision;
		try {
			apply();
			if (before !== this.draft.revision) this.save();
		} catch (e) {
			this.error = e.message;
		}
		if (this.layerIndex >= this.layers.length) this.layerIndex = 0;
		if (!this.box) this.boxId = this.project.boxes[0]?.id || '';
		this.refresh();
	}
	private edit(apply: () => void) {
		this.object = '';
		this.change(() => this.draft.edit(apply));
	}
	step(forward: boolean) {
		this.object = '';
		this.change(() => this.draft.step(forward));
	}
	field(data: object, field: string, event: Event, optional = false) {
		const input = event.target as HTMLInputElement;
		const prior = Reflect.get(data, field);
		this.edit(() => {
			if (!input.value && optional) Reflect.deleteProperty(data, field);
			else Reflect.set(data, field, input.type === 'number' ? input.valueAsNumber : input.value);
		});
		if (this.error) input.value = String(prior ?? '');
	}
	check(data: object, key: string, checked: boolean) {
		this.edit(() => Reflect.set(data, key, checked));
	}
	heights(event: Event) {
		const input = event.target as HTMLInputElement;
		const values = input.value.split(',').map(s => /^-?\d{1,2}$/.test(s.trim()) ? Number(s) : NaN);
		this.edit(() => this.project.bobbing!.values = values);
		input.value = this.project.bobbing!.values.join(', ');
	}
	toggleEffect(key: 'light' | 'grip' | 'bobbing', on: boolean) {
		this.edit(() => {
			if (!on) {
				delete this.project[key];
				if (key === 'light') delete this.project.autoLight;
			} else if (key === 'light') this.project.light = { x: 0, y: -12, radius: 40, color: '#ffca73', glow: true };
			else if (key === 'bobbing') this.project.bobbing = { fps: WATER_FPS, values: WATER_HEIGHT.slice() };
			else this.project.grip = { x: 29, y: 47, batX: 0, batY: 14 };
		});
	}

	async load(input: HTMLInputElement) {
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		const ticket = ++this.importId;
		const { revision } = this.draft;
		const trader = this.isTrader;
		try {
			if (file.size > (trader ? TRADER_FILE_BYTES : MAX_SPRITE_PROJECT_BYTES))
				throw new Error(trader ? this.t('Trader exceeds 4 KiB.', 'Файл торговца больше 4 КиБ.') :
					this.t('Project exceeds 64 KiB.', 'Файл проекта больше 64 КиБ.'));
			const text = await file.text();
			if (ticket !== this.importId || this.disposed) return;
			if (revision !== this.draft.revision || trader !== this.isTrader)
				throw new Error(this.t('Draft changed. Reopen the file.', 'Черновик изменён. Откройте файл ещё раз.'));
			this.change(() => {
				this.draft.import(text, trader);
				this.object = '';
				this.layerIndex = this.time = 0;
				this.boxId = '';
				this.notice = this.t('Loaded ', 'Загружен ') + file.name;
				this.start('edit');
			});
		} catch (e) {
			if (ticket === this.importId && !this.disposed) this.error = e.message;
		} finally {
			if (!this.disposed) this.cd.markForCheck();
		}
	}
	download(kind: 'project' | 'catalog' | 'view') {
		this.error = '';
		try {
			if (this.isTrader) {
				saveAs(new Blob([JSON.stringify(this.trader, null, '\t') + '\n'], { type: 'application/json' }), this.trader.id + '.trader.json');
			} else if (kind === 'project') {
				const text = exportSpriteProject(this.project, this.atlas.lookup);
				saveAs(new Blob([text], { type: 'application/json' }), this.project.name.replace(/:/g, '-') + '.sprite.json');
			} else {
				if (getEntityKeys().includes(this.project.name))
					throw new Error(this.t('This object key is already registered.', 'Ключ этого объекта уже зарегистрирован.'));
				const source = exportSpriteProjectSource(this.project, this.atlas.lookup)[kind];
				saveAs(new Blob([source], { type: 'text/plain' }), 'studio-' + kind + '.ts');
			}
		} catch (e) {
			this.error = e.message;
		}
	}

	selectTab(tab: Tab) {
		this.tab = tab;
		this.drawing = false;
		this.object = this.search = '';
		this.filter();
		this.start('edit');
		this.refresh();
	}
	filter() {
		const keys = this.isTrader ? this.atlas.traders.keys() :
			this.list === 'sprites' ? this.atlas.entries.keys() : this.atlas.objects.keys();
		const query = this.search.trim().toLowerCase();
		this.results = Array.from(keys).filter(key => key.toLowerCase().includes(query) ||
			(this.list === 'objects' && this.atlas.matchesSprite(key, query))).sort();
	}
	select(key: string) {
		if (this.isTrader) this.edit(() => this.trader.sprite = key);
		else if (this.list === 'objects') {
			this.object = key;
			this.time = 0;
			this.error = '';
			this.refresh();
		} else this.replaceLayer(this.atlas.layer(key));
	}
	replaceLayer(layer: SpriteLayer) {
		this.edit(() => {
			this.time = 0;
			Object.assign(this.layer, layerOptions(layer), { spriteKey: layer.spriteKey });
		});
	}
	addLayer() {
		this.edit(() => {
			const layers = this.project.layers ||= [];
			layers.push(this.atlas.layer('apple_1'));
			this.layerIndex = layers.length;
		});
	}
	removeLayer() {
		if (!this.layerIndex) return;
		this.edit(() => this.project.layers!.splice(this.layerIndex-- - 1, 1));
	}
	reorder(direction: number) {
		const to = this.layerIndex + direction;
		if (to < 0 || to >= this.layers.length) return;
		this.edit(() => {
			const other = this.layers[to];
			const selected = { spriteKey: this.layer.spriteKey, ...layerOptions(this.layer) };
			Object.assign(this.layer, layerOptions(other), { spriteKey: other.spriteKey });
			Object.assign(other, selected);
			this.layerIndex = to;
		});
	}
	activeToggle(enabled: boolean) {
		this.active = enabled;
		this.edit(() => {
			if (enabled) this.layer.active = { first: 0, last: this.entry.frames! - 1 };
			else delete this.layer.active;
		});
	}
	framesToggle(enabled: boolean) {
		this.edit(() => {
			if (enabled) {
				this.layer.first = 0;
				this.layer.last = this.entry.frames! - 1;
			} else {
				delete this.layer.first;
				delete this.layer.last;
			}
		});
	}
	addBox(bounds: Rect = this.kind === 'walkable' ?
		{ x: -tileWidth, y: -tileHeight, w: 2 * tileWidth, h: 2 * tileHeight } :
		{ x: -12, y: -6, w: 24, h: 12 }, type = this.kind) {
		this.edit(() => this.insertBox({ type, ...bounds }));
		this.drawing = false;
	}
	private insertBox(area: Omit<SpriteProjectBox, 'id'>) {
		let i = 1;
		while (this.project.boxes.some(box => box.id === 'r' + i)) i++;
		this.boxId = 'r' + i;
		this.project.boxes.push({ ...area, id: this.boxId });
	}
	copyAreas() {
		if (!this.object || !this.preview) return;
		const { areas } = this.preview;
		this.edit(() => {
			for (const area of areas) {
				if (area.type !== 'colliderRect' && this.project.boxes.some(b => b.type === area.type))
					throw new Error(this.t('Draft already has this area. ', 'В черновике уже есть эта область. ') + this.regionLabel(area.type));
				this.insertBox(area);
			}
		});
		if (!this.error) this.selectTab('regions');
	}
	removeBox() {
		this.edit(() => this.project.boxes = this.project.boxes.filter(b => b.id !== this.boxId));
	}
	suggest() {
		if (!this.preview || this.target) return;
		try {
			this.addBox(this.preview.suggest(), 'colliderRect');
		} catch (e) {
			this.error = e.message;
			this.draw();
		}
	}
	start(test: StudioTest) {
		this.test = test;
		this.drag = undefined;
		this.drawing = false;
		this.preview?.reset(test === 'fly');
		this.draw();
	}
	refresh() {
		try {
			if (!this.hasActive) this.active = false;
			this.preview?.set(this.project, this.season, this.terrain, this.target, this.active);
			this.draw();
		} catch (e) {
			this.pause();
			this.error = e.message;
		}
	}
	draw() {
		try {
			this.preview?.draw(this.project, this.test, this.hour, this.time, this.guides,
				this.tab === 'regions' ? this.boxId : undefined, !!this.target);
		} catch (e) {
			this.pause();
			this.error = e.message;
		}
	}
	toggle() {
		if (this.playing) return this.pause();
		this.playing = true;
		let previous = performance.now();
		const play = (now: number) => {
			if (!this.playing || this.disposed) return;
			if (now - previous >= 1000 / 60 - 1) {
				this.time += Math.min(250, now - previous);
				previous = now;
				this.draw();
			}
			if (this.playing) this.animation = requestAnimationFrame(play);
		};
		this.zone.runOutsideAngular(() => this.animation = requestAnimationFrame(play));
	}
	pause() {
		this.playing = false;
		cancelAnimationFrame(this.animation);
	}
	next(direction: number) {
		this.pause();
		const current = this.frame - this.firstFrame;
		this.time = ((current + direction + this.frames) % this.frames + .01) * 1000 / this.frameRate;
		this.draw();
	}
	private position(e: PointerEvent): Point {
		const bounds = this.canvas.nativeElement.getBoundingClientRect();
		return {
			x: Math.round((e.clientX - bounds.left) * stageX * 2 / bounds.width) - stageX,
			y: Math.round((e.clientY - bounds.top) * stageY * 2 / bounds.height) - stageY,
		};
	}
	begin(e: PointerEvent) {
		if (!e.isPrimary || e.button !== 0 || this.drag) return;
		const canvas = this.canvas.nativeElement;
		canvas.focus({ preventScroll: true });
		const point = this.position(e);
		if (this.testing) {
			this.preview?.move(point);
			this.draw();
			return;
		}
		if (this.target || this.test !== 'edit') return;
		let resize = false;
		if (this.tab === 'regions' && !this.drawing) {
			const box = this.box;
			const reach = e.pointerType === 'touch' ? 8 : 4;
			resize = !!box && this.guides && !!box.visible && !box.locked &&
				Math.abs(point.x - box.x - box.w) <= reach && Math.abs(point.y - box.y - box.h) <= reach;
			const hit = resize ? box : this.project.boxes.slice().reverse().find(b => b.visible && containsPoint(0, 0, b, point.x, point.y));
			if (!hit) return;
			this.boxId = hit.id;
			this.draw();
			if (hit.locked) return;
		}
		this.pause();
		canvas.setPointerCapture(e.pointerId);
		this.drag = { pointer: e.pointerId, start: point, revision: this.draft.revision, resize };
	}
	private rectangle(a: Point, b: Point) {
		return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.max(1, Math.abs(b.x - a.x)), h: Math.max(1, Math.abs(b.y - a.y)) };
	}
	private resized(box: SpriteProjectBox, dx: number, dy: number) {
		return { w: Math.max(1, box.w + dx), h: Math.max(1, box.h + dy) };
	}
	move(e: PointerEvent) {
		if (e.pointerId !== this.drag?.pointer) return;
		this.draw();
		const point = this.position(e);
		const start = this.drag.start;
		const box = this.tab === 'regions' && !this.drawing && this.box;
		const dx = point.x - start.x, dy = point.y - start.y;
		const r = box && this.drag.resize ? { ...box, ...this.resized(box, dx, dy) } :
			box ? { x: box.x + dx, y: box.y + dy, w: box.w, h: box.h } :
				this.drawing ? this.rectangle(start, point) : { x: dx - 2, y: dy - 2, w: 5, h: 5 };
		const ctx = this.canvas.nativeElement.getContext('2d')!;
		ctx.strokeStyle = '#fff';
		ctx.strokeRect(stageX + r.x + .5, stageY + r.y + .5, r.w, r.h);
	}
	end(e: PointerEvent, cancel = false) {
		if (this.drag?.pointer !== e.pointerId) return;
		const { start, revision, resize } = this.drag;
		this.drag = undefined;
		if (cancel || revision !== this.draft.revision) return this.draw();
		const next = this.position(e);
		if (this.drawing) this.addBox(this.rectangle(start, next));
		else if (resize && this.box && !this.box.locked) {
			const box = this.box;
			this.edit(() => Object.assign(box, this.resized(box, next.x - start.x, next.y - start.y)));
		} else this.nudge(next.x - start.x, next.y - start.y);
	}
	nudge(dx: number, dy: number) {
		if (this.testing && this.preview) {
			const { x, y } = this.preview.location;
			this.preview.move({ x: x + dx, y: y + dy });
			this.draw();
		} else if (!this.target && this.test === 'edit') {
			this.edit(() => {
				if (this.tab === 'regions') {
					if (!this.box || this.box.locked) return;
					this.box.x += dx;
					this.box.y += dy;
				} else {
					this.layer.ox -= dx;
					this.layer.oy -= dy;
				}
			});
		}
	}
	@HostListener('window:keydown', ['$event'])
	keydown(e: KeyboardEvent) {
		if (e.defaultPrevented || isKeyEventInvalid(e) || e.altKey || e.isComposing || (e.target as HTMLElement)?.isContentEditable) return;
		const key = e.key.toLowerCase();
		if (e.ctrlKey || e.metaKey) {
			if (key !== 'z' && key !== 'y') return;
			this.step(key === 'y' || e.shiftKey);
		} else if (key === 'escape') {
			this.start('edit');
		} else if (e.target === this.canvas.nativeElement) {
			const delta = e.shiftKey || this.testing ? 8 : 1;
			if (key === 'arrowleft') this.nudge(-delta, 0);
			else if (key === 'arrowright') this.nudge(delta, 0);
			else if (key === 'arrowup') this.nudge(0, -delta);
			else if (key === 'arrowdown') this.nudge(0, delta);
			else if (key === ' ' && !e.repeat) this.toggle();
			else return;
		} else return;
		e.preventDefault();
	}
}
