// The edge between the rail and the main area, as the rail is made compact and full again. The page is laid out once, as
// Pi Roam does, and stands from then on: what moves is painted alone. The main area's panes start as wide as they were
// (cut off at the rail's side, or drawn on over it by a shadow of themselves), with their tabs and conversations where
// they were, and the edge glides to its place.

import { Moves, pushed } from "./glide.ts";

/** A column that starts this near its pane's side (px) fills it. */
const FILLED = 80;

type Run = { readonly move: Animation; readonly from: number; readonly to: number };
type Hold = { readonly style: CSSStyleDeclaration; readonly name: string };

export class RailEdge {
	readonly #rail: HTMLElement;
	readonly #moves = new Moves();
	/** The rail's width in each form, as last seen. */
	#full = 0;
	#slim = 0;
	/** The move under way, between two widths of the rail. */
	#run: Run | undefined;
	/** The styles set for the move alone. */
	readonly #held: Hold[] = [];

	constructor(rail: HTMLElement) {
		this.#rail = rail;
	}

	/** The rail has a new size, by a drag, the window or its own form. */
	measured(compact: boolean): void {
		const { width } = this.#rail.getBoundingClientRect();
		if (width !== (compact ? this.#slim : this.#full)) this.end();
		if (compact) this.#slim = width;
		else this.#full = width;
	}

	/** The rail was made `compact`, or full: its edge goes there, from where it is. */
	turn(compact: boolean): void {
		const rail = this.#rail;
		const from = this.#now() ?? (compact ? this.#full : this.#slim);
		this.end();
		const { width: to } = rail.getBoundingClientRect();
		if (compact) this.#slim = to;
		else this.#full = to;
		const main = rail.parentElement?.querySelector<HTMLElement>(":scope > main");
		if (from === 0 || !main || getComputedStyle(rail).direction === "rtl") return;
		/** How far right of its place the edge starts; a rail made full starts left of it. */
		const off = from - to;
		// The rail lies over the panes as they are drawn on over it, up to its edge.
		this.#hold(rail, "z-index", "1");
		const move = this.#moves.play(rail, [
			{ clipPath: `inset(0px ${Math.max(0, -off)}px 0px 0px)` },
			{ clipPath: "inset(0px)" },
		]);
		this.#run = { move, from, to };
		move.addEventListener("cancel", () => this.#run?.move === move && this.end());
		for (const { group, body, tabs, held, room, start, end } of panesOf(main)) {
			const slide = pushed(end, room, off);
			const cut = pushed(start, room, off) - slide;
			if (Math.abs(slide) >= 1) this.#slide(group, slide);
			for (const tab of tabs) {
				if (cut < 0) this.#open(tab.parentElement);
				this.#slide(tab, cut);
			}
			const look = getComputedStyle(body);
			const round = look.borderTopLeftRadius;
			if (cut > 0)
				this.#moves.play(body, [
					{ clipPath: `inset(0px 0px 0px ${cut}px round ${round})` },
					{ clipPath: `inset(0px 0px 0px 0px round ${round})` },
				]);
			else {
				this.#hold(body, "border-left-color", "transparent");
				const shadow = (x: number) => ({ boxShadow: `${x}px 0px 0px 0px ${look.backgroundColor}` });
				this.#moves.play(body, [shadow(cut), shadow(0)]);
			}
			for (const each of held) {
				// A conversation stands in the middle of a pane wider than its column. One that fills its pane keeps its lines'
				// start in sight as the pane grows, and gives way at both sides as it narrows. Anything else stands at its
				// pane's start, where it is at once in one that narrows.
				const column = each.querySelector("[data-composer], [data-transcript] [data-selectable]");
				if (column === null && cut < 0) continue;
				const room = column && column.getBoundingClientRect().left - body.getBoundingClientRect().left;
				const middle = room !== null && (cut < 0 || room > FILLED);
				if (cut < 0) this.#open(body);
				else this.#hold(body, "overflow-x", "hidden");
				this.#slide(each, middle ? cut / 2 : cut);
			}
		}
	}

	/** How to cut something laid over the rail's start and `width` wide where the edge comes over it. */
	over(width: number): Keyframe[] {
		if (this.#run === undefined) return [];
		const cut = (edge: number) => ({ clipPath: `inset(0px ${Math.max(0, width - edge)}px 0px 0px)` });
		return [cut(this.#run.from), cut(this.#run.to)];
	}

	/** The edge at its place, now. */
	end(): void {
		this.#run = undefined;
		for (const { style, name } of this.#held.splice(0)) style.removeProperty(name);
		this.#moves.end();
	}

	#slide(element: Element, from: number): void {
		this.#moves.play(element, [{ translate: `${from}px` }, { translate: "0px" }]);
	}

	/** Lets what `scroller` holds be seen past its sides, unless it is scrolled: that would be lost. */
	#open(scroller: HTMLElement | null): void {
		if (scroller !== null && scroller.scrollTop === 0 && scroller.scrollLeft === 0)
			this.#hold(scroller, "overflow", "visible");
	}

	#hold(element: HTMLElement, name: string, value: string): void {
		element.style.setProperty(name, value);
		this.#held.push({ style: element.style, name });
	}

	#now(): number | undefined {
		if (this.#run === undefined) return undefined;
		const { move, from, to } = this.#run;
		return from + (to - from) * (move.effect?.getComputedTiming().progress ?? 1);
	}
}

type MainPane = {
	readonly group: HTMLElement;
	readonly body: HTMLElement;
	readonly tabs: readonly Element[];
	readonly held: readonly Element[];
	/** The main area's width, and how far the pane's two sides are from its end. */
	readonly room: number;
	readonly start: number;
	readonly end: number;
};

/** The main area's panes; a screen without any is one itself. */
function panesOf(main: HTMLElement): MainPane[] {
	const { right, width: room } = main.getBoundingClientRect();
	const groups = [...main.querySelectorAll<HTMLElement>("[data-pane-group]")];
	if (groups.length === 0) {
		const held = [...main.querySelectorAll(":scope > * > :not([data-coding-title-row])")];
		return [{ group: main, body: main, tabs: [], held, room, start: room, end: 0 }];
	}
	return groups.flatMap((group) => {
		const body = group.querySelector<HTMLElement>("[data-pane-body]");
		if (body === null) return [];
		const box = group.getBoundingClientRect();
		return {
			group,
			body,
			// The tabs and what adds one; the band's menu stays at its end.
			tabs: [...group.querySelectorAll("[data-pane-tabs] > :nth-child(-n + 2)")],
			held: [...body.querySelectorAll(":scope > [data-pane-element] > *")],
			room,
			start: right - box.left,
			end: Math.max(0, right - box.right),
		};
	});
}
