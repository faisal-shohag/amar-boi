declare module 'page-flip' {
	export interface FlipSettings {
		width: number;
		height: number;
		size?: 'fixed' | 'stretch';
		startPage?: number;
		showCover?: boolean;
		usePortrait?: boolean;
		drawShadow?: boolean;
		maxShadowOpacity?: number;
		flippingTime?: number;
		mobileScrollSupport?: boolean;
		autoSize?: boolean;
		showPageCorners?: boolean;
		disableFlipByClick?: boolean;
		clickEventForward?: boolean;
		useMouseEvents?: boolean;
		swipeDistance?: number;
	}
	export class PageFlip {
		constructor(el: HTMLElement, settings: FlipSettings);
		loadFromHTML(items: HTMLElement[] | NodeListOf<HTMLElement>): void;
		on(event: 'flip' | 'changeOrientation' | 'changeState' | 'init', cb: (e: { data: unknown }) => void): this;
		flip(page: number, corner?: 'top' | 'bottom'): void;
		flipNext(corner?: 'top' | 'bottom'): void;
		flipPrev(corner?: 'top' | 'bottom'): void;
		turnToPage(page: number): void;
		getCurrentPageIndex(): number;
		getPageCount(): number;
		getOrientation(): 'portrait' | 'landscape';
		destroy(): void;
	}
}
