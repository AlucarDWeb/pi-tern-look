// Finds the page's rail and main area, whenever the coding app draws them, and moves what they hold (rail-glide.ts,
// main-glide.ts).

import { CAME } from "./glide.ts";
import { glideMain } from "./main-glide.ts";
import { glideRail } from "./rail-glide.ts";

const PARTS = "aside[data-coding-sidebar], [data-coding-drawer-kept], [data-coding-app] > main";

/** Keeps the page moving until the returned function is called. */
export function glides(): () => void {
	const moving = new Map<HTMLElement, () => void>();
	const start = (part: HTMLElement) => {
		for (const [old, stop] of moving)
			if (!old.isConnected) {
				stop();
				moving.delete(old);
			}
		if (!moving.has(part)) moving.set(part, part.localName === "main" ? glideMain(part) : glideRail(part));
	};
	const came = (event: AnimationEvent) => {
		const part = event.target;
		if (event.animationName === CAME && part instanceof HTMLElement && part.matches(PARTS)) start(part);
	};
	for (const part of document.querySelectorAll<HTMLElement>(PARTS)) start(part);
	document.addEventListener("animationstart", came);
	return () => {
		document.removeEventListener("animationstart", came);
		for (const stop of moving.values()) stop();
	};
}
