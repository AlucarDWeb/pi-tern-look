// Serves the blurred desktop (`Desk`), read as the object goes live and at each `look`.

import type { FacetHost, PiRoamPrincipal } from "@earendil-works/pi-roam/v1";
import { admitOwner } from "@earendil-works/pi-roam/v1/server";
import { Desk } from "./desk.ts";
import { Wallpaper } from "./wallpaper.ts";

export function serveDesk(host: FacetHost<PiRoamPrincipal>): void {
	const wallpaper = new Wallpaper();
	host.serve(
		Desk,
		(_params, _principal, _admitted, self) => {
			const picture = self.writable("");
			const read = async () => {
				const image = await wallpaper.current();
				picture.set(image === undefined ? "" : `data:image/png;base64,${Buffer.from(image).toString("base64")}`);
			};
			self.open(read, () => {});
			return {
				picture: self.derive([picture], ([shown]) => shown),
				look: async () => {
					await read();
					return null;
				},
			};
		},
		{ admit: admitOwner },
	);
}
