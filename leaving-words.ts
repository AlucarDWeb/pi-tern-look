// What rows that went leave behind for a moment: their words, fading out where they stood. A copy of a row would have to
// be styled anew, and anything put in the page or taken out has its rules asked again (`:has`), which costs a frame in the
// middle of a move: so words alone, in one box that stays in the page, empty, its content in a shadow tree of its own.

import { type Box, Moves } from "./glide.ts";

/**
 * What a part of the rail says at its start and its end (a session's name and time), and how far from its corner; a name
 * keeps to the room it had.
 */
type Words = { readonly text: string; readonly x: number; readonly y: number; readonly room: string };

/** A part of the rail that went, where it was. */
export type Left = Box & { readonly words: readonly Words[] };

/** What `part`, whose corner is seen at `left` and `top`, says first and last. */
export function wordsOf(part: HTMLElement, left: number, top: number): Words[] {
	const texts = document.createTreeWalker(part, NodeFilter.SHOW_TEXT);
	const first = texts.nextNode();
	let last = first;
	for (let next = first; next !== null; next = texts.nextNode()) last = next;
	return (first === last ? [first] : [first, last]).flatMap((node) => {
		const box = node?.parentElement?.getBoundingClientRect();
		// Words for a screen reader alone are a pixel wide.
		if (!node || !box || box.width < 2) return [];
		return {
			text: node.textContent ?? "",
			x: box.left - left,
			y: box.top - top,
			room: node === first ? `${Math.ceil(box.width)}px` : "none",
		};
	});
}

const LOOK = "position: absolute; overflow: hidden; text-overflow: ellipsis; white-space: nowrap";

export class LeavingWords {
	readonly #box = document.createElement("div");
	readonly #words = document.createElement("div");
	readonly #moves = new Moves();

	constructor() {
		this.#box.dataset.ternLeaving = "";
		this.#box.ariaHidden = "true";
		this.#box.attachShadow({ mode: "open" }).append(this.#words);
		document.body.append(this.#box);
	}

	/**
	 * The words of `gone`, as far as they were in `view`. They are cut off where the rail's edge comes over them (`edge`,
	 * by how wide they are), or else the rows below, which take their room.
	 */
	show(gone: readonly Left[], view: Box, edge: ((width: number) => Keyframe[]) | undefined): void {
		if (gone.length === 0) return;
		this.clear();
		const top = Math.max(view.top, Math.min(...gone.map((part) => part.top)));
		const right = Math.max(...gone.map((part) => part.left + part.width));
		const bottom = Math.min(view.top + view.height, Math.max(...gone.map((part) => part.top + part.height)));
		const width = right - view.left;
		this.#box.style.cssText = `left: ${view.left}px; top: ${top}px; width: ${width}px; height: ${bottom - top}px`;
		for (const part of gone)
			for (const { text, x, y, room } of part.words) {
				const copy = document.createElement("span");
				copy.textContent = text;
				copy.style.cssText = `${LOOK}; left: ${part.left + x - view.left}px; top: ${part.top + y - top}px; max-width: ${room}`;
				this.#words.append(copy);
			}
		this.#moves
			.play(this.#box, [{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: "ease-out" })
			.addEventListener("finish", () => this.clear());
		this.#moves.play(
			this.#box,
			edge?.(width) ?? [{ clipPath: "inset(0px)" }, { clipPath: "inset(0px 0px 100% 0px)" }],
		);
	}

	clear(): void {
		this.#words.replaceChildren();
		this.#moves.end();
	}

	/** Out of the page. */
	end(): void {
		this.clear();
		this.#box.remove();
	}
}
