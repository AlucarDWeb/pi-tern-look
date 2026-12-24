// Serves the blurred desktop (`Desk`), read as the object goes live and at each `look`.

import { join } from "node:path";
import type { FacetHost, PiRoamPrincipal } from "@earendil-works/pi-roam/v1";
import { admitOwner, ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { Desk } from "./desk.ts";
import { reach } from "./pixels.ts";
import { ternLookPlugin } from "./plugin.ts";
import { Wallpaper } from "./wallpaper.ts";

/** Where there is no picture. */
const NONE = { picture: "", light: "", dark: "" };

/** What the page draws `image` from; a picture that can't be read, a damaged one kept from before, is none. */
export function drawnFrom(image: Uint8Array | undefined): typeof NONE {
	if (image === undefined) return NONE;
	try {
		return { picture: `data:image/png;base64,${Buffer.from(image).toString("base64")}`, ...reach(image) };
	} catch {
		return NONE;
	}
}

export function serveDesk(host: FacetHost<PiRoamPrincipal>): void {
	let wallpaper: Wallpaper | undefined;
	host.serve(
		Desk,
		(_params, _principal, _admitted, self) => {
			// Pi's cache folder: its user's alone, and in no backup. Emptied, it only loses a wallpaper whose file is gone.
			const { cacheDir } = self.registry(ServerRuntime).value;
			wallpaper ??= new Wallpaper(join(cacheDir, `${ternLookPlugin.id("desktop")}.json`));
			const desktop = wallpaper;
			const drawn = self.writable(NONE);
			const mac = self.writable(process.platform === "darwin");
			const read = async () => {
				drawn.set(drawnFrom(await desktop.current()));
			};
			self.open(read, () => {});
			return {
				picture: self.derive([drawn], ([{ picture }]) => picture),
				light: self.derive([drawn], ([{ light }]) => light),
				dark: self.derive([drawn], ([{ dark }]) => dark),
				mac: self.derive([mac], ([is]) => is),
				look: async () => {
					await read();
					return null;
				},
			};
		},
		{ admit: admitOwner },
	);
}
