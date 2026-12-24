// The blurred desktop behind the page: which picture, and where the window lies over it, so what shows through is what
// is behind the window. The page's own window is opaque in every host, so glass.css draws the desktop in the page.

import { useAction, useHeld } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useLayoutEffect } from "react";
import { Desk } from "./desk.ts";

const PLACE = ["--tern-desk-x", "--tern-desk-y", "--tern-desk-w", "--tern-desk-h"] as const;

const PICTURE = ["picture"] as const;

/** The desktop's picture as a CSS value while `on`: `undefined` until it is known, `null` where there is none. */
export function useBackdrop(on: boolean): string | null | undefined {
	const hold = useHeld(Desk, on ? {} : undefined, PICTURE);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const { overlap } = useAction(held);
	// Changing the desktop happens in another app: a window that comes back looks again.
	useEffect(() => {
		if (held === undefined) return;
		const look = () => void overlap((ctx) => held.plain.look({}, ctx));
		window.addEventListener("focus", look);
		return () => window.removeEventListener("focus", look);
	}, [held, overlap]);
	if (!on || hold.kind === "unavailable") return null;
	const picture = held?.data.picture;
	return picture === undefined ? undefined : picture === "" ? null : `url("${picture}")`;
}

const MISSING = ["picture", "mac"] as const;

/**
 * Why no desktop shows while `on`, as the message that says it; `undefined` while one does, until it is known, and for
 * anyone but the owner, who is not told of the owner's desktop.
 */
export function useNoDesktop(on: boolean): "noDesktop" | "noMac" | undefined {
	const hold = useHeld(Desk, on ? {} : undefined, MISSING);
	if (hold.kind !== "ready" || hold.held.data.picture !== "") return undefined;
	return hold.held.data.mac ? "noDesktop" : "noMac";
}

/** What tells where the window is. */
const POINTED = ["pointermove", "pointerdown"] as const;

/** What comes before a pointer event that may find the window elsewhere: it came back, or a press may have dragged it. */
const MAYBE_MOVED = ["focus", "resize", "pointerdown", "pointerup"] as const;

/**
 * Keeps the picture under the window as it moves over the screen. No event says it did, and in the desktop app the
 * window's own numbers are blank (`screenX`, `outerHeight` 0): a pointer's place on the screen and in the page tells.
 * Until one moves, the picture fills the window (glass.css).
 */
export function useDeskPlace(on: boolean): void {
	useLayoutEffect(() => {
		if (!on) return;
		let looking = true;
		const look = () => {
			looking = true;
		};
		const place = (event: PointerEvent) => {
			if (!looking || event.pointerType !== "mouse") return;
			looking = false;
			// A second display starts at its own corner (`availLeft`: no standard has it).
			const { width, height, availLeft = 0 } = screen as Screen & { availLeft?: number };
			const left = availLeft >= width || availLeft < 0 ? availLeft : 0;
			const values = [left - (event.screenX - event.clientX), event.clientY - event.screenY, width, height];
			PLACE.forEach((name, at) => {
				document.body.style.setProperty(name, `${values[at]}px`);
			});
		};
		for (const event of POINTED) window.addEventListener(event, place, { passive: true });
		document.documentElement.addEventListener("pointerenter", look);
		for (const event of MAYBE_MOVED) window.addEventListener(event, look, { passive: true });
		return () => {
			for (const event of POINTED) window.removeEventListener(event, place);
			document.documentElement.removeEventListener("pointerenter", look);
			for (const event of MAYBE_MOVED) window.removeEventListener(event, look);
			for (const name of PLACE) document.body.style.removeProperty(name);
		};
	}, [on]);
}
