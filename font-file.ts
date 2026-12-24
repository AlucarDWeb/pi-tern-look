// What a TrueType or OpenType file says of itself: read from its `name`, `OS/2`, `post` and `fvar` tables alone, a few
// kilobytes of a file of megabytes.

import type { FileHandle } from "node:fs/promises";
import { open } from "node:fs/promises";

export type FontFacts = {
	/** The family as CSS names it: the typographic one, else the legacy one. */
	readonly family: string;
	readonly weight: readonly [number, number];
	readonly italic: boolean;
	/** Whether it is of its family's normal width, not condensed or extended. */
	readonly normalWidth: boolean;
	readonly fixedPitch: boolean;
	/** Whether it draws letters, not icons alone. */
	readonly letters: boolean;
};

const TRUETYPE = 0x00010000;
const OPENTYPE = 0x4f54544f; // "OTTO"

/** No real table read here is larger; a broken file's length is not believed. */
const TABLE_MAX = 1 << 20;

/** The file's facts, or `undefined` for one that is no single font (a collection, a broken file). */
export async function readFontFacts(path: string): Promise<FontFacts | undefined> {
	const file = await open(path, "r");
	try {
		const head = await bytes(file, 0, 12);
		if (head === undefined || ![TRUETYPE, OPENTYPE].includes(head.readUInt32BE(0))) return undefined;
		const directory = await bytes(file, 12, head.readUInt16BE(4) * 16);
		if (directory === undefined) return undefined;
		const table = async (tag: string): Promise<Buffer | undefined> => {
			for (let at = 0; at < directory.length; at += 16)
				if (directory.toString("latin1", at, at + 4) === tag)
					return await bytes(file, directory.readUInt32BE(at + 8), directory.readUInt32BE(at + 12));
			return undefined;
		};
		const names = await table("name");
		const family = names === undefined ? undefined : (nameOf(names, 16) ?? nameOf(names, 1));
		const os2 = await table("OS/2");
		if (family === undefined || os2 === undefined || os2.length < 64) return undefined;
		const post = await table("post");
		const weight = os2.readUInt16BE(4);
		return {
			family,
			weight: weightAxis(await table("fvar")) ?? [weight, weight],
			// fsSelection's ITALIC and OBLIQUE.
			italic: (os2.readUInt16BE(62) & 0x201) !== 0,
			normalWidth: os2.readUInt16BE(6) === 5,
			// post's isFixedPitch, or PANOSE's "monospaced" proportion.
			fixedPitch: (post !== undefined && post.length >= 16 && post.readUInt32BE(12) !== 0) || os2[35] === 9,
			// ulUnicodeRange1's Basic Latin.
			letters: (os2.readUInt32BE(42) & 1) !== 0,
		};
	} catch (error) {
		// Offsets past a table's end: the file isn't what it says.
		if (error instanceof RangeError) return undefined;
		throw error;
	} finally {
		await file.close();
	}
}

async function bytes(file: FileHandle, offset: number, length: number): Promise<Buffer | undefined> {
	if (length > TABLE_MAX) return undefined;
	const buffer = Buffer.alloc(length);
	const { bytesRead } = await file.read(buffer, 0, length, offset);
	return bytesRead === length ? buffer : undefined;
}

/** Name `id` of a `name` table: Windows' English one, else any of Windows' or Unicode's, else the Mac's. */
function nameOf(table: Buffer, id: number): string | undefined {
	const count = table.readUInt16BE(2);
	const strings = table.readUInt16BE(4);
	let best: { readonly rank: number; readonly text: string } | undefined;
	for (let at = 6; at < 6 + count * 12; at += 12) {
		if (table.readUInt16BE(at + 6) !== id) continue;
		const platform = table.readUInt16BE(at);
		const start = strings + table.readUInt16BE(at + 10);
		const raw = table.subarray(start, start + table.readUInt16BE(at + 8));
		const rank = platform === 3 ? (table.readUInt16BE(at + 4) === 0x409 ? 3 : 2) : platform === 0 ? 2 : 1;
		if (best !== undefined && best.rank >= rank) continue;
		const text = platform === 1 ? raw.toString("latin1") : Buffer.from(raw).swap16().toString("utf16le");
		if (text.trim() !== "") best = { rank, text: text.trim() };
	}
	return best?.text;
}

/** The range of a variable font's weight axis. */
function weightAxis(table: Buffer | undefined): readonly [number, number] | undefined {
	if (table === undefined) return undefined;
	const first = table.readUInt16BE(4);
	const size = table.readUInt16BE(10);
	for (let axis = 0; axis < table.readUInt16BE(8); axis += 1) {
		const at = first + axis * size;
		if (table.toString("latin1", at, at + 4) === "wght")
			return [table.readInt32BE(at + 4) / 65536, table.readInt32BE(at + 12) / 65536];
	}
	return undefined;
}
