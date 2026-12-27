import { Component, Directive, ElementRef, HostListener, Input, OnDestroy, ViewChild } from '@angular/core';
import { PonyTownGame } from '../../../client/game';
import { faHammer } from '../../../client/icons';
import { createAnEntity, hammer, placeableEntities } from '../../../common/entities';
import { releaseEntity } from '../../../common/entityUtils';
import { Action, defaultDrawOptions } from '../../../common/interfaces';
import { mockPaletteManager } from '../../../common/ponyInfo';
import { paletteSpriteSheet } from '../../../generated/sprites';
import { drawBatch } from '../../../graphics/contextSpriteBatch';
import { Dropdown } from '../directives/dropdown';

@Directive({ selector: 'canvas[furniturePreview]' })
export class FurniturePreview {
	constructor(private element: ElementRef<HTMLCanvasElement>, private game: PonyTownGame) {
	}
	@Input() set furniturePreview(type: number) {
		const entity = createAnEntity(type, 0, 0, 0, {}, mockPaletteManager, this.game);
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
	@ViewChild('catalog', { static: true }) catalog!: Dropdown;
	readonly buildIcon = faHammer;
	items = placeableEntities;
	constructor(private game: PonyTownGame) {
	}
	get selectedType() {
		return this.game.player && this.game.player.hold === hammer.type
			? placeableEntities[this.game.placeEntity].type : undefined;
	}
	filter(value: string) {
		const query = value.trim().toLowerCase();
		this.items = placeableEntities.filter(item => item.name.toLowerCase().includes(query));
	}
	select(type: number) {
		if (this.game.canBuild) {
			if (this.game.player!.hold !== hammer.type) {
				this.game.send(server => server.action(Action.SwitchToPlaceTool));
			}
			this.game.selectPlaceEntity(placeableEntities.findIndex(item => item.type === type));
		}
		this.catalog.close();
	}
	@HostListener('document:keydown', ['$event'])
	keydown(event: KeyboardEvent) {
		if (!this.game.canBuild || this.game.editingActions || document.body.classList.contains('modal-open') ||
			event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey ||
			(event.target !== document.body && event.target !== document.getElementById('canvas'))) return;

		if (event.key === 'Tab') {
			if (!event.repeat) this.catalog.toggle();
		} else if (this.catalog.isOpen && event.key === 'Escape') {
			this.catalog.close();
		} else if (this.catalog.isOpen && (event.key === 'Enter' || event.key === 'ArrowDown')) {
			this.catalog.menu.focusFirstElement();
		} else {
			return;
		}
		event.preventDefault();
		event.stopPropagation();
	}
	ngOnDestroy() {
		this.catalog.close();
	}
}
