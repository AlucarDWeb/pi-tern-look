import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm, stat, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { type Mac, Wallpaper } from "../wallpaper.ts";

let folder = "";
let kept = "";
let picture = "";
beforeEach(async () => {
	folder = await mkdtemp(join(tmpdir(), "tern-wallpaper-"));
	kept = join(folder, "kept.json");
	picture = join(folder, "picture.jpg");
	await writeFile(picture, "one");
});
afterEach(async () => {
	await rm(folder, { recursive: true });
});

/** A Mac whose desktop names `path`; its blurred picture is a PNG by its first bytes, then what the file holds. */
function mac(path: string) {
	const answers = { path, made: 0 };
	const answering: Mac = {
		desktop: async () => ({ path: answers.path, width: 1440, height: 900 }),
		blurred: async (desktop) => {
			answers.made++;
			return Buffer.from(`\u0089PNG ${await readFile(desktop.path, "utf8")}`, "latin1");
		},
	};
	return { answers, answering };
}

/** What `wallpaper` shows: no time passes between two looks. */
async function shown(wallpaper: Wallpaper): Promise<string | undefined> {
	const image = await wallpaper.current();
	return image === undefined ? undefined : Buffer.from(image).toString("latin1", 5);
}

test("a wallpaper whose file is gone stays as it was last read, after a restart too", async () => {
	const { answering } = mac(picture);
	const wallpaper = new Wallpaper(kept, answering);
	assert.equal(await shown(wallpaper), "one");
	await rm(picture);
	assert.equal(await shown(wallpaper), "one");
	const restarted = new Wallpaper(kept, answering);
	assert.equal(await shown(restarted), "one");
	await writeFile(picture, "back");
	assert.equal(await shown(restarted), "back");
});

test("a file that is there but can't be made into a picture leaves the last one", async () => {
	const { answering } = mac(picture);
	assert.equal(await shown(new Wallpaper(kept, answering)), "one");
	const refused = async () => {
		throw new Error("refused");
	};
	assert.equal(await shown(new Wallpaper(kept, { ...answering, blurred: refused })), "one");
});

test("another wallpaper that can't be read never shows the one before", async () => {
	const { answers, answering } = mac(picture);
	const wallpaper = new Wallpaper(kept, answering);
	assert.equal(await shown(wallpaper), "one");
	answers.path = join(folder, "other.jpg");
	assert.equal(await shown(wallpaper), undefined);
	assert.equal(await shown(new Wallpaper(kept, answering)), undefined);
});

test("another wallpaper shows at the next look", async () => {
	const { answers, answering } = mac(picture);
	const wallpaper = new Wallpaper(kept, answering);
	assert.equal(await shown(wallpaper), "one");
	answers.path = join(folder, "other.jpg");
	await writeFile(answers.path, "other");
	assert.equal(await shown(wallpaper), "other");
});

test("a wallpaper that can be read shows at the look after one that couldn't", async () => {
	const { answers, answering } = mac(join(folder, "missing.jpg"));
	const wallpaper = new Wallpaper(kept, answering);
	assert.equal(await shown(wallpaper), undefined);
	answers.path = picture;
	assert.equal(await shown(wallpaper), "one");
});

test("looks that come during one that asked before the desktop changed share the next, answered after it", async () => {
	const { answers, answering } = mac(picture);
	const asked = Promise.withResolvers<void>();
	const answered = Promise.withResolvers<void>();
	let asks = 0;
	const desktop = async () => {
		const now = await answering.desktop();
		asks++;
		asked.resolve();
		await answered.promise;
		return now;
	};
	const wallpaper = new Wallpaper(kept, { ...answering, desktop });
	const order: (string | undefined)[] = [];
	const look = async () => {
		order.push(await shown(wallpaper));
	};
	const looks = [look()];
	await asked.promise;
	answers.path = join(folder, "other.jpg");
	await writeFile(answers.path, "other");
	looks.push(look(), look());
	answered.resolve();
	await Promise.all(looks);
	assert.deepEqual(order, ["one", "other", "other"]);
	assert.equal(asks, 2);
});

test("a picture is made again only once its file changed", async () => {
	const { answers, answering } = mac(picture);
	const wallpaper = new Wallpaper(kept, answering);
	await shown(wallpaper);
	await shown(wallpaper);
	assert.equal(answers.made, 1);
	await writeFile(picture, "two");
	await utimes(picture, 1, 1);
	assert.equal(await shown(wallpaper), "two");
});

test("one picture is kept, for its owner alone", async () => {
	const { answers, answering } = mac(picture);
	const wallpaper = new Wallpaper(kept, answering);
	await shown(wallpaper);
	answers.path = join(folder, "other.jpg");
	await writeFile(answers.path, "other");
	await shown(wallpaper);
	assert.deepEqual((await readdir(folder)).sort(), ["kept.json", "other.jpg", "picture.jpg"]);
	if (process.platform !== "win32") assert.equal((await stat(kept)).mode & 0o777, 0o600);
});

test("without a copy that can be read there is no picture, and nothing fails", async () => {
	const { answering } = mac(join(folder, "missing.jpg"));
	assert.equal(await shown(new Wallpaper(kept, answering)), undefined);
	const path = join(folder, "missing.jpg");
	for (const broken of [
		"",
		'{"path":',
		"null",
		"3",
		JSON.stringify({ path }),
		JSON.stringify({ path, image: "aGk=" }),
	]) {
		await writeFile(kept, broken);
		assert.equal(await shown(new Wallpaper(kept, answering)), undefined, broken);
	}
	// A copy that can't be written changes nothing for a picture that can be read.
	assert.equal(await shown(new Wallpaper(join(folder, "nowhere", "kept.json"), mac(picture).answering)), "one");
});

test("a desktop that names no picture shows none", async () => {
	const { answering } = mac(picture);
	await shown(new Wallpaper(kept, answering));
	const none = { ...answering, desktop: async () => undefined };
	assert.equal(await shown(new Wallpaper(kept, none)), undefined);
});
