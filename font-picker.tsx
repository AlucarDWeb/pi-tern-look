// Choosing a font: a section of the person's settings with the fonts installed on the Pi's machine, each line drawn in
// its own, and the hold that wears the choice on every page.

import { SegmentedControl } from "@earendil-works/elanor-react";
import { rankLabel } from "@earendil-works/pi-roam/v1/mentions";
import { CheckIcon, SearchField, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import styles from "./font-picker.module.css";
import { bringFont, cssFamily, installedFonts, remeasureTerminals, takeOffFonts, wearFonts } from "./font-wear.ts";
import { CodeFont, FONT_ROLES, type FontRole, type InstalledFont, UiFont } from "./fonts.ts";
import { useKnown } from "./known.ts";
import { messages } from "./messages.ts";

/** Wears the chosen fonts, and brings their files where the device doesn't have them. */
export function FontHold() {
	const ui = useKnown(UiFont);
	const code = useKnown(CodeFont);
	useLayoutEffect(() => {
		if (ui !== undefined && code !== undefined) wearFonts({ ui, code });
	}, [ui, code]);
	useEffect(() => {
		const chosen = [ui, code].filter((family) => family !== undefined && family !== "");
		if (chosen.length === 0) return;
		let live = true;
		const bring = async () => {
			const fonts = (await installedFonts()).filter((font) => chosen.includes(font.family));
			await Promise.all(fonts.map((font) => bringFont(font, "all")));
			if (live) remeasureTerminals();
		};
		// Offline, or a file gone: the page stays in Tern's own fonts, the next ones in its list.
		bring().catch(() => {});
		return () => {
			live = false;
		};
	}, [ui, code]);
	useLayoutEffect(() => takeOffFonts, []);
	return null;
}

/** What a line shows of its font: words, or the code characters worth telling apart, with a few of Nerd Fonts' icons. */
const CODE_SAMPLE = "if (a != 0) { return il1O0; }";
const NERD_ICONS = "\ue0a0 \uf07b \ue7a8 \uf09b";

/** Tern's own font per role, which tern.css brings. */
const OWN: Readonly<Record<FontRole, string>> = { ui: "Geist", code: "Ioskeley Mono Term" };

export function FontSection() {
	const { t } = useMessages(messages);
	const [role, setRole] = useState<FontRole>("ui");
	const [query, setQuery] = useState("");
	const [ui, setUi] = usePreference(UiFont);
	const [code, setCode] = usePreference(CodeFont);
	const [current, set] = role === "ui" ? [ui, setUi] : [code, setCode];
	const fonts = useInstalledFonts();
	const action = useAction();
	const pick = (family: string) => void action.run((ctx) => set(family, ctx));
	const shown = Array.isArray(fonts)
		? fonts.filter((font) => (role === "ui" || font.mono) && (query === "" || rankLabel(query, font.family) > 0))
		: [];
	const groups = [
		{ title: t("nerdFonts"), fonts: shown.filter((font) => font.nerd) },
		{ title: t("otherFonts"), fonts: shown.filter((font) => !font.nerd) },
	];
	return (
		<div className={styles.section}>
			<p className={styles.hint}>{t("fontsHint")}</p>
			<div className={styles.bar}>
				<SegmentedControl.Root<FontRole>
					aria-label={t("fontFor")}
					density="compact"
					onValueChange={([next]) => {
						if (next !== undefined) setRole(next);
					}}
					value={[role]}
				>
					{FONT_ROLES.map((value) => (
						<SegmentedControl.Item key={value} value={value}>
							{t(value)}
						</SegmentedControl.Item>
					))}
				</SegmentedControl.Root>
				<div className={styles.search}>
					<SearchField autoFocus={false} onChange={setQuery} placeholder={t("filterFonts")} value={query} />
				</div>
			</div>
			<FontRow current={current === ""} drawn={OWN[role]} family="" name={t("ownFont")} onPick={pick}>
				{OWN[role]}
			</FontRow>
			{groups.map((group) =>
				group.fonts.length === 0 ? null : (
					<section className={styles.group} key={group.title}>
						<h3 className={styles.title}>{group.title}</h3>
						{group.fonts.map((font) => (
							<InstalledRow current={font.family === current} font={font} key={font.family} onPick={pick}>
								{role === "ui" ? t("uiSample") : CODE_SAMPLE}
								{font.nerd ? ` ${NERD_ICONS}` : null}
							</InstalledRow>
						))}
					</section>
				),
			)}
			{fonts === "loading" ? <p className={styles.hint}>{t("loadingFonts")}</p> : null}
			{fonts === "failed" ? <p className={styles.hint}>{t("noFonts")}</p> : null}
			{Array.isArray(fonts) && shown.length === 0 ? <p className={styles.hint}>{t("noFont")}</p> : null}
		</div>
	);
}

function useInstalledFonts(): InstalledFont[] | "loading" | "failed" {
	const [fonts, setFonts] = useState<InstalledFont[] | "loading" | "failed">("loading");
	useEffect(() => {
		let live = true;
		installedFonts().then(
			(found) => live && setFonts(found),
			() => live && setFonts("failed"),
		);
		return () => {
			live = false;
		};
	}, []);
	return fonts;
}

/** An installed font's line; its regular face comes from the Pi's machine as the line scrolls into view, if it must. */
function InstalledRow(props: {
	readonly font: InstalledFont;
	readonly current: boolean;
	readonly onPick: (family: string) => void;
	readonly children: ReactNode;
}) {
	const { font, current, onPick, children } = props;
	const row = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (row.current === null) return;
		const watch = new IntersectionObserver((entries) => {
			if (!entries.some((entry) => entry.isIntersecting)) return;
			watch.disconnect();
			// Without it the line shows in the page's font.
			bringFont(font, "regular").catch(() => {});
		});
		watch.observe(row.current);
		return () => watch.disconnect();
	}, [font]);
	return (
		<div ref={row}>
			<FontRow current={current} drawn={font.family} family={font.family} name={font.family} onPick={onPick}>
				{children}
			</FontRow>
		</div>
	);
}

function FontRow(props: {
	/** What a press picks. */
	readonly family: string;
	/** The family the sample is drawn in. */
	readonly drawn: string;
	readonly name: string;
	readonly current: boolean;
	readonly onPick: (family: string) => void;
	readonly children: ReactNode;
}) {
	const { family, drawn, name, current, onPick, children } = props;
	return (
		<button
			aria-pressed={current}
			className={styles.font}
			data-tern-font={family}
			onClick={() => onPick(family)}
			type="button"
		>
			<span className={styles.name}>{name}</span>
			<span
				aria-hidden="true"
				className={styles.sample}
				style={{ fontFamily: `${cssFamily(drawn)}, var(--semantic-font-family-ui)` }}
			>
				{children}
			</span>
			<span className={styles.mark}>{current ? <CheckIcon /> : null}</span>
		</button>
	);
}
