import assert from "node:assert/strict";
import { copyFile, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { runInNewContext } from "node:vm";
import { cssFamily, FONTS_HEAD_SCRIPT, faceFor } from "../font-wear.ts";
import { FontShelf } from "../fonts-server.ts";

/** A font of one family with the tables the reader reads, and no glyphs. */
function font(options: {
	family: string;
	legacy?: string;
	weight: number;
	italic?: boolean;
	width?: number;
	fixed?: boolean;
	letters?: boolean;
}): Buffer {
	const names = [[1, options.legacy ?? options.family] as const, [16, options.family] as const];
	const strings = names.map(([, text]) => Buffer.from(text, "utf16le").swap16());
	const name = Buffer.alloc(6 + names.length * 12);
	name.writeUInt16BE(names.length, 2);
	name.writeUInt16BE(name.length, 4);
	let offset = 0;
	for (const [at, [id]] of names.entries()) {
		const length = strings[at]?.length ?? 0;
		for (const [field, value] of [3, 1, 0x409, id, length, offset].entries())
			name.writeUInt16BE(value, 6 + at * 12 + field * 2);
		offset += length;
	}
	const os2 = Buffer.alloc(96);
	os2.writeUInt16BE(options.weight, 4);
	os2.writeUInt16BE(options.width ?? 5, 6);
	os2.writeUInt32BE(options.letters === false ? 0 : 1, 42);
	os2.writeUInt16BE(options.italic === true ? 1 : 0, 62);
	const post = Buffer.alloc(32);
	post.writeUInt32BE(options.fixed === true ? 1 : 0, 12);
	const tables = [
		["OS/2", os2] as const,
		["name", Buffer.concat([name, ...strings])] as const,
		["post", post] as const,
	];
	const head = Buffer.alloc(12 + tables.length * 16);
	head.writeUInt32BE(0x00010000, 0);
	head.writeUInt16BE(tables.length, 4);
	let start = head.length;
	for (const [at, [tag, table]] of tables.entries()) {
		head.write(tag, 12 + at * 16, "latin1");
		head.writeUInt32BE(start, 12 + at * 16 + 8);
		head.writeUInt32BE(table.length, 12 + at * 16 + 12);
		start += table.length;
	}
	return Buffer.concat([head, ...tables.map(([, table]) => table)]);
}

let folder = "";
before(async () => {
	folder = await mkdtemp(join(tmpdir(), "tern-fonts-"));
});
after(async () => {
	await rm(folder, { recursive: true });
});

test("the shelf lists families by their typographic name, their normal width only, and skips what is no font", async () => {
	await writeFile(join(folder, "a.ttf"), font({ family: "Hack Nerd Font", legacy: "Hack NF", weight: 400 }));
	await writeFile(join(folder, "b.ttf"), font({ family: "Hack Nerd Font", weight: 700, italic: true }));
	await writeFile(join(folder, "c.ttf"), font({ family: "Hack Nerd Font", weight: 400, width: 7 }));
	await writeFile(join(folder, "d.otf"), font({ family: "Hack Nerd Font Propo", weight: 400 }));
	await writeFile(join(folder, "e.TTF"), font({ family: "Plain Mono", weight: 400, fixed: true }));
	await writeFile(join(folder, "f.ttf"), font({ family: "Symbols Nerd Font", weight: 400, letters: false }));
	await writeFile(join(folder, "broken.ttf"), "not a font at all");
	await writeFile(join(folder, "cut.ttf"), font({ family: "Cut", weight: 400 }).subarray(0, 90));
	const shelf = new FontShelf([folder, join(folder, "missing")]);
	const families = await shelf.families();
	assert.deepEqual(
		families.map(({ family, mono, nerd, faces }) => [family, mono, nerd, faces.length]),
		[
			["Hack Nerd Font", true, true, 2],
			["Hack Nerd Font Propo", false, true, 1],
			["Plain Mono", true, false, 1],
		],
	);
	const id = families[2]?.faces[0]?.id ?? "";
	assert.equal((await new FontShelf([folder]).file(id))?.path, join(folder, "e.TTF"));
	assert.equal(await shelf.file("../../etc/passwd"), undefined);
	// A file replaced has another id, so no browser shows the old one from its cache.
	await copyFile(join(folder, "a.ttf"), join(folder, "e.TTF"));
	await shelf.families();
	assert.equal(await shelf.file(id), undefined);
});

test("a face is picked by slant, then by the nearest weight", () => {
	const face = (id: string, weight: [number, number], italic = false) => ({ id, weight, italic });
	const faces = [
		face("light", [300, 300]),
		face("regular", [400, 400]),
		face("bold", [700, 700]),
		face("it", [400, 400], true),
	];
	assert.equal(faceFor(faces, { weight: 400, italic: false })?.id, "regular");
	assert.equal(faceFor(faces, { weight: 600, italic: false })?.id, "bold");
	assert.equal(faceFor(faces, { weight: 700, italic: true })?.id, "it");
	assert.equal(faceFor([face("var", [100, 900])], { weight: 600, italic: true })?.id, "var");
	assert.equal(faceFor([], { weight: 400, italic: false }), undefined);
});

test("a font's name stays one CSS string", () => {
	assert.equal(cssFamily("Hack Nerd Font"), '"Hack Nerd Font"');
	assert.equal(cssFamily('a", x; } \\'), '"a\\", x; } \\\\"');
	assert.equal(cssFamily("a\nb"), '"ab"');
});

test("the head script wears the fonts this browser saw last, and nothing it can't read", () => {
	const drawn = (kept: string | null) => {
		const worn: Record<string, string> = {};
		const style = { setProperty: (name: string, value: string) => Object.assign(worn, { [name]: value }) };
		runInNewContext(FONTS_HEAD_SCRIPT, {
			document: { documentElement: { style } },
			localStorage: { getItem: () => kept },
		});
		return worn;
	};
	assert.deepEqual(drawn('{"code":"\\"Hack Nerd Font\\""}'), { "--own-font-code": '"Hack Nerd Font"' });
	for (const kept of [null, "broken", "3", '{"ui":4}']) assert.deepEqual(drawn(kept), {});
});
