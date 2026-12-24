// The chosen fonts on `<html>` (`--own-font-ui` and `--own-font-code`, which tern.css puts before Tern's own), their copy
// in this browser for the next page's first paint, and the files of a font this device doesn't have.

import { SIGN_IN_STORAGE } from "@earendil-works/pi-roam/v1";
import { FONT_FILE_ROUTE, FONTS_ROUTE, type FontRole, type InstalledFace, type InstalledFont } from "./fonts.ts";
import { ternLookPlugin } from "./plugin.ts";

/** The family per role; empty: Tern's own. */
export type Fonts = Readonly<Record<FontRole, string>>;

const REMEMBERED = ternLookPlugin.id("remembered-fonts");

/** Its text is the head script, run with none of this plugin's code there: its arguments and the page's globals only. */
function wearKept(key: string): void {
	try {
		const kept = JSON.parse(localStorage.getItem(key) ?? "{}");
		for (const role of ["ui", "code"])
			if (typeof kept?.[role] === "string" && kept[role] !== "")
				document.documentElement.style.setProperty(`--own-font-${role}`, kept[role]);
	} catch {}
}

export const FONTS_HEAD_SCRIPT = `(${wearKept.toString()})(${JSON.stringify(REMEMBERED)});`;

/** `family` as a CSS string: a font's own name is data. */
export function cssFamily(family: string): string {
	return `"${family.replace(/[\p{Cc}]/gu, "").replace(/["\\]/g, "\\$&")}"`;
}

export function wearFonts(fonts: Fonts): void {
	const root = document.documentElement;
	const kept: Record<string, string> = {};
	for (const role of ["ui", "code"] as const) {
		if (fonts[role] === "") {
			root.style.removeProperty(`--own-font-${role}`);
			continue;
		}
		kept[role] = cssFamily(fonts[role]);
		root.style.setProperty(`--own-font-${role}`, kept[role]);
	}
	try {
		localStorage.setItem(REMEMBERED, JSON.stringify(kept));
	} catch {
		// Storage full or refused: the next page starts in Tern's fonts until the preferences answer.
	}
	remeasureTerminals();
}

export function takeOffFonts(): void {
	for (const role of ["ui", "code"]) document.documentElement.style.removeProperty(`--own-font-${role}`);
}

/**
 * An open terminal measures its cell again only when its box changes, never for a font: tern.css takes a hair off its
 * box while `data-own-font-turn` is there, and it measures as the hair goes and as it comes back.
 */
export function remeasureTerminals(): void {
	const root = document.documentElement;
	root.dataset.ownFontTurn = "";
	requestAnimationFrame(() => requestAnimationFrame(() => delete root.dataset.ownFontTurn));
}

async function ask(route: string): Promise<Response> {
	const token = localStorage.getItem(SIGN_IN_STORAGE);
	const answer = await fetch(route, { headers: token === null ? {} : { Authorization: `Bearer ${token}` } });
	if (!answer.ok) throw new Error(`tern-look: ${route} answered ${answer.status}`);
	return answer;
}

export async function installedFonts(): Promise<InstalledFont[]> {
	return (await (await ask(FONTS_ROUTE)).json()) as InstalledFont[];
}

/** Whether this device draws `family` itself: text in it is as wide whichever font would stand in for it. */
export function drawnHere(family: string): boolean {
	const context = document.createElement("canvas").getContext("2d");
	if (context === null) return false;
	const width = (fallback: string) => {
		context.font = `72px ${cssFamily(family)}, ${fallback}`;
		return context.measureText("mmmwwwiiillWQ@0").width;
	};
	return width("serif") === width("monospace");
}

/** The families whose files come from the Pi's machine: once one has, the device draws it as if it were its own. */
const foreign = new Set<string>();

/** The faces asked for, by id. */
const loading = new Map<string, Promise<void>>();

/**
 * Makes `family` drawable: nothing to do where the device has it, else its faces come from the Pi's machine. `faces`:
 * only its regular one, for a line of preview, or the four a page uses.
 */
export async function bringFont(font: InstalledFont, faces: "regular" | "all"): Promise<void> {
	if (!foreign.has(font.family) && drawnHere(font.family)) return;
	foreign.add(font.family);
	const wanted = faces === "regular" ? [WANTED[0]] : WANTED;
	const picked = new Set(wanted.map((want) => faceFor(font.faces, want)));
	await Promise.all([...picked].map((face) => (face === undefined ? undefined : bringFace(font.family, face))));
}

const WANTED = [
	{ weight: 400, italic: false },
	{ weight: 600, italic: false },
	{ weight: 400, italic: true },
	{ weight: 700, italic: true },
] as const;

/** The face nearest to `want`: of its slant where the family has one, then by weight, the heavier of two as near. */
export function faceFor(
	faces: readonly InstalledFace[],
	want: { readonly weight: number; readonly italic: boolean },
): InstalledFace | undefined {
	const off = ({ weight: [from, to] }: InstalledFace) => Math.max(from - want.weight, want.weight - to, 0);
	const slanted = faces.filter((face) => face.italic === want.italic);
	return [...(slanted.length > 0 ? slanted : faces)].sort((a, b) => off(a) - off(b) || b.weight[0] - a.weight[0])[0];
}

function bringFace(family: string, face: InstalledFace): Promise<void> {
	const bring = async () => {
		const file = await (await ask(`${FONT_FILE_ROUTE}/${face.id}`)).arrayBuffer();
		const [from, to] = face.weight;
		const drawn = new FontFace(family, file, {
			style: face.italic ? "italic" : "normal",
			weight: from === to ? String(from) : `${from} ${to}`,
		});
		document.fonts.add(await drawn.load());
	};
	const brought = loading.get(face.id) ?? bring();
	loading.set(face.id, brought);
	// A failed load is asked again the next time.
	brought.catch(() => loading.delete(face.id));
	return brought;
}
