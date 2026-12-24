// The desktop picture of the Mac this Pi runs on, as Tern's window blurs what is behind it: cut to the screen, small,
// blurred here once, so the page draws a plain picture. macOS tells which picture, `sips` reads its format.

import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { type Pixels, png, readBmp, soften } from "./pixels.ts";

const run = promisify(execFile);

/** The blur behind Tern's window, in the screen's points: its default. */
const BLUR = 56;

/** How wide the blurred picture is, in pixels: enough for a blur this wide to scale up smoothly. */
const WIDTH = 480;

/** How long the picture on the desktop is taken to be the one last asked for. */
const FRESH_MS = 20_000;

const LIMITS = { timeout: 15_000, maxBuffer: 1 << 20 };

const ASK = `ObjC.import("AppKit");
const screen = $.NSScreen.screens.objectAtIndex(0);
const url = $.NSWorkspace.sharedWorkspace.desktopImageURLForScreen(screen);
JSON.stringify({ path: url.isNil() ? "" : url.path.js, width: screen.frame.size.width, height: screen.frame.size.height });`;

type Desktop = { readonly path: string; readonly width: number; readonly height: number };

/** Keeps the last picture made; the desktop is asked again after `FRESH_MS`. */
export class Wallpaper {
	/** The last picture made, and what it was made from. */
	#kept: { readonly from: string; readonly image: Uint8Array } | undefined;
	#asked: { readonly at: number; readonly answer: Promise<Uint8Array | undefined> } | undefined;

	/** The desktop behind the windows; `undefined` where there is none to read (not a Mac, a video, a file gone). */
	current(): Promise<Uint8Array | undefined> {
		if (process.platform !== "darwin") return Promise.resolve(undefined);
		if (this.#asked === undefined || Date.now() - this.#asked.at > FRESH_MS)
			this.#asked = { at: Date.now(), answer: this.#read().catch(() => undefined) };
		return this.#asked.answer;
	}

	async #read(): Promise<Uint8Array | undefined> {
		const { stdout } = await run("/usr/bin/osascript", ["-l", "JavaScript", "-e", ASK], LIMITS);
		const desktop = JSON.parse(stdout) as Desktop;
		if (desktop.path === "" || !(desktop.width > 0 && desktop.height > 0)) return undefined;
		const { mtimeMs, size } = await stat(desktop.path);
		const from = JSON.stringify([desktop, mtimeMs, size]);
		if (this.#kept?.from !== from) this.#kept = { from, image: await blurred(desktop) };
		return this.#kept.image;
	}
}

async function blurred({ path, width, height }: Desktop): Promise<Uint8Array> {
	const to = { width: WIDTH, height: Math.max(1, Math.round((WIDTH * height) / width)) };
	const folder = await mkdtemp(join(tmpdir(), "tern-look-"));
	try {
		const small = join(folder, "small.bmp");
		await run("/usr/bin/sips", [...(await fill(path, to)), "-s", "format", "bmp", path, "--out", small], LIMITS);
		return png(soften(readBmp(await readFile(small), to), (BLUR * WIDTH) / width));
	} finally {
		await rm(folder, { recursive: true, force: true });
	}
}

/** The resize that covers `to`, as Fill Screen does; `readBmp` cuts what is over. */
async function fill(path: string, to: Omit<Pixels, "data">): Promise<string[]> {
	const { stdout } = await run("/usr/bin/sips", ["-g", "pixelWidth", "-g", "pixelHeight", path], LIMITS);
	const read = (name: string) => Number(new RegExp(`${name}: (\\d+)`).exec(stdout)?.[1]);
	const wide = read("pixelWidth") / read("pixelHeight") > to.width / to.height;
	return wide ? ["--resampleHeight", String(to.height)] : ["--resampleWidth", String(to.width)];
}
