import assert from "node:assert/strict";
import { test } from "node:test";
import { downOf, pushed, shows, startOf } from "../glide.ts";

const row = (top: number, height = 28) => ({ left: 8, top, width: 287, height });
const view = { top: 0, bottom: 900 };

test("a move is read back from what a browser computes of it", () => {
	assert.equal(downOf("none"), 0);
	assert.equal(downOf(""), 0);
	assert.equal(downOf("4px"), 0);
	assert.equal(downOf("0px -12.5px"), -12.5);
});

test("a part starts where it was, middle to middle", () => {
	assert.equal(startOf(row(100), row(352), view), -252);
	assert.equal(startOf(row(352), row(100), view), 252);
	assert.equal(startOf(row(100, 28), row(98, 32), view), 0);
});

test("a part out of sight before and after doesn't move, and one that comes or goes far not the whole way", () => {
	assert.equal(startOf(row(-400), row(-120), view), 0);
	assert.equal(startOf(row(1000), row(3000), view), 0);
	assert.equal(startOf(row(3000), row(300), view), 900);
	assert.equal(startOf(row(300), row(3000), view), -900);
});

test("a part shows when any of it is in the view", () => {
	assert.equal(shows(row(-27), 0, 900), true);
	assert.equal(shows(row(-28), 0, 900), false);
	assert.equal(shows(row(899), 0, 900), true);
	assert.equal(shows(row(900), 0, 900), false);
});

test("what the rail takes is shared by the panes: all of it at the main area's start, none at its end", () => {
	assert.equal(pushed(976, 976, 243), 243);
	assert.equal(pushed(488, 976, 243), 121.5);
	assert.equal(pushed(0, 976, 243), 0);
	assert.equal(pushed(976, 976, -243), -243);
	assert.equal(pushed(0, 0, 243), 0);
});
