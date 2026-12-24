// The fonts a person may dress the page in, shared by the server (which finds them) and the page (which wears them).

import { str } from "@earendil-works/pi-roam/v1";
import { ternLookPlugin } from "./plugin.ts";

/** What a chosen font is for: the interface and the answers, or code and the terminal. */
export type FontRole = "ui" | "code";

export const FONT_ROLES = ["ui", "code"] as const;

/** The interface's font family; empty: Tern's own. */
export const UiFont = ternLookPlugin.preference<string>("ui-font", {
	version: 1,
	schema: str({ max: 128 }),
	default: "",
});

/** The code's and the terminal's font family; empty: Tern's own. */
export const CodeFont = ternLookPlugin.preference<string>("code-font", {
	version: 1,
	schema: str({ max: 128 }),
	default: "",
});

/** One file of a family. */
export type InstalledFace = {
	/** Its id in `FONT_FILE_ROUTE`. */
	readonly id: string;
	/** The weights it draws: one, or a variable font's range. */
	readonly weight: [number, number];
	readonly italic: boolean;
};

/** A font family installed on the Pi's machine. */
export type InstalledFont = {
	readonly family: string;
	/** Whether every character is as wide as the next, as code and a terminal want. */
	readonly mono: boolean;
	/** Whether it carries Nerd Fonts' icons. */
	readonly nerd: boolean;
	readonly faces: InstalledFace[];
};

/** `GET`: the installed families, an `InstalledFont[]`. */
export const FONTS_ROUTE = ternLookPlugin.route("fonts");

/** `GET <this>/<face id>`: a face's file, for a device that doesn't have the font. */
export const FONT_FILE_ROUTE = ternLookPlugin.route("font");
