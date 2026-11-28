import { browser } from '$app/env';
import type { PageTheme, ViewMode } from './types.js';

export const ACCENTS = {
	zinc: '#52525b',
	blue: '#2563eb',
	violet: '#7c3aed',
	green: '#16a34a',
	rose: '#e11d48',
	orange: '#ea580c',
	teal: '#0d9488'
} as const;
export type Accent = keyof typeof ACCENTS;

export const INK = ['#facc15', '#4ade80', '#60a5fa', '#f472b6', '#fb923c', '#ef4444', '#a78bfa', '#111827'];

const KEY = 'reader-settings';
const defaults = {
	accent: 'zinc' as Accent,
	pageTheme: 'normal' as PageTheme,
	viewMode: 'single' as ViewMode,
	zoom: 'auto' as string, // 'auto' | 'width' | 'page' | numeric string like '1.25'
	color: INK[0],
	penWidth: 2,
	libraryView: 'grid' as 'grid' | 'list',
	flipSound: true,
	v: 2
};

function load() {
	if (!browser) return defaults;
	try {
		const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
		// v2: single-page flip became the default layout; drop layouts saved under the old default
		if (saved.v !== 2) delete saved.viewMode;
		return { ...defaults, ...saved, v: 2 };
	} catch {
		return defaults;
	}
}

export const settings = $state(load());

if (browser) {
	$effect.root(() => {
		$effect(() => {
			localStorage.setItem(KEY, JSON.stringify(settings));
			document.documentElement.dataset.accent = settings.accent;
		});
	});
}
