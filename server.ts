// Keeps the person's choices, puts the head script on every page and serves the blurred desktop and the
// installed fonts.

import { defineFacet } from "@earendil-works/pi-roam/v1";
import { PageHeadScripts } from "@earendil-works/pi-roam/v1/server";
import { Preferences } from "@earendil-works/pi-roam/v1/server/preferences";
import { HEAD_SCRIPT } from "./apply.ts";
import { DarkTheme, Glass, LightTheme, Look, Motion } from "./contract.ts";
import { serveDesk } from "./desk-server.ts";
import { FONTS_HEAD_SCRIPT } from "./font-wear.ts";
import { CodeFont, UiFont } from "./fonts.ts";
import { serveFonts } from "./fonts-server.ts";

export default defineFacet((host, self) => {
	self.contribute(Preferences, [Look, Glass, Motion, DarkTheme, LightTheme, UiFont, CodeFont]);
	// One entry: a facet contributes a registry once.
	self.contribute(PageHeadScripts, { source: `${HEAD_SCRIPT}\n${FONTS_HEAD_SCRIPT}`, when: "always" });
	serveFonts(host);
	serveDesk(host);
});
