// The blurred desktop for the page: an object for the owner alone (it is their Mac's desktop), its picture as an
// address that holds it whole.

import { bool, method, num, obj, Server, str } from "@earendil-works/pi-roam/v1";
import { ternLookPlugin } from "./plugin.ts";

export const Desk = ternLookPlugin.remote("desk", {
	version: 2,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	/**
	 * The picture's `data:` address, empty where there is none; how light and how dark it goes (`Reach` in pixels.ts); and
	 * whether Pi runs on a Mac: elsewhere there never is a picture.
	 */
	state: { picture: str(), light: num(), dark: num(), mac: bool() },
	/** Looks at the desktop again: nothing says when it changed. */
	methods: { look: method(obj({})) },
});
