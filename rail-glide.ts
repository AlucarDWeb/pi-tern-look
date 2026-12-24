// The rail's moves. Pi Roam draws each change of it at once: a fold's rows, a session going up the list, the rail
// made compact. Here its rows and buttons start from where they were and glide to where they now are (their places
// are read after a change, before it is painted), rows that come fade in, those that go leave their words fading
// (leaving-words.ts), and the shown session's mark (tern.css) glides from the row it was on.

import { downOf, GLIDE, leftOf, Moves, mayMove, seenTop, shows, startOf } from "./glide.ts";
import { LeavingWords, type Left, wordsOf } from "./leaving-words.ts";
import { RailEdge } from "./rail-edge.ts";

/** The rows, and the buttons above and below them. */
const ROWS = "[data-coding-rail-scroll] li > :first-child, [data-coding-things-label]";
const BUTTONS = ":is([data-coding-rail-actions], [data-coding-compact-top], [data-coding-rail-foot]) > *";
/** What a fold holds: its depth is on it, for its rows. */
const NESTED = '[style*="--rail-depth"]';
/** The buttons the full and the compact rail each draw anew, by what names them in both. */
const NAMED = [
	"data-coding-new",
	"data-command-menu-button",
	"data-coding-pi-mark",
	"data-coding-inbox-entry",
	"data-coding-pi-settings",
];
/** A rail that just came is filled in over a few answers; it glides once it has been quiet this long (ms). */
const QUIET = 500;
const FADE = [{ opacity: 0 }, { opacity: 1 }];
const ENTER = { duration: 180, delay: 30, easing: "ease-out" } as const;

/**
 * Where a part stands, as laid out: a move it is in the middle of is told apart, as `ahead`. One in the list scrolls, the
 * foot's buttons don't.
 */
type Place = Left & { readonly element: HTMLElement; readonly ahead: number; readonly scrolls: boolean };
type Places = Map<Element | string, Place>;
/** The mark's way to its row: how far below it started, and the moves of its parts. */
type Marking = { readonly by: number; readonly moves: readonly Animation[] };

/** Moves `rail` (the desktop's sidebar, or a phone's drawer) until the returned function is called. */
export function glideRail(rail: HTMLElement): () => void {
	const moves = new Moves();
	const gliding = new WeakMap<Element, Animation>();
	const edge = new RailEdge(rail);
	const scroller = rail.querySelector<HTMLElement>("[data-coding-rail-scroll]");
	let places: Places = new Map();
	let marked: HTMLElement | undefined;
	let marking: Marking | undefined;
	/** The fades of the projects' lines, since the rail last turned. */
	const drawn: Animation[] = [];
	let compact = rail.hasAttribute("data-collapsed");
	let scrolled = scroller?.scrollTop ?? 0;
	let placedAt = scrolled;
	let room = window.innerWidth;
	let ready = false;
	let quiet: ReturnType<typeof setTimeout> | undefined;
	// Over a phone's drawer none are shown.
	const words = rail.localName === "aside" ? new LeavingWords() : undefined;

	const read = () => {
		places = new Map();
		for (const element of rail.querySelectorAll<HTMLElement>(`${ROWS}, ${BUTTONS}`)) {
			const { left, top, width, height } = element.getBoundingClientRect();
			if (height === 0) continue;
			const ahead = gliding.has(element) ? downOf(getComputedStyle(element).translate) : 0;
			// In the compact rail the only words are the names under the pointer.
			const words = compact ? [] : wordsOf(element, left, top);
			const scrolls = scroller?.contains(element) ?? false;
			places.set(nameOf(element), { element, ahead, scrolls, words, left, top: top - ahead, width, height });
		}
		// Asked, not the last scroll heard of: a list that got shorter may just have been scrolled up by it.
		scrolled = scroller?.scrollTop ?? 0;
		placedAt = scrolled;
		room = window.innerWidth;
		marked = markedRow(rail);
	};

	/** Brings a part to its place from `by` pixels below it, whatever move it was in. */
	const glide = ({ element }: Place, by: number) => {
		gliding.get(element)?.cancel();
		if (Math.abs(by) < 1) return;
		const move = moves.play(element, from(by));
		gliding.set(element, move);
		move.addEventListener("cancel", () => gliding.get(element) === move && gliding.delete(element));
	};

	const change = () => {
		const turned = compact !== rail.hasAttribute("data-collapsed");
		compact = rail.hasAttribute("data-collapsed");
		const may = ready && mayMove();
		if (!ready) {
			clearTimeout(quiet);
			quiet = setTimeout(() => {
				ready = true;
			}, QUIET);
		}
		const resized = room !== window.innerWidth;
		if (turned && may && !resized) edge.turn(compact);
		const before: Places = new Map();
		for (const [name, place] of places) before.set(name, { ...place, top: seenTop(place, placedAt, scrolled) });
		const markedBefore = marked;
		// The row the mark leaves has no `::before` any more, but while one moves WebKit goes on laying it out, as a line of
		// the row's grid: every row below would be read too low. So such moves end before the rows are read; where the mark
		// stays on its row, it goes on.
		const markAhead = marking ? marking.by * leftOf(marking.moves[0]) : 0;
		if (markedRow(rail) !== markedBefore) for (const move of marking?.moves ?? []) move.cancel();
		if (turned) for (const move of drawn.splice(0)) move.cancel();
		read();
		// Not with the window's size, nor a phone's drawer that was closed.
		if (!may || resized || before.size === 0) return;
		const view = rail.getBoundingClientRect();
		// Where the mark is seen now, its row and itself perhaps on their way.
		const row = markedBefore && before.get(markedBefore);
		const markFrom = row && row.top + (places.get(row.element)?.ahead ?? 0) + markAhead;
		const gone: Place[] = [];
		const come = new Set(places.keys());
		for (const [name, old] of before) {
			const now = places.get(name);
			// The foot's buttons stand in a row or in a column: across each other they would only be in the way.
			const stays = now !== undefined && !(turned && now.width === old.width && now.left !== old.left);
			if (stays) come.delete(name);
			// Made compact, a row that stays keeps its icon alone: its words fade with the rows that go.
			if ((!stays || (now && now.width < old.width - 1)) && shows(old, view.top, view.bottom)) gone.push(old);
			if (!now || !stays) continue;
			const by = startOf(old, now, view);
			if (by === 0 && !turned) continue;
			const ahead = by + (now.element === old.element ? now.ahead : 0);
			glide(now, ahead);
			places.set(name, { ...now, ahead });
			if (turned && !compact)
				for (const text of now.element.querySelectorAll("[data-coding-row-name], :scope > span:last-child"))
					moves.play(text, FADE, ENTER);
		}
		const lines = new Set<Element>();
		for (const name of come) {
			const place = places.get(name);
			if (!place || !shows(place, view.top, view.bottom)) continue;
			moves.play(place.element, FADE, ENTER);
			if (!turned || isRow(place.element)) glide(place, -6);
			const nested = place.element.closest(NESTED);
			if (nested) lines.add(nested);
		}
		// The line in a project's hue (tern.css), where all it holds came with it.
		for (const line of lines)
			if ([...line.querySelectorAll(ROWS)].every((row) => come.has(row)))
				drawn.push(moves.play(line, FADE, { ...ENTER, pseudoElement: "::before" }));
		const list = turned ? view : scroller?.getBoundingClientRect();
		if (list) words?.show(gone, list, turned ? (width) => edge.over(width) : undefined);
		const now = marked && places.get(marked);
		if (now !== undefined && marked !== markedBefore) {
			// It comes with a row that comes.
			const seen =
				!come.has(now.element) &&
				markFrom !== undefined &&
				markFrom + now.height > view.top &&
				markFrom < view.bottom;
			marking = moveMark(now.element, seen ? markFrom - now.top - now.ahead : undefined, moves);
		}
	};

	const watch = new MutationObserver(change);
	watch.observe(rail, {
		subtree: true,
		childList: true,
		attributes: true,
		attributeFilter: ["data-active", "data-collapsed"],
	});
	// What moves rows without a change of the list: a font that came, a rename's field.
	const sized = new ResizeObserver(() => {
		edge.measured(compact);
		read();
	});
	sized.observe(rail);
	if (scroller?.firstElementChild) sized.observe(scroller.firstElementChild);
	const scroll = () => {
		scrolled = scroller?.scrollTop ?? 0;
		words?.clear();
	};
	scroller?.addEventListener("scroll", scroll, { passive: true });
	change();
	return () => {
		clearTimeout(quiet);
		watch.disconnect();
		sized.disconnect();
		scroller?.removeEventListener("scroll", scroll);
		moves.end();
		edge.end();
		words?.end();
	};
}

function nameOf(element: HTMLElement): Element | string {
	if (isRow(element)) return element;
	return NAMED.find((name) => element.hasAttribute(name) || element.querySelector(`[${name}]`)) ?? element;
}

function isRow(element: HTMLElement): boolean {
	return element.parentElement?.localName === "li";
}

/** The row the shown session's mark is on: its own, or in the compact rail its place's. */
function markedRow(rail: HTMLElement): HTMLElement | undefined {
	let item = rail.querySelector("li [data-active]")?.closest("[data-coding-item]");
	while (item) {
		const row = item.firstElementChild;
		if (row instanceof HTMLElement && row.offsetHeight > 0) return row;
		item = item.parentElement?.closest("[data-coding-item]");
	}
	return undefined;
}

/** Something on its way from `by` pixels below its place. */
function from(by: number): Keyframe[] {
	return [{ translate: `0px ${by}px` }, { translate: "0px 0px" }];
}

/** The mark (the row's fill, and its stretch of the project's line) comes from `by` pixels below, or fades in. */
function moveMark(row: HTMLElement, by: number | undefined, moves: Moves): Marking {
	const [frames, how] = by === undefined ? [FADE, ENTER] : [from(by), GLIDE];
	const parts = [row, row.parentElement].filter((part) => part !== null);
	return { by: by ?? 0, moves: parts.map((part) => moves.play(part, frames, { ...how, pseudoElement: "::before" })) };
}
