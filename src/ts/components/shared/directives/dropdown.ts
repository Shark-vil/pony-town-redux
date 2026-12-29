import {
	ChangeDetectionStrategy, Directive, HostListener, Input, Output, EventEmitter, TemplateRef, ViewContainerRef, ContentChild,
	Renderer2, ElementRef, EmbeddedViewRef, Component, Injectable
} from '@angular/core';
import { uniqueId } from 'lodash';
import { focusFirstElement } from '../../../client/htmlUtils';

@Injectable({ providedIn: 'root' })
export class DropdownOutletService {
	viewContainer?: ViewContainerRef;
	rootElement?: HTMLElement;
}

@Component({
	standalone: false,
	changeDetection: ChangeDetectionStrategy.Eager,
	selector: 'dropdown-outlet',
	template: `<ng-template></ng-template>`,
})
export class DropdownOutlet {
	constructor(service: DropdownOutletService, viewContainer: ViewContainerRef, element: ElementRef) {
		service.viewContainer = viewContainer;
		service.rootElement = element.nativeElement.parentElement;
	}
}

@Directive({
	standalone: false,
	selector: '[dropdownMenu]',
})
export class DropdownMenu {
	ref?: EmbeddedViewRef<any>;
	id = uniqueId('dropdown-menu-');
	private onClose?: () => void;
	constructor(
		private templateRef: TemplateRef<any>,
		private viewContainer: ViewContainerRef,
		private renderer: Renderer2,
		private service: DropdownOutletService,
	) {
	}
	private get root(): HTMLElement {
		return this.ref && this.ref.rootNodes[0];
	}
	open(useOutlet: boolean, rootElement: HTMLElement) {
		if (!this.ref) {
			if (useOutlet) {
				this.ref = this.service.viewContainer!.createEmbeddedView(this.templateRef);
			} else {
				this.ref = this.viewContainer.createEmbeddedView(this.templateRef);
			}

			const { renderer, root } = this;

			renderer.addClass(root, 'show');
			renderer.addClass(root, 'ag-dropdown-menu');
			renderer.setAttribute(root, 'id', this.id);

			if (useOutlet) {
				const positionMenu = () => {
					const rect = rootElement.getBoundingClientRect();
					const menuRect = root.getBoundingClientRect();
					const above = rect.bottom + menuRect.height > window.innerHeight && rect.top >= menuRect.height;
					const left = Math.max(0, Math.min(rect.left, window.innerWidth - menuRect.width));
					const top = Math.max(0, Math.min(above ? rect.top - menuRect.height : rect.bottom, window.innerHeight - menuRect.height));
					if (above) renderer.addClass(root, 'dropdown-menu-up');
					renderer.setStyle(root, 'transform', `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`);
				};

				renderer.addClass(root, 'dropdown-in-outlet');
				this.ref.detectChanges();
				positionMenu();

				const closeDropdown = (event: Event) => {
					if (!this.checkTarget(event)) this.close();
				};

				document.addEventListener('scroll', closeDropdown, true);
				window.addEventListener('resize', closeDropdown, true);

				this.onClose = () => {
					document.removeEventListener('scroll', closeDropdown, true);
					window.removeEventListener('resize', closeDropdown, true);
				};
			}
		}
	}
	close() {
		if (this.ref) {
			this.ref.destroy();
			this.ref = undefined;
		}

		if (this.onClose) {
			this.onClose();
			this.onClose = undefined;
		}
	}
	checkTarget(e: Event) {
		// A click handler can replace an icon before the event reaches document.
		return this.root && e.composedPath().includes(this.root);
	}
	focusFirstElement() {
		if (this.root) {
			focusFirstElement(this.root);
		}
	}
	getRootElement() {
		return this.root;
	}
}

@Directive({
	standalone: false,
	selector: '[dropdown]',
	exportAs: 'ag-dropdown',
	host: {
		'[class.show]': 'isOpen',
	},
})
export class Dropdown {
	dropdownToggle?: DropdownToggle;
	@ContentChild(DropdownMenu, { static: false }) menu!: DropdownMenu;
	@Input() autoClose: boolean | 'outsideClick' = true;
	@Input() preventAutoCloseOnOutlet = false;
	@Input() hookToCanvas = false;
	@Input() focusOnOpen = true;
	@Input() focusOnClose = true;
	@Input() useOutlet = false;
	@Input() isOpen = false;
	@Output() isOpenChange = new EventEmitter<boolean>();
	private menuItemClickHandler: any = (e: Event) => {
		const root = this.menu.getRootElement();
		if (!root) return;

		const target = e.target as HTMLElement | null;
		const item = target && target.closest('.dropdown-item') as HTMLElement | null;
		if (!item || !root.contains(item)) return;
		if (item.classList.contains('disabled') || item.hasAttribute('disabled')) return;

		this.applySelectedMarker();
		setTimeout(() => this.applySelectedMarker());
	}
	ngOnDestroy() {
		this.close();
	}
	get menuId() {
		return this.isOpen ? this.menu.id : '';
	}
	constructor(private element: ElementRef, private service: DropdownOutletService) {
	}
	open() {
		if (!this.isOpen) {
			this.isOpen = true;
			this.isOpenChange.emit(true);
			this.menu.open(this.useOutlet, this.element.nativeElement);
			this.applySelectedMarker();

			setTimeout(() => {
				if (!this.isOpen) return;
				document.addEventListener('click', this.closeHandler);
				document.addEventListener('keydown', this.closeHandler);

				const root = this.menu.getRootElement();
				if (root) {
					root.addEventListener('click', this.menuItemClickHandler);
				}

				if (this.focusOnOpen) {
					this.menu.focusFirstElement();
				}

				if (this.hookToCanvas) {
					const canvas = document.getElementById('canvas');

					if (canvas) {
						canvas.addEventListener('touchstart', this.canvasCloseHandler);
						canvas.addEventListener('mousedown', this.canvasCloseHandler);
					}
				}

				this.applySelectedMarker();
			});
		}
	}
	close() {
		if (this.isOpen) {
			const root = this.menu.getRootElement();
			if (root) {
				root.removeEventListener('click', this.menuItemClickHandler);
			}

			this.isOpen = false;
			this.isOpenChange.emit(false);
			this.menu.close();

			if (this.focusOnClose && this.dropdownToggle) {
				this.dropdownToggle.focus();
			}

			document.removeEventListener('click', this.closeHandler);
			document.removeEventListener('keydown', this.closeHandler);

			if (this.hookToCanvas) {
				const canvas = document.getElementById('canvas');

				if (canvas) {
					canvas.removeEventListener('touchstart', this.canvasCloseHandler);
					canvas.removeEventListener('mousedown', this.canvasCloseHandler);
				}
			}
		}
	}
	toggle() {
		if (this.isOpen) {
			this.close();
		} else {
			this.open();
		}
	}
	private getMenuItems() {
		const root = this.menu.getRootElement();
		return root ? Array.from(root.querySelectorAll('.dropdown-item')) as HTMLElement[] : [];
	}
	private normalizeText(value: string | undefined | null) {
		return (value || '')
			.replace(/\s+/g, ' ')
			.replace(/\.\.\.$/, '')
			.trim()
			.toLowerCase();
	}
	private getToggleText() {
		const toggle = this.dropdownToggle && this.dropdownToggle.getText();
		return this.normalizeText(toggle);
	}
	private getItemText(item: HTMLElement) {
		return this.normalizeText(item.innerText || item.textContent || '');
	}
	private findItemIndexByToggleText(items: HTMLElement[]) {
		const toggleText = this.getToggleText();

		if (!toggleText) {
			return -1;
		}

		let index = items.findIndex(item => this.getItemText(item) === toggleText);

		if (index === -1) {
			index = items.findIndex(item => {
				const itemText = this.getItemText(item);
				return !!itemText && (itemText.startsWith(toggleText) || toggleText.startsWith(itemText));
			});
		}

		if (index === -1) {
			index = items.findIndex(item => {
				const itemText = this.getItemText(item);
				return !!itemText && (itemText.includes(toggleText) || toggleText.includes(itemText));
			});
		}

		return index;
	}
	private applySelectedMarker() {
		const items = this.getMenuItems();
		if (!items.length) return;

		const index = this.findItemIndexByToggleText(items);
		items.forEach((item, i) => item.classList.toggle('ag-selected', i === index));
	}
	private closeHandler: any = (e: KeyboardEvent) => {
		if (
			!e.keyCode
			&& (this.autoClose || (this.dropdownToggle && this.dropdownToggle.checkTarget(e)))
			&& !(this.preventAutoCloseOnOutlet && this.service.rootElement && this.service.rootElement.contains(e.target as any))
			&& !(this.autoClose === 'outsideClick' && this.menu.checkTarget(e))
		) {
			this.close();
		} else if (this.autoClose && e.keyCode === 27) { // esc
			e.stopPropagation();
			this.close();
		}
	}
	private canvasCloseHandler: any = () => this.close();
}

@Directive({
	standalone: false,
	selector: '[dropdownToggle]',
	host: {
		'aria-haspopup': 'true',
		'[attr.aria-expanded]': 'dropdown.isOpen',
		'[attr.aria-controls]': 'dropdown.isOpen ? dropdown.menuId : undefined',
	},
})
export class DropdownToggle {
	constructor(private element: ElementRef, public dropdown: Dropdown) {
		dropdown.dropdownToggle = this;
	}
	@HostListener('click')
	click() {
		this.dropdown.toggle();
	}
	checkTarget(e: Event) {
		return this.element.nativeElement.contains(e.target);
	}
	getText() {
		return (this.element.nativeElement.innerText || this.element.nativeElement.textContent || '') as string;
	}
	focus() {
		this.element.nativeElement.focus();
	}
}

export const dropdownDirectives = [Dropdown, DropdownToggle, DropdownMenu, DropdownOutlet];
