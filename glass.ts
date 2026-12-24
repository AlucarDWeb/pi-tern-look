// How much of the frame's and the panes' colour lies over the desktop (glass.css): Tern's own shares, and more of the
// frame's over a desktop on which its text would not read, a light one in the dark and a dark one in the light.

import type { GlassValue } from "./contract.ts";
import { contrast, mixed, type Reach } from "./contrast.ts";
import type { Scheme } from "./theme.ts";
import { COLORS, type TernTheme } from "./themes.ts";

type Through = Exclude<GlassValue, "solid">;

/**
 * The frame's and the pane's own colour over what is behind them, in percent, as Tern has them at an Opacity of 60, its
 * default ("Like Tern"), and of 35 ("More"): in the light 5% + 95% of it and 50% + 50% of it, in the dark 100% - 155% of
 * what it lacks, and itself.
 */
const OWN: Readonly<Record<Through, Readonly<Record<Scheme, { readonly page: number; readonly pane: number }>>>> = {
	glass: { light: { page: 62, pane: 80 }, dark: { page: 38, pane: 60 } },
	clear: { light: { page: 38, pane: 67 }, dark: { page: 0, pane: 35 } },
};

/** The contrast kept on the frame for the ink and for quiet text. More lets more through than Like Tern, so less. */
export const READS: Readonly<Record<Through, { readonly ink: number; readonly quiet: number }>> = {
	glass: { ink: 5.15, quiet: 4.65 },
	clear: { ink: 3.8, quiet: 3.4 },
};

/** How much of quiet text is the ink, at least, in percent; the rest is Tern's quiet colour. */
const QUIET = 65;

/** The strongest tint on the frame, a row's (tern.css), here of the ink itself: few hues come nearer to it. */
const TINT = 0.14;

/** What a pane keeps of its own colour, at least, in percent: it stays apart from the frame. */
const PANE = 20;

/** The colours that decide: the frame's, a pane's, the ink, and the ink of quiet text. */
export type Palette = { readonly frame: string; readonly pane: string; readonly ink: string; readonly quiet: string };

/** For "Without colors": Pi's own palette, its inks some way to the frame, as a theme plugin's may be weaker. */
const ANY: Readonly<Record<Scheme, Palette>> = {
	light: { frame: "#f9f9f9", pane: "#fcfcfc", ink: "#2a2a2a", quiet: "#646464" },
	dark: { frame: "#161616", pane: "#1b1b1b", ink: "#dedede", quiet: "#a4a4a4" },
};

export function paletteOf({ colors }: TernTheme): Palette {
	const color = (name: (typeof COLORS)[number]) => colors[COLORS.indexOf(name)] ?? "";
	return { frame: color("frame"), pane: color("pane"), ink: color("ink"), quiet: color("ink-3") };
}

/**
 * Shares in percent: of the frame's colour over the desktop, of a pane's over that, of the ink in quiet text, and of the
 * frame's colour once more under a tint (the row and the tab on screen).
 */
export type Shares = { readonly page: number; readonly pane: number; readonly quiet: number; readonly under: number };

/** The first percent from `least` that `reads`; all of it where none does. */
function percent(least: number, reads: (share: number) => boolean): number {
	for (let share = least; share < 100; share++) if (reads(share / 100)) return share;
	return 100;
}

/** The shares over a desktop that goes as far from the scheme as `grey`. */
export function sharesOver(
	through: Through,
	scheme: Scheme,
	{ frame, pane, ink, quiet }: Palette,
	grey: string,
): Shares {
	const own = OWN[through][scheme];
	const page = percent(own.page, (share) => contrast(ink, mixed(frame, grey, share)) >= READS[through].ink);
	const behind = mixed(frame, grey, page / 100);
	// The desktop's part that the frame takes from a pane, the pane gives back, until it would read worse than with Tern's
	// shares. Not in More, where the panes had more of the desktop than their own text bears.
	const before = contrast(ink, mixed(pane, mixed(frame, grey, own.page / 100), own.pane / 100));
	const same = percent(PANE, (share) => contrast(ink, mixed(pane, behind, share)) >= before);
	return {
		page,
		pane: through === "clear" || page === own.page ? own.pane : Math.min(own.pane, same),
		quiet: percent(QUIET, (share) => contrast(mixed(ink, quiet, share), behind) >= READS[through].quiet),
		under: percent(0, (share) => contrast(ink, mixed(ink, mixed(frame, behind, share), TINT)) >= READS[through].ink),
	};
}

/** The shares as glass.css's custom properties; `palettes` where the page wears Tern's colours. */
export function sharesOf(
	through: Through,
	{ light, dark }: Reach,
	palettes: Readonly<Record<Scheme, Palette>> = ANY,
): Record<string, string> {
	const shares = {
		light: sharesOver(through, "light", palettes.light, dark),
		dark: sharesOver(through, "dark", palettes.dark, light),
	};
	return Object.fromEntries(
		(["light", "dark"] as const).flatMap((scheme) =>
			Object.entries(shares[scheme]).map(([name, share]) => [`--tern-${name}-share-${scheme}`, `${share}%`]),
		),
	);
}
