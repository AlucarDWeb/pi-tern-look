// How well a colour reads on another: what the see-through window (glass.ts) keeps for its text, and the tests check.

/** How far a picture goes each way: a grey as light as its lightest pixel, and one as dark as its darkest. */
export type Reach = { readonly light: string; readonly dark: string };

/** A colour's red, green and blue, as bytes. */
function channels(color: string): number[] {
	return [1, 3, 5].map((at) => Number.parseInt(color.slice(at, at + 2), 16));
}

function hex(bytes: readonly number[]): string {
	return `#${bytes.map((value) => value.toString(16).padStart(2, "0")).join("")}`;
}

/** `share` of `color` over `under`, in sRGB. */
export function mixed(color: string, under: string, share: number): string {
	const below = channels(under);
	return hex(channels(color).map((value, at) => Math.round(value * share + (below[at] ?? 0) * (1 - share))));
}

/** Each byte of a colour as light: sRGB undone. */
const LINEAR = Array.from({ length: 256 }, (_value, byte) =>
	byte / 255 <= 0.04045 ? byte / 255 / 12.92 : ((byte / 255 + 0.055) / 1.055) ** 2.4,
);

/** WCAG's relative luminance of a colour, its channels as bytes. */
export function luminance(red: number, green: number, blue: number): number {
	return 0.2126 * (LINEAR[red] ?? 0) + 0.7152 * (LINEAR[green] ?? 0) + 0.0722 * (LINEAR[blue] ?? 0);
}

/** The greys next to a luminance: the first at least as light, and the last at most as light. */
export function greysAt(light: number): { readonly over: string; readonly under: string } {
	const over = LINEAR.findIndex((value) => value >= light);
	const under = LINEAR.findLastIndex((value) => value <= light);
	const grey = (byte: number) => hex([byte, byte, byte]);
	return { over: grey(over < 0 ? 255 : over), under: grey(Math.max(0, under)) };
}

/** The WCAG contrast of two colours. */
export function contrast(a: string, b: string): number {
	const light = (color: string) => {
		const [red = 0, green = 0, blue = 0] = channels(color);
		return luminance(red, green, blue);
	};
	const [high = 0, low = 0] = [light(a), light(b)].sort((x, y) => y - x);
	return (high + 0.05) / (low + 0.05);
}
