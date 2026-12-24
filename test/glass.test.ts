import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { contrast, mixed } from "../contrast.ts";
import { paletteOf, type Shares, sharesOf, sharesOver } from "../glass.ts";
import { HUES, huesOf } from "../hues.ts";
import { png, reach } from "../pixels.ts";
import { type Scheme, THEMES } from "../theme.ts";
import { COLORS, type TernTheme } from "../themes.ts";

const css = (name: string) => readFileSync(new URL(`../${name}.css`, import.meta.url), "utf8");

/** How many times the row's share of the frame the tab on screen has under it (glass.css). */
const TAB = Number(/min\(100%, ([\d.]+) \* var\(--tern-under-share-dark/.exec(css("glass"))?.[1]);
assert.ok(TAB > 0, "glass.css says how much of the frame is under the tab");

/** The grey desktop hardest for a scheme's text, and the kindest. */
const HARDEST = { dark: "#ffffff", light: "#000000" } as const;
const KINDEST = { dark: "#000000", light: "#ffffff" } as const;

/** Colours all over, and two dark reds. */
const COLOURS = [0, 85, 170, 255]
	.flatMap((red, _at, steps) => steps.flatMap((green) => steps.map((blue) => [red, green, blue])))
	.concat([
		[160, 24, 24],
		[122, 16, 48],
	]);

/** Desktops of one colour, and of two far apart: the colours in them, and how far each desktop goes. */
const DESKTOPS = COLOURS.flatMap((colour, at) => {
	const other = COLOURS[(at + 29) % COLOURS.length] ?? colour;
	return [[colour], [colour, other]].map((pixels) => ({
		colours: pixels.map((pixel) => `#${Buffer.from(pixel).toString("hex")}`),
		...reach(png({ width: pixels.length, height: 1, data: Uint8Array.from(pixels.flat()) })),
	}));
});

/** The hues a row may have. */
function rowsOf(theme: TernTheme): string[] {
	return [...huesOf(theme, HUES), theme.colors[COLORS.indexOf("accent")] ?? ""];
}

/** Everything read on the frame over `desktop`, and how well. */
function reads(
	scheme: Scheme,
	theme: TernTheme,
	shares: Shares,
	desktop: string,
	hues = rowsOf(theme),
): Record<string, number> {
	const { frame, ink, quiet } = paletteOf(theme);
	const behind = mixed(frame, desktop, shares.page / 100);
	const under = mixed(frame, behind, shares.under / 100);
	const quieter = mixed(ink, quiet, shares.quiet / 100);
	// tern.css's tints: the tab on screen stands on `--tern-selected`, the row on 14% of its hue, a hovered one on 6% ink.
	const plate = mixed(frame, behind, Math.min(1, (TAB * shares.under) / 100));
	const tab = scheme === "dark" ? mixed(ink, plate, 0.1) : "#ffffff";
	return {
		ink: contrast(ink, behind),
		"quiet text": contrast(quieter, behind),
		"the tab on screen": contrast(quieter, tab),
		"the row on screen": Math.min(...hues.map((hue) => contrast(ink, mixed(hue, under, 0.14)))),
		"a hovered row": contrast(ink, mixed(ink, behind, 0.06)),
	};
}

test("text on the frame reads in every theme, over a desktop of any colour", () => {
	for (const [through, least] of [
		["glass", 4.5],
		["clear", 3],
	] as const)
		for (const scheme of ["dark", "light"] as const)
			for (const theme of THEMES[scheme]) {
				const hues = rowsOf(theme);
				const known = new Map<string, Shares>();
				for (const { colours, light, dark } of DESKTOPS) {
					const grey = scheme === "dark" ? light : dark;
					const shares = known.get(grey) ?? sharesOver(through, scheme, paletteOf(theme), grey);
					known.set(grey, shares);
					for (const colour of colours)
						for (const [text, read] of Object.entries(reads(scheme, theme, shares, colour, hues)))
							if (!(read >= least))
								assert.fail(
									`${theme.id}, ${through}, ${colours}: ${text} reads ${read.toFixed(2)} on ${colour}`,
								);
				}
			}
});

test("the frame has no more of its colour than its text needs", () => {
	for (const scheme of ["dark", "light"] as const)
		for (const theme of THEMES[scheme]) {
			const palette = paletteOf(theme);
			const like = sharesOver("glass", scheme, palette, HARDEST[scheme]);
			const read = reads(scheme, theme, like, HARDEST[scheme])["quiet text"] ?? 0;
			assert.ok(read < 5.3, `${theme.id}: quiet text reads ${read.toFixed(2)}`);
			assert.ok(sharesOver("clear", scheme, palette, HARDEST[scheme]).page < like.page, theme.id);
		}
});

test("over a desktop kind to the scheme the shares are Tern's", () => {
	for (const scheme of ["dark", "light"] as const)
		for (const theme of THEMES[scheme])
			assert.deepEqual(
				sharesOver("glass", scheme, paletteOf(theme), KINDEST[scheme]),
				scheme === "dark"
					? { page: 38, pane: 60, quiet: 65, under: 0 }
					: { page: 62, pane: 80, quiet: 65, under: 0 },
			);
});

test("a pane looks as it did with Tern's shares alone, and never reads worse", () => {
	const tern = { dark: { page: 38, pane: 60 }, light: { page: 62, pane: 80 } } as const;
	const bytes = (color: string) => [1, 3, 5].map((at) => Number.parseInt(color.slice(at, at + 2), 16));
	for (const scheme of ["dark", "light"] as const)
		for (const theme of THEMES[scheme]) {
			const { frame, pane, ink } = paletteOf(theme);
			for (const desktop of ["#ffffff", "#e0c8a8", "#808080", "#283048", "#000000"]) {
				const drawn = ({ page, pane: share }: Pick<Shares, "page" | "pane">) =>
					mixed(pane, mixed(frame, desktop, page / 100), share / 100);
				const shares = sharesOver("glass", scheme, paletteOf(theme), desktop);
				const [now, was] = [drawn(shares), drawn(tern[scheme])];
				assert.ok(
					contrast(ink, now) >= contrast(ink, was) - 0.05,
					`${theme.id} over ${desktop}: ${now}, was ${was}`,
				);
				// A theme whose frame takes nearly all of the desktop leaves its panes less of it than they had.
				if (shares.pane === 20) continue;
				const apart = Math.max(...bytes(now).map((byte, at) => Math.abs(byte - (bytes(was)[at] ?? 0))));
				assert.ok(apart <= 6, `${theme.id} over ${desktop}: ${now}, was ${was}`);
			}
		}
});

test("glass.css draws with every share, and falls back to Tern's", () => {
	const sheet = css("glass");
	const kind = {
		...sharesOf("glass", { light: "#ffffff", dark: "#ffffff" }),
		...Object.fromEntries(
			Object.entries(sharesOf("glass", { light: "#000000", dark: "#000000" })).filter(([name]) =>
				name.endsWith("dark"),
			),
		),
	};
	assert.equal(Object.keys(kind).length, 8);
	for (const [name, share] of Object.entries(kind)) assert.ok(sheet.includes(`var(${name}, ${share})`), name);
});
