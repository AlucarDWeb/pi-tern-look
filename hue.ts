// Which of the theme's six hues a project wears, and which shape. Each project this browser meets takes the hue the
// fewest others have and keeps it, so the first six all differ and a project's colour doesn't move when the list does.

import { BLOBS } from "./blobs.ts";
import { HUES } from "./hues.ts";
import { ternLookPlugin } from "./plugin.ts";

const KEPT = ternLookPlugin.id("hues");

type Hues = Record<string, number>;

/** The hues with `project`'s in them: `hues` itself where it has one already. */
export function withHue(hues: Hues, project: string): Hues {
	if (hues[project] !== undefined) return hues;
	const worn = new Array<number>(HUES).fill(0);
	for (const hue of Object.values(hues)) worn[hue - 1] = (worn[hue - 1] ?? 0) + 1;
	return { ...hues, [project]: worn.indexOf(Math.min(...worn)) + 1 };
}

/** `project`'s shape among `shapes`, from 0: one per hue, and the next one for each project that wears a hue again. */
export function shapeIn(hues: Hues, project: string, shapes: number): number {
	const hue = hues[project] ?? 1;
	const before = Object.keys(hues).slice(0, Math.max(0, Object.keys(hues).indexOf(project)));
	return (hue - 1 + before.filter((other) => hues[other] === hue).length) % shapes;
}

let hues: Hues | undefined;

/** `project`'s hue, from 1 to `HUES`. */
export function hueOf(project: string): number {
	hues ??= kept();
	const next = withHue(hues, project);
	if (next !== hues) {
		hues = next;
		try {
			localStorage.setItem(KEPT, JSON.stringify(hues));
		} catch {
			// Storage full or refused: the hues last as long as the page.
		}
	}
	return hues[project] ?? 1;
}

/** Which of `BLOBS` is `project`'s. */
export function shapeOf(project: string): number {
	hueOf(project);
	return shapeIn(hues ?? {}, project, BLOBS.length);
}

function kept(): Hues {
	try {
		const read: unknown = JSON.parse(localStorage.getItem(KEPT) ?? "{}");
		if (typeof read !== "object" || read === null) return {};
		const valid = Object.entries(read).filter(([, hue]) => Number.isInteger(hue) && hue >= 1 && hue <= HUES);
		return Object.fromEntries(valid);
	} catch {
		return {};
	}
}
