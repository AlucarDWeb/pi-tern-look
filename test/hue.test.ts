import assert from "node:assert/strict";
import { test } from "node:test";
import { BLOBS } from "../blobs.ts";
import { contrast, mixed } from "../contrast.ts";
import { shapeIn, withHue } from "../hue.ts";
import { distance, HUES, huesOf, labOf } from "../hues.ts";
import { THEMES } from "../theme.ts";
import { COLORS } from "../themes.ts";

test("the first projects all take different hues, and a project keeps its own", () => {
	const names = Array.from({ length: HUES }, (_, at) => `project-${at}`);
	const hues = names.reduce(withHue, {});
	assert.equal(new Set(Object.values(hues)).size, HUES);
	assert.equal(withHue(hues, "project-3"), hues);
	assert.equal(withHue(hues, "one-more")["project-0"], hues["project-0"]);
});

test("a new project takes the hue the fewest others have", () => {
	assert.equal(withHue({ a: 1, b: 2, c: 3, d: 4, e: 6 }, "new").new, 5);
	assert.equal(withHue({ a: 1, b: 2, c: 3, d: 4, e: 5, f: 6, g: 1 }, "new").new, 2);
});

test("projects that share a hue differ in shape, and a project keeps its own", () => {
	const names = Array.from({ length: HUES * BLOBS.length }, (_, at) => `project-${at}`);
	const hues = names.reduce(withHue, {});
	const worn = names.map((name) => `${hues[name]} ${shapeIn(hues, name, BLOBS.length)}`);
	assert.equal(new Set(worn).size, names.length);
	const more = withHue(hues, "one-more");
	assert.deepEqual(
		names.map((name) => `${more[name]} ${shapeIn(more, name, BLOBS.length)}`),
		worn,
	);
});

test("every theme's hues are apart, and read on the rail as line and as blob", () => {
	for (const [scheme, themes] of Object.entries(THEMES))
		for (const theme of themes) {
			const hues = huesOf(theme, HUES);
			assert.equal(hues.length, HUES);
			const frame = theme.colors[COLORS.indexOf("frame")] ?? "";
			for (const [at, hue] of hues.entries()) {
				for (const other of hues.slice(at + 1))
					assert.ok(distance(labOf(hue), labOf(other)) > 0.025, `${scheme} ${theme.id}: ${hue} ${other}`);
				assert.ok(contrast(hue, frame) >= 3, `${scheme} ${theme.id}: ${hue} on the frame`);
				// project-blob.module.css's mix, for the projects the person isn't in.
				const quiet = contrast(mixed(hue, frame, 0.82), frame);
				assert.ok(quiet >= 2.25, `${scheme} ${theme.id}: eyes in quiet ${hue} read ${quiet.toFixed(2)}`);
			}
		}
});
