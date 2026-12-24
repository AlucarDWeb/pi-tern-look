import assert from "node:assert/strict";
import { test } from "node:test";
import { unreduced } from "../motion.ts";

test("a condition on Reduce Motion answers as a device without it, the rest of it kept", () => {
	const never = "(max-width: 0px)";
	assert.equal(unreduced("(prefers-reduced-motion: reduce)"), never);
	assert.equal(unreduced("(prefers-reduced-motion)"), never);
	assert.equal(unreduced("(prefers-reduced-motion: no-preference)"), "(min-width: 0px)");
	assert.equal(
		unreduced("(forced-colors: active), (prefers-reduced-motion:reduce)"),
		`(forced-colors: active), ${never}`,
	);
	assert.equal(unreduced("(width >= 48rem)"), "(width >= 48rem)");
});
