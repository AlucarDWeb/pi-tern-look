// Picking a Tern theme: a section of the person's settings with every theme's swatch, and a page of the command menu
// with the themes of the scheme on screen, as Tern's own Change theme….

import { SegmentedControl } from "@earendil-works/elanor-react";
import type { Context } from "@earendil-works/pi-roam/v1";
import { rankLabel } from "@earendil-works/pi-roam/v1/mentions";
import {
	AutoAwesomeIcon,
	CheckIcon,
	type Command,
	SearchField,
	useAction,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { CommandGroup, CommandItem, useCommandMenuQuery } from "@earendil-works/pi-roam/v1/web/commands";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { useState } from "react";
import { DarkTheme, LightTheme, Look } from "./contract.ts";
import { messages } from "./messages.ts";
import { ternLookPlugin } from "./plugin.ts";
import { type Scheme, THEMES, themeOf } from "./theme.ts";
import styles from "./theme-picker.module.css";
import { COLORS, type TernTheme } from "./themes.ts";

export const ChangeTernTheme: Command = {
	id: ternLookPlugin.id("change-theme"),
	title: messages.message("changeTheme"),
	icon: AutoAwesomeIcon,
};

const SCHEMES = ["dark", "light"] as const;

/** The scheme on screen: the person's Theme, or the device's under System. */
function shownScheme(): Scheme {
	const chosen = document.documentElement.dataset.colorScheme;
	if (chosen === "dark" || chosen === "light") return chosen;
	return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/** The scheme's theme in force and its setter, which also brings the colours back where the look leaves them out. */
function useTheme(scheme: Scheme): readonly [TernTheme, (id: string, ctx: Context) => Promise<void>] {
	const [id, set] = usePreference(scheme === "dark" ? DarkTheme : LightTheme);
	const [look, setLook] = usePreference(Look);
	const pick = async (next: string, ctx: Context) => {
		await set(next, ctx);
		if (look !== "tern") await setLook("tern", ctx);
	};
	return [themeOf(scheme, id), pick];
}

/** Every theme of a scheme, each drawn in its own colours; a press wears it. */
export function ThemeSection() {
	const { t } = useMessages(messages);
	const [scheme, setScheme] = useState<Scheme>(shownScheme);
	const [query, setQuery] = useState("");
	const [current, pick] = useTheme(scheme);
	const action = useAction();
	const shown = THEMES[scheme].filter((theme) => query === "" || rankLabel(query, theme.name) > 0);
	return (
		<div className={styles.section}>
			<p className={styles.hint}>{t("themesHint")}</p>
			<div className={styles.bar}>
				<SegmentedControl.Root<Scheme>
					aria-label={t("scheme")}
					density="compact"
					onValueChange={([next]) => {
						if (next !== undefined) setScheme(next);
					}}
					value={[scheme]}
				>
					{SCHEMES.map((value) => (
						<SegmentedControl.Item key={value} value={value}>
							{t(value)}
						</SegmentedControl.Item>
					))}
				</SegmentedControl.Root>
				<div className={styles.search}>
					<SearchField autoFocus={false} onChange={setQuery} placeholder={t("filter")} value={query} />
				</div>
			</div>
			<div className={styles.grid}>
				{shown.map((theme) => (
					<button
						aria-pressed={theme === current}
						className={styles.theme}
						data-tern-theme={theme.id}
						key={theme.id}
						onClick={() => void action.run((ctx) => pick(theme.id, ctx))}
						type="button"
					>
						<Swatch theme={theme} />
						<span className={styles.name}>{theme.name}</span>
						{theme === current ? <CheckIcon /> : null}
					</button>
				))}
			</div>
			{shown.length === 0 ? <p className={styles.hint}>{t("noMatch")}</p> : null}
		</div>
	);
}

const PANE = COLORS.indexOf("pane");
const INK = COLORS.indexOf("ink");

/** Tern's swatch: “Aa” and the theme's accents on its background. */
function Swatch({ theme }: { readonly theme: TernTheme }) {
	return (
		<span
			aria-hidden="true"
			className={styles.swatch}
			style={{ background: theme.colors[PANE], color: theme.colors[INK] }}
		>
			Aa
			{theme.dots.map((dot, at) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: a dot is its place; a theme may repeat a colour.
				<span className={styles.dot} key={at} style={{ background: dot }} />
			))}
		</span>
	);
}

/** The command menu's page: the themes of the scheme on screen that match the query, the one in force checked. */
export function ThemePage() {
	const query = useCommandMenuQuery();
	const [scheme] = useState<Scheme>(shownScheme);
	const [current, pick] = useTheme(scheme);
	const action = useAction();
	return (
		<CommandGroup title={messages.message(scheme === "dark" ? "darkThemes" : "lightThemes")}>
			{THEMES[scheme]
				.filter((theme) => rankLabel(query, theme.name) > 0)
				.map((theme) => (
					<CommandItem
						icon={theme === current ? CheckIcon : undefined}
						key={theme.id}
						onPick={() => action.run((ctx) => pick(theme.id, ctx))}
						title={theme.name}
					/>
				))}
		</CommandGroup>
	);
}
