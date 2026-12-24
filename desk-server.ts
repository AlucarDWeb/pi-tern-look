// Serves the blurred desktop (`Desk`), read as the object goes live and at each `look`.

import { join } from "node:path";
import type { FacetHost, PiRoamPrincipal } from "@earendil-works/pi-roam/v1";
import { admitOwner, ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { Desk } from "./desk.ts";
import { ternLookPlugin } from "./plugin.ts";
import { Wallpaper } from "./wallpaper.ts";

export function serveDesk(host: FacetHost<PiRoamPrincipal>): void {
	let wallpaper: Wallpaper | undefined;
	host.serve(
		Desk,
		(_params, _principal, _admitted, self) => {
			// Pi's cache folder: its user's alone, and in no backup. Emptied, it only loses a wallpaper whose file is gone.
			const { cacheDir } = self.registry(ServerRuntime).value;
			wallpaper ??= new Wallpaper(join(cacheDir, `${ternLookPlugin.id("desktop")}.json`));
			const desktop = wallpaper;
			const picture = self.writable("");
			const mac = self.writable(process.platform === "darwin");
			const read = async () => {
				const image = await desktop.current();
				picture.set(image === undefined ? "" : `data:image/png;base64,${Buffer.from(image).toString("base64")}`);
			};
			self.open(read, () => {});
			return {
				picture: self.derive([picture], ([shown]) => shown),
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
