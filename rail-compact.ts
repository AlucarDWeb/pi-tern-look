// How far the compact rail's list is scrolled, for rail-compact.css: a place's name is a fixed box, or the list would cut
// it, and a fixed box is laid out as if nothing were scrolled.

const SCROLLED = "--tern-rail-scrolled";

/** Keeps `SCROLLED` on the rail until the returned function is called. */
export function followRail(): () => void {
	const follow = (event: Event) => {
		if (!(event.target instanceof HTMLElement)) return;
		const list = event.target.closest<HTMLElement>("[data-coding-sidebar] [data-coding-rail-scroll]");
		list?.style.setProperty(SCROLLED, `${list.scrollTop}px`);
	};
	// A scroll doesn't bubble: heard on its way down. The others come before a name shows, for a list that was made
	// compact already scrolled.
	const events = ["scroll", "pointerover", "focusin"] as const;
	for (const name of events) document.addEventListener(name, follow, { capture: true, passive: true });
	return () => {
		for (const name of events) document.removeEventListener(name, follow, { capture: true });
		for (const list of document.querySelectorAll<HTMLElement>("[data-coding-rail-scroll]"))
			list.style.removeProperty(SCROLLED);
	};
}
