<script lang="ts">
	import { mount, unmount, untrack } from 'svelte';
	import { PageFlip } from 'page-flip';
	import BookPage from './BookPage.svelte';
	import { pinchZoom, swipeDirection } from './gestures.js';
	import { playFlipSound, primeFlipSound } from './flip-sound.js';
	import { settings } from '#lib/settings.svelte.js';
	import type { Reader } from './reader.svelte.js';

	/** Paged reading (single page or two-page spread) with a page-curl flip animation. */
	let { reader }: { reader: Reader } = $props();

	let host: HTMLDivElement;

	const layout = $derived.by(() => {
		const s = reader.displaySize(1);
		const scale = reader.scale;
		return { spread: reader.twoPage, scale, pw: Math.floor(s.w * scale), ph: Math.floor(s.h * scale) };
	});

	// the turning page (and the corner fold on hover) swings outside the frame; clip it unless
	// the user zoomed past the screen and genuinely needs to scroll
	const fits = $derived(
		(layout.spread ? layout.pw * 2 : layout.pw) + reader.pad <= reader.containerW + 1 && layout.ph + reader.pad <= reader.containerH + 1
	);

	$effect(() => {
		const n = reader.numPages;
		const { spread, scale, pw, ph } = layout;
		if (!n || reader.containerW < 50 || reader.containerH < 50) return;

		let pf: PageFlip | undefined;
		const mounted: ReturnType<typeof mount>[] = [];
		// page-flip stretches its block to the parent's width and picks one/two pages from it,
		// so the parent frame gets the exact size
		const frame = document.createElement('div');
		frame.className = 'book-shadow shrink-0';
		frame.style.width = `${spread ? pw * 2 : pw}px`;
		frame.style.height = `${ph}px`;
		const block = document.createElement('div');
		frame.appendChild(block);

		// rebuild after resize / zoom settles
		const timer = setTimeout(() => {
			host.firstElementChild!.appendChild(frame);
			const pages = Array.from({ length: n }, (_, i) => {
				const el = document.createElement('div');
				el.className = 'book-page';
				mounted.push(mount(BookPage, { target: el, props: { reader, num: i + 1, scale } }));
				return el;
			});
			const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
			pf = new PageFlip(block, {
				width: pw,
				height: ph,
				size: 'fixed',
				startPage: untrack(() => reader.page) - 1,
				showCover: spread,
				usePortrait: !spread,
				drawShadow: true,
				maxShadowOpacity: 0.55,
				flippingTime: reduce ? 1 : 700,
				mobileScrollSupport: true,
				showPageCorners: true,
				// must stay false: page-flip also applies it to its own flipPrev(), breaking backward turns.
				// Mid-page clicks are kept away from page-flip by guard() below instead.
				disableFlipByClick: false,
				clickEventForward: true
			});
			pf.loadFromHTML(pages);
			// sound when the turn animation starts (keys, wheel, toolbar, or releasing a corner drag)
			pf.on('changeState', (e) => {
				if (e.data === 'flipping' && settings.flipSound) playFlipSound();
			});
			pf.on('flip', (e) => {
				const p = Number(e.data) + 1;
				if (p !== reader.page) reader.page = p;
			});
			reader.navigator = (p) => {
				if (!pf) return;
				const cur = pf.getCurrentPageIndex() + 1;
				const step = spread ? 2 : 1;
				if (p === cur) return;
				if (p > cur && p - cur <= step) pf.flipNext();
				else if (p < cur && cur - p <= step) pf.flipPrev();
				else pf.flip(p - 1);
			};
		}, 120);

		return () => {
			clearTimeout(timer);
			reader.navigator = null;
			for (const m of mounted) unmount(m);
			pf?.destroy();
			frame.remove();
		};
	});

	// wheel turns pages when the page fits; when zoomed in it scrolls, flipping at the edges
	let lastFlip = 0;
	function wheel(e: WheelEvent) {
		if (e.ctrlKey || e.metaKey) {
			e.preventDefault();
			reader.zoomBy(Math.exp(-e.deltaY * 0.0025));
			return;
		}
		if (Math.abs(e.deltaY) < 20 || Date.now() - lastFlip < 450) return;
		const atEnd = host.scrollTop + host.clientHeight >= host.scrollHeight - 2;
		const atStart = host.scrollTop <= 0;
		if ((e.deltaY > 0 && atEnd) || (e.deltaY < 0 && atStart)) {
			e.preventDefault();
			lastFlip = Date.now();
			reader.step(e.deltaY > 0 ? 1 : -1);
		}
	}

	// page-flip folds the page on any drag/click inside it; only let it see presses near the
	// outer left/right edges (the corners you grab on a real book). Text selection, annotation
	// clicks and right-click then work normally everywhere else.
	function guard(e: MouseEvent | TouchEvent) {
		if ('button' in e && e.button !== 0) return e.stopPropagation();
		if ('touches' in e && e.touches.length > 1) return e.stopPropagation(); // pinch: not a page turn
		const frame = host.querySelector<HTMLElement>('.book-shadow');
		if (!frame) return;
		const r = frame.getBoundingClientRect();
		const x = 'touches' in e ? e.touches[0].clientX : e.clientX;
		const edge = Math.min(90, (r.width / (layout.spread ? 2 : 1)) * 0.12);
		if (x > r.left + edge && x < r.right - edge) e.stopPropagation();
	}

	$effect(() => {
		if (!settings.flipSound) return;
		// wheel isn't a user gesture for autoplay rules; unlock audio on the first click/key instead
		const unlock = () => primeFlipSound();
		window.addEventListener('pointerdown', unlock, { once: true });
		window.addEventListener('keydown', unlock, { once: true });
		return () => {
			window.removeEventListener('pointerdown', unlock);
			window.removeEventListener('keydown', unlock);
		};
	});

	// phones: one-finger swipe left/right turns the page (unless drawing, selecting text, or panning a zoomed page)
	let swipe: { x: number; y: number; t: number } | null = null;
	function swipeStart(e: TouchEvent) {
		swipe = e.touches.length === 1 && (reader.tool === 'select' || reader.tool === 'hand')
			? { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() }
			: null;
	}
	function swipeEnd(e: TouchEvent) {
		if (!swipe || e.touches.length || !getSelection()?.isCollapsed) return (swipe = null);
		const t = e.changedTouches[0];
		const dir = swipeDirection(t.clientX - swipe.x, t.clientY - swipe.y, Date.now() - swipe.t);
		swipe = null;
		if (!dir) return;
		// zoomed wider than the screen: scroll horizontally first, turn only at the edge
		const maxLeft = host.scrollWidth - host.clientWidth;
		if (maxLeft > 2 && (dir === 1 ? host.scrollLeft < maxLeft - 2 : host.scrollLeft > 2)) return;
		reader.step(dir);
	}

	$effect(() => {
		host.addEventListener('mousedown', guard, true);
		host.addEventListener('touchstart', guard, { capture: true, passive: true });
		host.addEventListener('touchstart', swipeStart, { capture: true, passive: true });
		host.addEventListener('touchend', swipeEnd, true);
		return () => {
			host.removeEventListener('mousedown', guard, true);
			host.removeEventListener('touchstart', guard, true);
			host.removeEventListener('touchstart', swipeStart, true);
			host.removeEventListener('touchend', swipeEnd, true);
		};
	});

	$effect(() => {
		host.addEventListener('wheel', wheel, { passive: false });
		return () => host.removeEventListener('wheel', wheel);
	});
</script>

<div
	bind:this={host}
	bind:clientWidth={reader.containerW}
	bind:clientHeight={reader.containerH}
	class="reader-surface no-scrollbar bg-muted/60 absolute inset-0 {fits ? 'overflow-hidden' : 'overflow-auto'}"
	use:pinchZoom={{ reader, target: () => host?.firstElementChild as HTMLElement | null }}
>
	<div class="flex min-h-full min-w-fit items-center justify-center p-2 sm:p-6"></div>
</div>
