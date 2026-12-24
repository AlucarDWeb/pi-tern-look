// The fonts installed on the Pi's machine: their list, and a file of one for a device that doesn't have it. Only files
// found in the font folders are served, by an id of the list, never by a path a request names.

import { createHash } from "node:crypto";
import { open, readdir, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { extname, join } from "node:path";
import { contribute, type FacetHost, type PiRoamPrincipal } from "@earendil-works/pi-roam/v1";
import { Http, type HttpResponse } from "@earendil-works/pi-roam/v1/server";
import { type FontFacts, readFontFacts } from "./font-file.ts";
import { FONT_FILE_ROUTE, FONTS_ROUTE, type InstalledFont } from "./fonts.ts";
import { ternLookPlugin } from "./plugin.ts";

type Found = { readonly id: string; readonly path: string; readonly size: number; readonly facts: FontFacts };

/** Where people's fonts are installed. The system's own are left out: the page falls back to them already. */
export function fontFolders(platform: NodeJS.Platform = process.platform, home: string = homedir()): string[] {
	if (platform === "darwin") return [join(home, "Library/Fonts"), "/Library/Fonts"];
	if (platform === "win32") return [join(home, "AppData/Local/Microsoft/Windows/Fonts")];
	return [join(home, ".local/share/fonts"), join(home, ".fonts"), "/usr/local/share/fonts", "/usr/share/fonts"];
}

/** The fonts of `folders`, read again at each ask; a file unchanged since is not opened again. */
export class FontShelf {
	readonly #folders: readonly string[];
	readonly #read = new Map<string, { readonly stamp: string; readonly facts: FontFacts | undefined }>();
	#files: ReadonlyMap<string, Found> = new Map();

	constructor(folders: readonly string[]) {
		this.#folders = folders;
	}

	async families(): Promise<InstalledFont[]> {
		await this.#look();
		const families = new Map<string, Found[]>();
		for (const found of this.#files.values()) {
			const { family } = found.facts;
			families.set(family, [...(families.get(family) ?? []), found]);
		}
		return [...families]
			.map(([family, found]) => familyOf(family, found))
			.sort((a, b) => a.family.localeCompare(b.family, "en", { numeric: true }));
	}

	/** The file of id `id`, of the last look or of a new one (a page open since before the server started). */
	async file(id: string): Promise<Found | undefined> {
		if (!this.#files.has(id)) await this.#look();
		return this.#files.get(id);
	}

	async #look(): Promise<void> {
		const files = new Map<string, Found>();
		for (const folder of this.#folders)
			for (const path of await fontPaths(folder)) {
				const info = await stat(path).catch(() => undefined);
				if (info === undefined) continue;
				const stamp = `${info.size} ${info.mtimeMs}`;
				let read = this.#read.get(path);
				if (read?.stamp !== stamp) {
					read = { stamp, facts: await readFontFacts(path).catch(() => undefined) };
					this.#read.set(path, read);
				}
				if (read.facts === undefined || !read.facts.letters) continue;
				// The stamp too, so a browser that kept a file asks again for one replaced.
				const id = createHash("sha256").update(`${path} ${stamp}`).digest("hex").slice(0, 24);
				files.set(id, { id, path, size: info.size, facts: read.facts });
			}
		this.#files = files;
	}
}

function familyOf(family: string, found: readonly Found[]): InstalledFont {
	const normal = found.filter((each) => each.facts.normalWidth);
	const nerd = /\bNerd Font\b/.test(family);
	return {
		family,
		// A Nerd Font's icons are two cells wide, so it may not call itself monospaced; only its Propo's are of any width.
		mono: nerd ? !family.endsWith("Propo") : found.some((each) => each.facts.fixedPitch),
		nerd,
		faces: (normal.length > 0 ? normal : found).map(({ id, facts }) => ({
			id,
			weight: [...facts.weight],
			italic: facts.italic,
		})),
	};
}

/** The font files under `folder`; none where it can't be read. */
async function fontPaths(folder: string): Promise<string[]> {
	const entries = await readdir(folder, { recursive: true, withFileTypes: true }).catch(() => []);
	return entries
		.filter((entry) => !entry.isDirectory() && /^\.(ttf|otf)$/i.test(extname(entry.name)))
		.map((entry) => join(entry.parentPath, entry.name));
}

/** Serves the list and the files, to people signed in (a route's default). */
export function serveFonts(host: FacetHost<PiRoamPrincipal>): void {
	const shelf = new FontShelf(fontFolders());
	contribute(host, ternLookPlugin.id("font-routes"), (routes) => {
		routes.contribute(Http, {
			routes: {
				[`GET ${FONTS_ROUTE}`]: async () => ({ kind: "json", value: await shelf.families() }),
				[`GET ${FONT_FILE_ROUTE}/:id`]: async (request) =>
					await fileAnswer(await shelf.file(request.params.id ?? "")),
			},
		});
	});
}

async function fileAnswer(found: Found | undefined): Promise<HttpResponse> {
	if (found === undefined) return { kind: "error", status: 404 };
	return {
		kind: "bytes",
		mime: extname(found.path).toLowerCase() === ".otf" ? "font/otf" : "font/ttf",
		size: found.size,
		headers: { "Cache-Control": "private, max-age=31536000, immutable" },
		read: async (offset, length) => {
			const file = await open(found.path, "r");
			try {
				const buffer = Buffer.alloc(length);
				const { bytesRead } = await file.read(buffer, 0, length, offset);
				return buffer.subarray(0, bytesRead);
			} finally {
				await file.close();
			}
		},
	};
}
