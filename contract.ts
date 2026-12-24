// The person's choices, shared by the server (which keeps them) and the page (which draws them).

import { oneOf, str } from "@earendil-works/pi-roam/v1";
import { ternLookPlugin } from "./plugin.ts";
import { DEFAULT_THEME } from "./theme.ts";

/** How much of Tern the page wears: all of it, its fonts, shapes and motion over Pi's own colours, or nothing. */
export type LookValue = "tern" | "shapes" | "off";

export const LOOKS = ["tern", "shapes", "off"] as const;

export const Look = ternLookPlugin.preference<LookValue>("look", {
	version: 1,
	schema: oneOf(...LOOKS),
	default: "tern",
});

/** The Tern theme worn while the page is dark: its id. */
export const DarkTheme = ternLookPlugin.preference<string>("dark-theme", {
	version: 1,
	schema: str({ max: 64 }),
	default: DEFAULT_THEME.dark,
});

/** The Tern theme worn while the page is light: its id. */
export const LightTheme = ternLookPlugin.preference<string>("light-theme", {
	version: 1,
	schema: str({ max: 64 }),
	default: DEFAULT_THEME.light,
});

/** How much of the desktop the page lets through: Tern's own opacity, more, or none. */
export type GlassValue = "glass" | "clear" | "solid";

export const GLASSES = ["glass", "clear", "solid"] as const;

export const Glass = ternLookPlugin.preference<GlassValue>("glass", {
	version: 1,
	schema: oneOf(...GLASSES),
	default: "glass",
});

/** Whether the page moves as the device asks (its Reduce Motion), or whatever it says, as Tern does. */
export type MotionValue = "always" | "device";

export const MOTIONS = ["device", "always"] as const;

export const Motion = ternLookPlugin.preference<MotionValue>("motion", {
	version: 1,
	schema: oneOf(...MOTIONS),
	default: "device",
});
