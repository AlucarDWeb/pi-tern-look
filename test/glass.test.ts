import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { HUES, huesOf } from "../hues.ts";
import { png, type Reach, reach } from "../pixels.ts";
import { type Scheme, THEMES } from "../theme.ts";
import { COLORS, type TernTheme } from "../themes.ts";
import { contrast, mixed } from "./contrast.ts";

const css = readFileSync(new URL("../glass.css", import.meta.url), "utf8");

/** The numbers of `pattern`'s groups in glass.css, which has it once. */
function numbers(pattern: RegExp): number[] {
	const [found, ...more] = css.matchAll(new RegExp(pattern, "g"));
	assert.ok(found !== undefined && more.length === 0, `glass.css has ${pattern} once`);
	return found.slice(1).map(Number);
}

const FRAME = String.raw`color-mix\(in srgb, var\(--tern-frame\) (\d+)%, transparent\)`;
const [likeLight = 0, likeDark = 0] = numbers(
	new RegExp(String.raw`--tern-page-through: light-dark\(\s*${FRAME},\s*${FRAME}\s*\)`),
);
const [moreLight = 0] = numbers(new RegExp(String.raw`--tern-page-through: light-dark\(${FRAME}, transparent\)`));
const [far = 0] = numbers(/--tern-desk-reach: ([\d.]+);/);
const [quiet = 0] = numbers(/--tern-ink-on-frame: color-mix\(in srgb, var\(--tern-ink\) (\d+)%, var\(--tern-ink-3\)\)/);
const [hue = 0, shown = 0] = numbers(
	/color-mix\(in srgb, color-mix\(in srgb, var\(--tern-row\) (\d+)%, var\(--tern-frame\)\) (\d+)%, transparent\)/,
);

/** The frame's own share over the picture, in percent. */
const FRAME_SHARE = { glass: { light: likeLight, dark: likeDark }, clear: { light: moreLight, dark: 0 } };

/** `picture` under glass.css's veil. */
function veiled(scheme: Scheme, picture: string, { light, dark }: Reach): string {
	const veil = Math.max(0, 1 - far / (scheme === "dark" ? light : dark));
	return mixed(scheme === "dark" ? "#000000" : "#ffffff", picture, veil);
}

/** What reads worst on the frame over the picture hardest for the scheme, and how well. */
function worst(scheme: Scheme, glass: keyof typeof FRAME_SHARE, theme: TernTheme): { text: string; read: number } {
	const color = (name: (typeof COLORS)[number]) => theme.colors[COLORS.indexOf(name)] ?? "";
	const [ink, frame] = [color("ink"), color("frame")];
	const [picture, reached] =
		scheme === "dark" ? ["#ffffff", { light: 1, dark: 0.01 }] : ["#000000", { light: 0.01, dark: 1 }];
	const behind = mixed(frame, veiled(scheme, picture, reached), FRAME_SHARE[glass][scheme] / 100);
	// tern.css: a tab on screen stands on `--tern-selected`.
	const tab = scheme === "dark" ? mixed(ink, behind, 0.1) : "#ffffff";
	const rows = [...huesOf(theme, HUES), color("accent")].map((row) =>
		mixed(mixed(row, frame, hue / 100), behind, shown / 100),
	);
	const reads: [string, number][] = [
		["quiet text", contrast(mixed(ink, color("ink-3"), quiet / 100), behind)],
		["the tab on screen", contrast(ink, tab)],
		...rows.map((row): [string, number] => ["the row on screen", contrast(ink, row)]),
	];
	const [text, read] = reads.reduce((low, each) => (each[1] < low[1] ? each : low));
	return { text, read };
}

test("text on the frame reads in every theme, over a white desktop in the dark and a black one in the light", () => {
	for (const [glass, least] of [
		["glass", 4.5],
		["clear", 3],
	] as const)
		for (const scheme of ["dark", "light"] as const)
			for (const theme of THEMES[scheme]) {
				const { text, read } = worst(scheme, glass, theme);
				assert.ok(read >= least, `${theme.id}, ${glass}: ${text} reads ${read.toFixed(2)}`);
			}
});

test("a desktop as dark as a dark page, or as light as a light one, has no veil", () => {
	const flat = (value: number) => reach(png({ width: 2, height: 2, data: new Uint8Array(12).fill(value) }));
	assert.equal(veiled("dark", "#303030", flat(0x30)), "#303030");
	assert.equal(veiled("light", "#d0d0d0", flat(0xd0)), "#d0d0d0");
	assert.equal(veiled("dark", "#ffffff", flat(255)), "#5c5c5c");
	assert.equal(veiled("light", "#000000", flat(0)), "#a3a3a3");
});
