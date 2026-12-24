import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { HEAD_SCRIPT, REMEMBERED } from "../apply.ts";

type Drawn = {
	readonly look: string | undefined;
	readonly glass?: string | undefined;
	readonly colors: Record<string, string>;
};

/** What the head script puts on a page whose storage answers `read`. */
function drawn(read: () => string | null): Drawn {
	const dataset: { ternLook?: string; ternGlass?: string } = {};
	const colors: Record<string, string> = {};
	const style = {
		setProperty(name: string, value: string) {
			colors[name] = value;
		},
	};
	const localStorage = { getItem: (key: string) => (key === REMEMBERED ? read() : null) };
	runInNewContext(HEAD_SCRIPT, { document: { documentElement: { dataset, style } }, localStorage });
	return { look: dataset.ternLook, ...(dataset.ternGlass === undefined ? {} : { glass: dataset.ternGlass }), colors };
}

test("the head script draws the look and the colours this browser saw last", () => {
	const kept = JSON.stringify({ look: "tern", colors: { "--tern-pane": "#123456" } });
	assert.deepEqual(
		drawn(() => kept),
		{ look: "tern", colors: { "--tern-pane": "#123456" } },
	);
	assert.equal(drawn(() => '{"look":"off","colors":{}}').look, undefined);
});

test("the head script sets no property but this plugin's", () => {
	const kept = JSON.stringify({ look: "tern", colors: { "--semantic-color-text-primary": "red" } });
	assert.deepEqual(drawn(() => kept).colors, {});
});

test("the head script draws the default for storage that is empty, unreadable, unknown or refused", () => {
	const refused = () => {
		throw new Error("refused");
	};
	// `tern` alone is what version 0.1.0 kept.
	for (const read of [() => null, () => "tern", () => "3", () => '{"look":"<img>"}', refused])
		assert.deepEqual(drawn(read), { look: "tern", colors: {} });
});

test("the head script lets the desktop through as this browser saw it last, and only then", () => {
	const kept = (glass: string, look = "tern") => JSON.stringify({ look, colors: {}, glass });
	assert.equal(drawn(() => kept("clear")).glass, "clear");
	assert.equal(drawn(() => kept("<img>")).glass, undefined);
	assert.equal(drawn(() => kept("glass", "off")).glass, undefined);
});
