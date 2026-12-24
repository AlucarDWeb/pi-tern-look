// The blurred desktop for the page: an object for the owner alone (it is their Mac's desktop), its picture as an
// address that holds it whole.

import { method, obj, Server, str } from "@earendil-works/pi-roam/v1";
import { ternLookPlugin } from "./plugin.ts";

export const Desk = ternLookPlugin.remote("desk", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	/** The picture's `data:` address; empty where there is none. */
	state: { picture: str() },
	/** Looks at the desktop again: nothing says when it changed. */
	methods: { look: method(obj({})) },
});
