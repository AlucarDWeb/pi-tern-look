import assert from "node:assert/strict";
import { test } from "node:test";
import { inflateSync } from "node:zlib";
import { drawnFrom } from "../desk-server.ts";
import { png, reach, readBmp, soften } from "../pixels.ts";

/** A 24 bit BMP of `rows` (from the top), each pixel its red, green and blue. */
function bmp(rows: readonly (readonly [number, number, number])[][], bottomUp: boolean): Buffer {
	const width = rows[0]?.length ?? 0;
	const stride = Math.ceil((width * 3) / 4) * 4;
	const file = Buffer.alloc(54 + stride * rows.length);
	file.write("BM", "latin1");
	file.writeUInt32LE(54, 10);
	file.writeInt32LE(width, 18);
	file.writeInt32LE(bottomUp ? rows.length : -rows.length, 22);
	file.writeUInt16LE(24, 28);
	rows.forEach((row, y) => {
		const line = 54 + (bottomUp ? rows.length - 1 - y : y) * stride;
		row.forEach(([red, green, blue], x) => {
			file.set([blue, green, red], line + x * 3);
		});
	});
	return file;
}

const RED = [255, 0, 0] as const;
const BLUE = [0, 0, 255] as const;

test("a BMP reads from its top, whichever way its rows lie, cut to its middle", () => {
	const rows = [
		[RED, RED, BLUE],
		[BLUE, BLUE, RED],
	].map((row) => row.map(([r, g, b]): [number, number, number] => [r, g, b]));
	for (const bottomUp of [true, false]) {
		const { data } = readBmp(bmp(rows, bottomUp), { width: 1, height: 2 });
		assert.deepEqual([...data], [...RED, ...BLUE]);
	}
	assert.throws(() => readBmp(Buffer.alloc(60), { width: 1, height: 1 }), /not a plain BMP/);
});

test("the blur keeps a flat picture and spreads an edge evenly", () => {
	const flat = { width: 8, height: 4, data: new Uint8Array(96).fill(90) };
	assert.deepEqual(soften(flat, 3).data, flat.data);
	const edge = new Uint8Array(40 * 3).fill(0, 0, 60).fill(200, 60);
	const row = soften({ width: 40, height: 1, data: edge }, 3).data.filter((_value, at) => at % 3 === 0);
	assert.equal(row[0], 0);
	assert.equal(row[39], 200);
	assert.ok(row.every((value, at) => at === 0 || value >= (row[at - 1] ?? 0)));
	assert.ok(Math.abs((row[19] ?? 0) + (row[20] ?? 0) - 200) <= 1);
});

test("a PNG holds the pixels it was made from", () => {
	const data = Uint8Array.from([10, 20, 30, 5, 250, 30, 1, 2, 3, 4, 5, 6]);
	const file = Buffer.from(png({ width: 2, height: 2, data }));
	assert.equal(file.toString("latin1", 1, 4), "PNG");
	const at = file.indexOf("IDAT");
	const rows = inflateSync(file.subarray(at + 4, at + 4 + file.readUInt32BE(at - 4)));
	const read = [0, 1].flatMap((y) => {
		const row = rows.subarray(y * 7 + 1, y * 7 + 7);
		return [...row].map((value, x) => (x < 3 ? value : (value + (row[x - 3] ?? 0)) & 255));
	});
	assert.deepEqual(read, [...data]);
});

test("a picture's reach is the grey as light as its lightest pixel, and the grey of its darkest one's bytes", () => {
	const of = (...data: number[]) => reach(png({ width: 2, height: data.length / 6, data: Uint8Array.from(data) }));
	const greys = [51, 204, 102, 153].flatMap((grey) => [grey, grey, grey]);
	assert.deepEqual(of(...greys), { light: "#cccccc", dark: "#333333" });
	// Green is lighter than blue. Blue is as light as #4c4c4c, but mixes with another colour as #121212 does.
	assert.deepEqual(of(0, 255, 0, 0, 0, 255), { light: "#dcdcdc", dark: "#121212" });
	assert.deepEqual(of(0, 0, 0, 255, 255, 255), { light: "#ffffff", dark: "#000000" });
});

test("a damaged picture is none", () => {
	const image = png({ width: 8, height: 8, data: new Uint8Array(192).map((_value, at) => at * 7) });
	assert.match(drawnFrom(image).picture, /^data:image\/png;base64,/);
	for (const damaged of [undefined, image.subarray(0, 60), image.subarray(0, 10), new Uint8Array(80)])
		assert.deepEqual(drawnFrom(damaged), { picture: "", light: "", dark: "" });
});
