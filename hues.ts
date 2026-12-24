// The six hues a theme gives the projects of the rail: of its own accents, code and state colours, the six furthest
// apart to the eye. A theme's six ANSI colours alone won't do: Poimandres has one colour for two of them.

import { COLORS, type TernTheme } from "./themes.ts";

/** How many hues projects wear: tern.css has a rule for each. */
export const HUES = 6;

/** A colour as OKLab: straight distances there are close to how different two colours look. */
type Lab = readonly [number, number, number];

/** A theme's colours that name a hue; its surfaces and inks are left out. */
const SOURCES = COLORS.flatMap((name, at) =>
	/^(accent|ok|warn|bad|code-(keyword|function|string|number|type|variable))$/.test(name) ? [at] : [],
);

/** Below this chroma a colour reads as grey. */
const GREY = 0.04;

/** `theme`'s `count` hues, those nearest its error colour last. */
export function huesOf(theme: TernTheme, count: number): string[] {
	const all = [...new Set([...theme.dots, ...SOURCES.map((at) => theme.colors[at] ?? "")])].map(coloured);
	const vivid = all.filter(({ lab }) => Math.hypot(lab[1], lab[2]) >= GREY);
	const pool = vivid.length >= count ? vivid : all;
	const accent = coloured(theme.dots.at(-1) ?? "");
	const picked = [pool.find(({ color }) => color === accent.color) ?? pool[0] ?? accent];
	while (picked.length < count) {
		const apart = (lab: Lab) => Math.min(...picked.map((each) => distance(each.lab, lab)));
		picked.push(pool.reduce((best, each) => (apart(each.lab) > apart(best.lab) ? each : best)));
	}
	const error = labOf(theme.colors[COLORS.indexOf("bad")] ?? "");
	return picked.sort((a, b) => distance(b.lab, error) - distance(a.lab, error)).map(({ color }) => color);
}

function coloured(color: string): { readonly color: string; readonly lab: Lab } {
	return { color, lab: labOf(color) };
}

/**
 * How different two colours look on a small tile, where hue tells more than the rest: lightness counts a quarter, and chroma
 * past `FULL` nothing, or a blue and a navy would pass for two hues.
 */
export function distance(a: Lab, b: Lab): number {
	const [p, q] = [evened(a), evened(b)];
	return Math.hypot((p[0] - q[0]) / 4, p[1] - q[1], p[2] - q[2]);
}

const FULL = 0.1;

function evened([lightness, a, b]: Lab): Lab {
	const scale = Math.min(1, FULL / Math.hypot(a, b));
	return [lightness, a * scale, b * scale];
}

/** `#rrggbb` in OKLab (Björn Ottosson's matrices). */
export function labOf(color: string): Lab {
	const channel = (at: number) => {
		const value = Number.parseInt(color.slice(at, at + 2), 16) / 255;
		return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
	};
	const [r, g, b] = [channel(1), channel(3), channel(5)];
	const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
	const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
	const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
	return [
		0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
		1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
		0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
	];
}
