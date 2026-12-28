function setTransformDefault(element: HTMLElement | undefined, transform: string) {
	if (element) {
		element.style.transform = transform;
	}
}

function setTransformSafari(element: HTMLElement | undefined, transform: string) {
	if (element) {
		(element.style as any).webkitTransform = transform;
	}
}

export const setTransform = (typeof document !== 'undefined' && 'transform' in document.body.style) ?
	setTransformDefault : setTransformSafari;
