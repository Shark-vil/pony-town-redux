import { ChangeDetectionStrategy, AfterViewInit, Component, ElementRef, HostListener, Input, OnDestroy, ViewChild } from '@angular/core';
import { Subscription } from 'rxjs';
import { Minimap, PonyTownGame } from '../../../client/game';
import { isGameShortcut } from '../../../client/htmlUtils';
import { faMapLocationDot, faPlus, faMinus, faUsers, faUsersSlash, faCompressArrowsAlt, faTimes, faCog } from '../../../client/icons';
import { edgeMarker, landmarks, mapView } from '../../../client/minimap';
import { isEntityVisible } from '../../../common/camera';
import { isHidden } from '../../../common/entityUtils';
import { PONY_TYPE } from '../../../common/constants';
import { StorageService } from '../../services/storageService';

const defaults = { opacity: 100, size: 6, self: '#ffcf48', other: '#ffffff', nearby: true };

@Component({
	standalone: false,
	changeDetection: ChangeDetectionStrategy.Eager,
	selector: 'minimap-box',
	host: { '[style.z-index]': 'expanded ? 5 : options ? 2 : null' },
	templateUrl: 'minimap-box.pug',
	styleUrls: ['minimap-box.scss'],
})
export class MinimapBox implements AfterViewInit, OnDestroy {
	@Input() map!: Minimap;
	@ViewChild('view', { static: true }) view!: ElementRef<HTMLCanvasElement>;
	readonly icons = { map: faMapLocationDot, plus: faPlus, minus: faMinus, users: faUsers,
		hidden: faUsersSlash, fit: faCompressArrowsAlt, close: faTimes, settings: faCog };
	readonly places = landmarks;
	expanded = false;
	options = false;
	compactZoom = 2;
	fullZoom = 1;
	prefs = { ...defaults };
	private subscription!: Subscription;
	private terrain = document.createElement('canvas');
	private drawn?: Minimap;
	private nextDraw = 0;
	constructor(public game: PonyTownGame, private storage: StorageService) {
		const p = storage.getJSON('minimap', defaults);
		if (p && p.opacity >= 20 && p.opacity <= 100 && p.size >= 4 && p.size <= 10 &&
			/^#[0-9a-f]{6}$/i.test(p.self) && /^#[0-9a-f]{6}$/i.test(p.other) && typeof p.nearby === 'boolean') {
			this.prefs = { ...p, opacity: +p.opacity, size: +p.size };
		}
	}
	save(reset = false) {
		if (reset) this.prefs = { ...defaults };
		this.storage.setJSON('minimap', this.prefs);
	}
	get zoom() {
		return this.expanded ? this.fullZoom : this.compactZoom;
	}
	set zoom(value: number) {
		if (this.expanded) this.fullZoom = value;
		else this.compactZoom = value;
	}
	toggleFull() {
		this.options = false;
		this.expanded = !this.expanded;
	}
	close() {
		if (this.options) this.options = false;
		else if (this.expanded) this.toggleFull();
		else this.game.toggleMinimap();
	}
	@HostListener('document:keydown', ['$event'])
	keydown(event: KeyboardEvent) {
		if (this.game.editingActions || !isGameShortcut(event)) return;
		const key = event.code;
		if (key !== 'KeyM' && key !== 'KeyN' && !(key === 'Escape' && (this.map.visible || this.expanded))) return;
		event.preventDefault();
		event.stopPropagation();
		if (event.repeat) return;
		if (key === 'KeyM') this.toggleFull();
		else if (key === 'Escape') this.close();
		else {
			this.expanded = this.options = false;
			this.game.toggleMinimap();
		}
	}
	ngAfterViewInit() {
		this.subscription = this.game.onFrame.subscribe(() => {
			const player = this.game.player;
			if ((!this.map.visible && !this.expanded) || !player) return;
			const now = performance.now();
			if (now < this.nextDraw) return;
			this.nextDraw = now + 66;
			const canvas = this.view.nativeElement;
			const w = canvas.clientWidth;
			const h = canvas.clientHeight;
			if (w < 24 || h < 24) return;
			if (canvas.width !== w) canvas.width = w;
			if (canvas.height !== h) canvas.height = h;
			if (this.drawn !== this.map) {
				this.drawTerrain();
				this.drawn = this.map;
			}
			const ctx = canvas.getContext('2d')!;
			const { scale, left, top } = mapView(w, h, this.map, player, this.zoom);
			ctx.clearRect(0, 0, w, h);
			ctx.imageSmoothingEnabled = false;
			ctx.globalAlpha = this.prefs.opacity / 100;
			ctx.drawImage(this.terrain, left, top, this.map.width * scale, this.map.height * scale);
			ctx.globalAlpha = 1;
			ctx.strokeStyle = '#211c18';
			ctx.lineWidth = 1.5;
			const dot = (x: number, y: number, radius: number, color: string) => {
				ctx.fillStyle = color;
				ctx.beginPath();
				ctx.arc(left + x * scale, top + y * scale, radius, 0, Math.PI * 2);
				ctx.fill();
				ctx.stroke();
			};
			if (this.prefs.nearby) {
				for (const e of this.game.map.entitiesDrawable) {
					if (e.type === PONY_TYPE && e !== player && !isHidden(e) && isEntityVisible(this.game.camera, e)) {
						dot(e.x, e.y, this.prefs.size * .7, this.prefs.other);
					}
				}
			}
			for (const place of landmarks) {
				const pin = edgeMarker(left + place.x * scale, top + place.y * scale, w, h);
				ctx.save();
				ctx.translate(pin.x, pin.y);
				ctx.fillStyle = place.color;
				ctx.beginPath();
				if (pin.edge) {
					ctx.rotate(pin.angle);
					ctx.moveTo(8, 0);
					ctx.lineTo(-5, -6);
					ctx.lineTo(-5, 6);
				} else {
					ctx.moveTo(0, 0);
					ctx.arc(0, -9, 6, Math.PI * .8, Math.PI * 2.2);
				}
				ctx.closePath();
				ctx.fill();
				ctx.stroke();
				if (!pin.edge) {
					ctx.fillStyle = '#211c18';
					ctx.beginPath();
					ctx.arc(0, -9, 2, 0, Math.PI * 2);
					ctx.fill();
				}
				ctx.restore();
			}
			dot(player.x, player.y, this.prefs.size, this.prefs.self);
		});
	}
	ngOnDestroy() {
		this.subscription.unsubscribe();
	}
	private drawTerrain() {
		const { width, height, data } = this.map;
		this.terrain.width = width;
		this.terrain.height = height;
		const context = this.terrain.getContext('2d')!;
		const image = context.createImageData(width, height);
		const pixels = new DataView(image.data.buffer);
		data.forEach((color, index) => pixels.setUint32(index * 4, color));
		context.putImageData(image, 0, 0);
	}
}
