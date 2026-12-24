// A dark and a light Tern theme as the page's `--tern-*` colours. Both sides go into one value (`light-dark()`), so the
// page follows Pi's own Theme, the device's scheme included, without this plugin watching either.

import { HUES, huesOf } from "./hues.ts";
import { COLORS, DARK_THEMES, LIGHT_THEMES, type TernTheme } from "./themes.ts";

export type Scheme = "dark" | "light";

/** The themes of a scheme, in Tern's order. */
export const THEMES: Readonly<Record<Scheme, readonly TernTheme[]>> = { dark: DARK_THEMES, light: LIGHT_THEMES };

/** The theme each scheme wears until the person picks one: the ones whose colours tern.css carries. */
export const DEFAULT_THEME: Readonly<Record<Scheme, string>> = { dark: "abyss", light: "classic" };

/** The scheme's theme of that id; its default's for an id no theme has (one Tern dropped since it was picked). */
export function themeOf(scheme: Scheme, id: string): TernTheme {
	const themes = THEMES[scheme];
	const theme = themes.find((each) => each.id === id) ?? themes.find((each) => each.id === DEFAULT_THEME[scheme]);
	if (theme === undefined) throw new Error(`no ${scheme} Tern theme`);
	return theme;
}

/** The custom properties the two themes give the page. */
export function colorsOf(dark: TernTheme, light: TernTheme): Record<string, string> {
	const lights = huesOf(light, HUES);
	return Object.fromEntries([
		...COLORS.map((name, at) => [`--tern-${name}`, `light-dark(${light.colors[at]}, ${dark.colors[at]})`]),
		...huesOf(dark, HUES).map((hue, at) => [`--tern-hue-${at + 1}`, `light-dark(${lights[at]}, ${hue})`]),
	]);
}
