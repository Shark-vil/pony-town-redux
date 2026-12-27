import { AfterViewInit, Component, ElementRef, HostListener, Input, OnDestroy, ViewChild } from '@angular/core';
import { Subscription } from 'rxjs';
import { Minimap, PonyTownGame } from '../../../client/game';
import { isGameShortcut } from '../../../client/htmlUtils';
import { faMapLocationDot } from '../../../client/icons';

@Component({
	selector: 'minimap-box',
	templateUrl: 'minimap-box.pug',
	styleUrls: ['minimap-box.scss'],
})
export class MinimapBox implements AfterViewInit, OnDestroy {
	@Input() map!: Minimap;
	@ViewChild('terrain', { static: true }) terrain!: ElementRef<HTMLCanvasElement>;
	@ViewChild('marker', { static: true }) marker!: ElementRef<HTMLElement>;
	readonly mapIcon = faMapLocationDot;
	private subscription!: Subscription;
	private drawn?: Minimap;
	private lastX = -1;
	private lastY = -1;
	constructor(public game: PonyTownGame) {
	}
	ngAfterViewInit() {
		this.subscription = this.game.onFrame.subscribe(() => {
			const { player } = this.game;
			if (!this.map.visible || !player) return;

			if (this.drawn !== this.map) {
				this.drawTerrain();
				this.drawn = this.map;
			} else if (player.x === this.lastX && player.y === this.lastY) {
				return;
			}
			this.lastX = player.x;
			this.lastY = player.y;
			const style = this.marker.nativeElement.style;
			style.left = `${player.x / this.map.width * 100}%`;
			style.top = `${player.y / this.map.height * 100}%`;
		});
	}
	ngOnDestroy() {
		this.subscription.unsubscribe();
	}
	@HostListener('document:keydown', ['$event'])
	keydown(event: KeyboardEvent) {
		if (event.code === 'KeyM' && !this.game.editingActions && isGameShortcut(event)) {
			event.preventDefault();
			event.stopPropagation();
			if (!event.repeat) this.game.toggleMinimap();
		}
	}
	private drawTerrain() {
		const { width, height, data } = this.map;
		const canvas = this.terrain.nativeElement;
		canvas.width = width;
		canvas.height = height;
		const context = canvas.getContext('2d')!;
		const image = context.createImageData(width, height);
		// The game packs colors as 0xRRGGBBAA. ImageData expects the channels in that order.
		const pixels = new DataView(image.data.buffer);
		data.forEach((color, index) => pixels.setUint32(index * 4, color));
		context.putImageData(image, 0, 0);
	}
}
