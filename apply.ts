// The look on `<html>` (`data-tern-look`, what tern.css follows, and the themes' `--tern-*` colours), and its copy in
// this browser, so a page draws it before its connection answers.

import type { GlassValue, LookValue } from "./contract.ts";
import { ternLookPlugin } from "./plugin.ts";

/**
 * What a page wears: the look, the `--tern-*` values over tern.css's own (a theme's colours, the desktop's picture), and
 * how much of the desktop shows (absent: none, or no picture of it).
 */
export type Dress = {
	readonly look: LookValue;
	readonly colors: Readonly<Record<string, string>>;
	readonly glass?: Exclude<GlassValue, "solid"> | undefined;
};

/** Tern whole, in tern.css's own colours: a browser that has seen nothing yet. */
export const DEFAULT_DRESS: Dress = { look: "tern", colors: {} };

/** Where this browser keeps the dress it last saw; `localStorage` is every plugin's, so the key is this plugin's name. */
export const REMEMBERED = ternLookPlugin.id("remembered");

/**
 * Reads the kept dress and puts it on `<html>`, and says nothing of what it can't read. Its text is the head script, run
 * before the first paint with none of this plugin's code there: it uses its arguments and the page's globals only.
 */
function wearKept(key: string, fallback: Dress): void {
	let dress = fallback;
	try {
		const kept = JSON.parse(localStorage.getItem(key) ?? "null");
		if (["tern", "shapes", "off"].includes(kept?.look)) dress = kept;
	} catch {}
	const root = document.documentElement;
	if (dress.look === "off") return;
	root.dataset.ternLook = dress.look;
	if (["glass", "clear"].includes(dress.glass ?? "")) root.dataset.ternGlass = dress.glass;
	for (const [name, value] of Object.entries(dress.colors ?? {}))
		if (name.startsWith("--tern-")) root.style.setProperty(name, String(value));
}

export const HEAD_SCRIPT = `(${wearKept.toString()})(${JSON.stringify(REMEMBERED)}, ${JSON.stringify(DEFAULT_DRESS)});`;

/** Wears what this browser saw last, for a page whose preferences have not answered. */
export function wearRemembered(): void {
	undress();
	wearKept(REMEMBERED, DEFAULT_DRESS);
}

export function remember(dress: Dress): void {
	try {
		localStorage.setItem(REMEMBERED, JSON.stringify(dress));
	} catch {
		// Storage full or refused: the next page starts in the default until the preferences answer.
	}
}

export function wear({ look, colors, glass }: Dress): void {
	undress();
	const root = document.documentElement;
	if (look !== "off") root.dataset.ternLook = look;
	if (look !== "off" && glass !== undefined) root.dataset.ternGlass = glass;
	for (const [name, value] of Object.entries(colors)) root.style.setProperty(name, value);
	// An open terminal paints its own colours and reads the page's again only when this attribute is written.
	const scheme = root.dataset.colorScheme;
	root.dataset.colorScheme = scheme ?? "";
	if (scheme === undefined) delete root.dataset.colorScheme;
}

/** Takes everything of this plugin off `<html>`. */
export function undress(): void {
	const root = document.documentElement;
	delete root.dataset.ternLook;
	delete root.dataset.ternGlass;
	for (const name of [...root.style]) if (name.startsWith("--tern-")) root.style.removeProperty(name);
}
