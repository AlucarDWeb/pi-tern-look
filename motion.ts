// Motion as Tern has it: Tern moves whatever the system's Reduce Motion says, and asks its own setting instead. Here the
// person's choice does the same for this page: its style sheets' `prefers-reduced-motion` conditions are answered "no
// preference", in Pi Roam's sheets and this plugin's alike, those that come later included, and so are the questions its
// scripts ask (`matchMedia`: the text reveal of an answer being written). All of it is put back when it ends.

const REDUCE = /\(\s*prefers-reduced-motion\s*(:\s*reduce\s*)?\)/g;
const NO_PREFERENCE = /\(\s*prefers-reduced-motion\s*:\s*no-preference\s*\)/g;

/** The media condition as a device without Reduce Motion answers it: widths that never and always match. */
export function unreduced(condition: string): string {
	return condition.replace(REDUCE, "(max-width: 0px)").replace(NO_PREFERENCE, "(min-width: 0px)");
}

/** Lets the page move until the returned function is called. */
export function moveAlways(): () => void {
	const changed = new Map<CSSMediaRule, string>();
	const seen = new WeakSet<CSSStyleSheet>();
	const visit = (rules: CSSRuleList) => {
		for (const rule of rules) {
			if (rule instanceof CSSMediaRule) {
				const own = rule.media.mediaText;
				const free = unreduced(own);
				if (free !== own) {
					changed.set(rule, own);
					rule.media.mediaText = free;
				}
			}
			// A media rule, a layer, a container: what holds rules of its own.
			if (rule instanceof CSSGroupingRule) visit(rule.cssRules);
		}
	};
	const visitAll = () => {
		for (const sheet of document.styleSheets) {
			if (seen.has(sheet)) continue;
			try {
				visit(sheet.cssRules);
				seen.add(sheet);
			} catch {
				// Still loading, or another origin's: its `load` brings this back, or it stays as it is.
			}
		}
	};
	visitAll();
	const { matchMedia } = window;
	const free = (query: string) => matchMedia.call(window, unreduced(query));
	window.matchMedia = free;
	const watch = new MutationObserver(visitAll);
	watch.observe(document.head, { childList: true });
	// `load` does not bubble: heard on its way down.
	document.head.addEventListener("load", visitAll, true);
	return () => {
		// Unless another script put its own over this one since.
		if (window.matchMedia === free) window.matchMedia = matchMedia;
		watch.disconnect();
		document.head.removeEventListener("load", visitAll, true);
		for (const [rule, own] of changed) rule.media.mediaText = own;
	};
}
