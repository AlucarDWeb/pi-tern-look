// How well a colour reads on another, for the tests.

function channels(color: string): number[] {
	return [1, 3, 5].map((at) => Number.parseInt(color.slice(at, at + 2), 16));
}

/** `share` of `color` over `under`, in sRGB. */
export function mixed(color: string, under: string, share: number): string {
	const below = channels(under);
	const mix = channels(color).map((value, at) => Math.round(value * share + (below[at] ?? 0) * (1 - share)));
	return `#${mix.map((value) => value.toString(16).padStart(2, "0")).join("")}`;
}

/** The WCAG contrast of two colours. */
export function contrast(a: string, b: string): number {
	const luminance = (color: string) => {
		const [red = 0, green = 0, blue = 0] = channels(color).map((value) =>
			value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4,
		);
		return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
	};
	const [high = 0, low = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (high + 0.05) / (low + 0.05);
}
