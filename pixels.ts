// A picture's pixels, for the blurred desktop: read from an uncompressed BMP, blurred, written as a PNG; and how light
// and how dark that PNG goes.

import { crc32, deflateSync, inflateSync } from "node:zlib";

/** A picture: three bytes a pixel (red, green, blue), rows from the top, no padding. */
export type Pixels = { readonly width: number; readonly height: number; readonly data: Uint8Array };

/** The middle of an uncompressed 24 or 32 bit BMP, `width` by `height`; past its edges, its nearest pixel. */
export function readBmp(file: Buffer, { width, height }: Omit<Pixels, "data">): Pixels {
	const bytes = file.readUInt16LE(28) / 8;
	if (file.toString("latin1", 0, 2) !== "BM" || (bytes !== 3 && bytes !== 4)) throw new Error("not a plain BMP");
	const start = file.readUInt32LE(10);
	const across = file.readInt32LE(18);
	// A negative height says the rows start at the top.
	const signed = file.readInt32LE(22);
	const down = Math.abs(signed);
	const stride = Math.ceil((across * bytes) / 4) * 4;
	const left = Math.floor((across - width) / 2);
	const top = Math.floor((down - height) / 2);
	const data = new Uint8Array(width * height * 3);
	for (let y = 0; y < height; y++) {
		const row = clamp(y + top, down);
		const from = start + (signed < 0 ? row : down - 1 - row) * stride;
		for (let x = 0; x < width; x++) {
			const at = from + clamp(x + left, across) * bytes;
			const to = (y * width + x) * 3;
			data[to] = file[at + 2] ?? 0;
			data[to + 1] = file[at + 1] ?? 0;
			data[to + 2] = file[at] ?? 0;
		}
	}
	return { width, height, data };
}

/** The picture blurred by `sigma` pixels: three box blurs each way, close to a Gaussian. */
export function soften({ width, height, data }: Pixels, sigma: number): Pixels {
	const radius = Math.max(0, Math.round((Math.sqrt(4 * sigma * sigma + 1) - 1) / 2));
	const own = Float32Array.from(data);
	const across = new Float32Array(own.length);
	for (let pass = 0; pass < 3; pass++) {
		box(own, across, { lines: height, line: width * 3, length: width, step: 3 }, radius);
		box(across, own, { lines: width, line: 3, length: height, step: width * 3 }, radius);
	}
	return { width, height, data: Uint8Array.from(own, (value) => Math.min(255, Math.max(0, Math.round(value)))) };
}

/** How the lines of one direction lie in the array: how many, how far apart, their length, and from pixel to pixel. */
type Lines = { readonly lines: number; readonly line: number; readonly length: number; readonly step: number };

function box(from: Float32Array, to: Float32Array, { lines, line, length, step }: Lines, radius: number): void {
	const size = 2 * radius + 1;
	for (let at = 0; at < lines; at++) {
		for (let channel = 0; channel < 3; channel++) {
			const first = at * line + channel;
			const read = (index: number) => from[first + clamp(index, length) * step] ?? 0;
			let sum = 0;
			for (let index = -radius; index <= radius; index++) sum += read(index);
			for (let index = 0; index < length; index++) {
				to[first + index * step] = sum / size;
				sum += read(index + radius + 1) - read(index - radius);
			}
		}
	}
}

export function png({ width, height, data }: Pixels): Uint8Array {
	const head = Buffer.alloc(13);
	head.writeUInt32BE(width, 0);
	head.writeUInt32BE(height, 4);
	// Eight bits a channel, red green blue; the rest is the format's only choice.
	head.set([8, 2, 0, 0, 0], 8);
	const rows = Buffer.alloc(height * (width * 3 + 1));
	for (let y = 0; y < height; y++) {
		// Each row starts with its filter; 1 writes a pixel as its difference from the one before.
		const row = y * (width * 3 + 1);
		rows[row] = 1;
		for (let x = 0; x < width * 3; x++) {
			const at = y * width * 3 + x;
			rows[row + 1 + x] = (data[at] ?? 0) - (x < 3 ? 0 : (data[at - 3] ?? 0));
		}
	}
	const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
	return Buffer.concat([
		signature,
		chunk("IHDR", head),
		chunk("IDAT", deflateSync(rows)),
		chunk("IEND", Buffer.alloc(0)),
	]);
}

/**
 * How far a picture goes each way, from 0 to 1: the grey as light as its lightest pixel, and how far from white the grey
 * as dark as its darkest is. Never 0: glass.css divides by them.
 */
export type Reach = { readonly light: number; readonly dark: number };

/** The reach of a picture `png` wrote. */
export function reach(file: Uint8Array): Reach {
	const bytes = Buffer.from(file.buffer, file.byteOffset, file.byteLength);
	// The signature and IHDR are 33 bytes, and all the pixels are in the one IDAT after them.
	const line = bytes.readUInt32BE(16) * 3 + 1;
	const rows = inflateSync(bytes.subarray(41, 41 + bytes.readUInt32BE(33)));
	let lightest = 0;
	let darkest = 1;
	for (let row = 0; row < rows.length; row += line) {
		const pixel: [number, number, number] = [0, 0, 0];
		for (let at = row + 1; at < row + line; at += 3) {
			for (const channel of [0, 1, 2] as const) pixel[channel] = (pixel[channel] + (rows[at + channel] ?? 0)) & 255;
			const light = luminance(...pixel);
			lightest = Math.max(lightest, light);
			darkest = Math.min(darkest, light);
		}
	}
	const share = (value: number) => Math.max(0.01, Math.round(value * 100) / 100);
	return { light: share(greyOf(lightest)), dark: share(1 - greyOf(darkest)) };
}

/** Each byte of a colour as light: sRGB undone. */
const LINEAR = Float64Array.from({ length: 256 }, (_value, byte) =>
	byte / 255 <= 0.04045 ? byte / 255 / 12.92 : ((byte / 255 + 0.055) / 1.055) ** 2.4,
);

/** WCAG's relative luminance of a colour, its channels as bytes. */
export function luminance(red: number, green: number, blue: number): number {
	return 0.2126 * (LINEAR[red] ?? 0) + 0.7152 * (LINEAR[green] ?? 0) + 0.0722 * (LINEAR[blue] ?? 0);
}

/** The grey of that luminance, from 0 to 1. */
function greyOf(light: number): number {
	return light <= 0.0031308 ? light * 12.92 : 1.055 * light ** (1 / 2.4) - 0.055;
}

function chunk(type: string, body: Buffer): Buffer {
	const named = Buffer.concat([Buffer.from(type, "latin1"), body]);
	const length = Buffer.alloc(4);
	length.writeUInt32BE(body.length);
	const check = Buffer.alloc(4);
	check.writeUInt32BE(crc32(named));
	return Buffer.concat([length, named, check]);
}

function clamp(index: number, length: number): number {
	return Math.min(length - 1, Math.max(0, index));
}
