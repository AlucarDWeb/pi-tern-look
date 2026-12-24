// What the page's moves share (rail-glide.ts, main-glide.ts): one duration and easing, whether the person takes motion at
// all, and where a move has got to. A move is an animation over the layout already in place, never a style that stays:
// a transform or a filter left on the rail would take the compact rail's names out of place (rail-compact.css).

/** `--tern-out`, which a script's animation can't read from the page. */
const OUT = "cubic-bezier(0.16, 1, 0.3, 1)";

export const GLIDE = { duration: 240, easing: OUT } as const satisfies KeyframeAnimationOptions;

/** The animation motion.css runs, drawing nothing, on each part that moves as it comes into the page. */
export const CAME = "tern-came";

/** Asked at each move: Reduce Motion may change, and Tern motion's Always answers for it (motion.ts). */
export function mayMove(): boolean {
	return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** How far down a computed `translate` moves ("none", "4px", "4px -8px"), in pixels. */
export function downOf(translate: string): number {
	return Number.parseFloat(translate.split(" ")[1] ?? "") || 0;
}

export type Box = { readonly left: number; readonly top: number; readonly width: number; readonly height: number };

/** Whether any of the box shows between `top` and `bottom`. */
export function shows(box: Box, top: number, bottom: number): boolean {
	return box.top + box.height > top && box.top < bottom;
}

/**
 * How far below its new place a part starts so that it seems to leave its old one, middle to middle. Nothing for a part
 * out of sight before and after, and never further than the view is tall, or the rows below a long fold would streak by.
 */
export function startOf(from: Box, to: Box, view: { readonly top: number; readonly bottom: number }): number {
	if (!shows(from, view.top, view.bottom) && !shows(to, view.top, view.bottom)) return 0;
	const tall = view.bottom - view.top;
	return Math.max(-tall, Math.min(tall, from.top + from.height / 2 - (to.top + to.height / 2)));
}

/** Where a part was last seen, read when its list was scrolled to `read` and seen at `scrolled`; what is not in the list stays. */
export function seenTop(part: Box & { readonly scrolls: boolean }, read: number, scrolled: number): number {
	return part.scrolls ? part.top - (scrolled - read) : part.top;
}

/** What is left of a move: 1 at its start, 0 once it is over, or where there is none. */
export function leftOf(move: Animation | undefined): number {
	return 1 - (move?.effect?.getComputedTiming().progress ?? 1);
}

/** The way from `from` to `to` with this much of it `left`. */
export function between(from: number, to: number, left: number): number {
	return to + (from - to) * left;
}

/**
 * How far right of its place in a main area `room` wide the point `fromEnd` pixels from its end lies once the rail takes
 * `taken` of that room: all of it at the start, none at the end, in between its share, as split panes share it.
 */
export function pushed(fromEnd: number, room: number, taken: number): number {
	return room <= 0 ? 0 : (taken * fromEnd) / room;
}

/** The moves under way, so that all can be ended at once. */
export class Moves {
	readonly #running = new Set<Animation>();
	readonly #waiting = new Set<Animation>();

	play(element: Element, frames: Keyframe[], options: KeyframeAnimationOptions = GLIDE): Animation {
		// Held at its end until it is let go of in the same frame, below: without, WebKit may draw its start once more there.
		const move = element.animate(frames, { ...options, fill: "both" });
		this.#running.add(move);
		move.addEventListener("finish", () => move.cancel());
		move.addEventListener("cancel", () => this.#running.delete(move));
		// The frame that draws a change is a long one, and WebKit's clock runs meanwhile: a move would be half over when it is
		// first seen. So that frame shows its start, and it goes on from the next.
		move.pause();
		if (this.#waiting.size === 0) requestAnimationFrame(() => requestAnimationFrame(() => this.#start()));
		this.#waiting.add(move);
		return move;
	}

	/** Everything at its place, now. */
	end(): void {
		this.#waiting.clear();
		for (const move of [...this.#running]) move.cancel();
		this.#running.clear();
	}

	#start(): void {
		// Not one cancelled meanwhile, which would start again.
		for (const move of this.#waiting) if (move.playState === "paused") move.play();
		this.#waiting.clear();
	}
}
