import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { contrast, mixed } from "../contrast.ts";
import { colorsOf, DEFAULT_THEME, THEMES, themeOf } from "../theme.ts";
import { COLORS } from "../themes.ts";

test("every theme gives every colour, under an id of its own", () => {
	assert.equal(THEMES.dark.length, 54);
	assert.equal(THEMES.light.length, 48);
	for (const themes of Object.values(THEMES)) {
		assert.equal(new Set(themes.map((theme) => theme.id)).size, themes.length);
		for (const theme of themes) {
			assert.equal(theme.colors.length, COLORS.length, theme.id);
			assert.equal(theme.dots.length, 7, theme.id);
			for (const color of [...theme.colors, ...theme.dots]) assert.match(color, /^#[0-9a-f]{6}$/, theme.id);
		}
	}
});

test("tern.css carries the default themes' colours", () => {
	const css = readFileSync(new URL("../tern.css", import.meta.url), "utf8");
	const colors = colorsOf(themeOf("dark", DEFAULT_THEME.dark), themeOf("light", DEFAULT_THEME.light));
	for (const [name, value] of Object.entries(colors))
		assert.ok(css.includes(`${name}: ${value};`), `${name}: ${value}`);
});

test("an id no theme has wears the default", () => {
	assert.equal(themeOf("dark", "gone").id, DEFAULT_THEME.dark);
	assert.equal(themeOf("light", "abyss").id, DEFAULT_THEME.light);
});

test("an agent's output reads in every theme", () => {
	const names = [
		"md-heading",
		"md-code",
		"md-link",
		"md-quote",
		"thinking",
		"tool-title",
		"tool-output",
		"command",
		"path",
	];
	for (const theme of Object.values(THEMES).flat()) {
		const color = (name: string) => theme.colors[COLORS.indexOf(name as (typeof COLORS)[number])] ?? "";
		for (const name of names) {
			const read = contrast(color(name), color("pane"));
			assert.ok(read >= 4.4, `${theme.id}: ${name} reads ${read.toFixed(2)}`);
		}
		// Inline code stands on a tint of itself (output.css).
		const code = contrast(color("md-code"), mixed(color("md-code"), color("pane"), 0.12));
		assert.ok(code >= 3.5, `${theme.id}: inline code reads ${code.toFixed(2)}`);
	}
});
