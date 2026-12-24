// The main area's moves. A session's screen is taken out and the next one put in its place in one frame: here what comes
// in is marked as coming (motion.css fades it in; its pane stays where it was), and the shown tab's pill (tern.css) glides
// from where the last one was. Nothing here watches a conversation, only what the main area itself holds and its tabs.

import { between, CAME, GLIDE, leftOf, Moves, mayMove } from "./glide.ts";

/** On a screen that took another's place, for motion.css: "loaded" had its conversation at once, "loading" waits for it. */
const COMES = "data-tern-comes";
/** What motion.css then runs. */
const COMING = ["tern-come", "tern-wait"];

type Pill = { readonly left: number; readonly width: number };

/** Moves what `main` shows until the returned function is called. */
export function glideMain(main: HTMLElement): () => void {
	const moves = new Moves();
	/** Each group's pill, by the group's name (every session starts with the same one), and the way it came. */
	const pills = new Map<
		string,
		{ readonly tab: Element; readonly from: Pill; readonly to: Pill; readonly move?: Animation }
	>();
	const watched = new WeakSet<Element>();
	const landed = location.pathname;
	let left = false;

	const pill = (band: Element) => {
		const tab = band.querySelector<HTMLElement>("[data-pane-tab][data-active]");
		const group = band.closest<HTMLElement>("[data-pane-group]")?.dataset.paneGroup;
		if (tab === null || group === undefined) return;
		const last = pills.get(group);
		if (last?.tab === tab) return;
		// From where it is seen, perhaps still on its way to the tab before, whose move ends before the tabs are read: see
		// rail-glide.ts on the row a mark leaves.
		const left = leftOf(last?.move);
		last?.move?.cancel();
		// By the layout, which no move of the band changes.
		const to = { left: tab.offsetLeft, width: tab.offsetWidth };
		const from = last && {
			left: between(last.from.left, last.to.left, left),
			width: between(last.from.width, last.to.width, left),
		};
		pills.set(group, { tab, from: to, to });
		if (from === undefined || !mayMove() || (from.left === to.left && from.width === to.width)) return;
		const start = from.left - to.left;
		const frames = [
			{ left: `${start}px`, right: `${to.width - from.width - start}px` },
			{ left: "0px", right: "0px" },
		];
		pills.set(group, { tab, from, to, move: moves.play(tab, frames, { ...GLIDE, pseudoElement: "::before" }) });
	};
	const tabs = new MutationObserver((records) => {
		for (const band of new Set(records.map(({ target }) => (target as Element).closest("[data-pane-tabs]"))))
			if (band) pill(band);
	});
	const watchTabs = () => {
		for (const band of main.querySelectorAll("[data-pane-tabs]")) {
			if (watched.has(band)) continue;
			watched.add(band);
			tabs.observe(band, { subtree: true, attributeFilter: ["data-active"] });
			pill(band);
		}
	};

	// What the main area holds, and what that holds: a session's screen is new for each, another kind's only inside.
	const screens = new MutationObserver((records) => {
		watchScreens();
		// The first screen of a page is there, it doesn't come.
		left ||= location.pathname !== landed;
		if (left)
			for (const { addedNodes } of records)
				for (const node of addedNodes)
					if (node instanceof HTMLElement && node.isConnected)
						node.setAttribute(COMES, node.querySelector("[data-transcript-loading]") ? "loading" : "loaded");
		watchTabs();
	});
	const watchScreens = () => {
		screens.observe(main, { childList: true });
		for (const screen of main.children) screens.observe(screen, { childList: true });
	};
	watchScreens();
	watchTabs();
	const came = (event: AnimationEvent) => {
		// A pane split off in the session on screen brings tabs of its own.
		if (event.animationName === CAME) watchTabs();
		// It was drawn once: see `Moves` on why it waits for that, and on why it ends so.
		if (COMING.includes(event.animationName) && event.target instanceof Element)
			for (const move of event.target.getAnimations())
				if (move instanceof CSSAnimation && move.animationName === event.animationName) {
					move.addEventListener("finish", () => move.cancel());
					move.play();
				}
	};
	main.addEventListener("animationstart", came);
	return () => {
		main.removeEventListener("animationstart", came);
		screens.disconnect();
		tabs.disconnect();
		moves.end();
		for (const screen of main.querySelectorAll(`[${COMES}]`)) screen.removeAttribute(COMES);
	};
}
