// The desktop picture of the Mac this Pi runs on, as Tern's window blurs what is behind it: cut to the screen, small,
// blurred here once, so the page draws a plain picture. macOS tells which picture, `sips` reads its format.

import { execFile } from "node:child_process";
import { mkdtemp, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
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

export type Desktop = { readonly path: string; readonly width: number; readonly height: number };

/** What the Mac answers: a test has answers of its own. */
export type Mac = {
	/** The desktop's picture, by its file; `undefined` where none is named (not a Mac). */
	readonly desktop: () => Promise<Desktop | undefined>;
	readonly blurred: (desktop: Desktop) => Promise<Uint8Array>;
};

/** A blurred picture, the file it was made from, and that file's state then (`from`: empty for one read back). */
type Kept = { readonly path: string; readonly from: string; readonly image: Uint8Array };

/** Keeps the last picture made, in `file` too; the desktop is asked again after `FRESH_MS`. */
export class Wallpaper {
	readonly #file: string;
	readonly #mac: Mac;
	#kept: Kept | undefined;
	#asked: { readonly at: number; readonly answer: Promise<Uint8Array | undefined> } | undefined;

	constructor(file: string, mac: Mac = { desktop, blurred }) {
		this.#file = file;
		this.#mac = mac;
	}

	/** The desktop behind the windows; `undefined` where there is none to show (not a Mac, a video, a file never read). */
	async current(): Promise<Uint8Array | undefined> {
		if (this.#asked === undefined || Date.now() - this.#asked.at > FRESH_MS)
			this.#asked = { at: Date.now(), answer: this.#read().catch(() => undefined) };
		const asked = this.#asked;
		const image = await asked.answer;
		// None is no answer to hold on to: another picture may be chosen the moment the page says so.
		if (image === undefined && this.#asked === asked) this.#asked = undefined;
		return image;
	}

	async #read(): Promise<Uint8Array | undefined> {
		const now = await this.#mac.desktop();
		if (now === undefined) return undefined;
		try {
			const { mtimeMs, size } = await stat(now.path);
			const from = JSON.stringify([now, mtimeMs, size]);
			if (this.#kept?.from !== from) {
				this.#kept = { path: now.path, from, image: await this.#mac.blurred(now) };
				await writeKept(this.#file, this.#kept);
			}
		} catch {
			// Deleted, moved, its disk away or access refused. macOS still shows it, so the last one made from it stays.
			this.#kept ??= await readKept(this.#file);
		}
		return this.#kept?.path === now.path ? this.#kept.image : undefined;
	}
}

/** For a file lost while Pi was not running. Not written, it is only not there then. */
async function writeKept(file: string, { path, image }: Kept): Promise<void> {
	const whole = `${file}.new`;
	const text = JSON.stringify({ path, image: Buffer.from(image).toString("base64") });
	await writeFile(whole, text, { mode: 0o600 })
		.then(() => rename(whole, file))
		.catch(() => {});
}

/** The picture kept in `file`; `undefined` where it holds none. */
async function readKept(file: string): Promise<Kept | undefined> {
	try {
		const { path, image } = JSON.parse(await readFile(file, "utf8"));
		const bytes = Buffer.from(image, "base64");
		return bytes.toString("latin1", 1, 4) === "PNG" ? { path, from: "", image: bytes } : undefined;
	} catch {
		return undefined;
	}
}

async function desktop(): Promise<Desktop | undefined> {
	if (process.platform !== "darwin") return undefined;
	const { stdout } = await run("/usr/bin/osascript", ["-l", "JavaScript", "-e", ASK], LIMITS);
	const now = JSON.parse(stdout) as Desktop;
	return now.path !== "" && now.width > 0 && now.height > 0 ? now : undefined;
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
