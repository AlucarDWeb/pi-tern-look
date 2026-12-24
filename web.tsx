// The look on the page: a hold that wears the person's choices for the page's life, their rows and themes in the
// person's settings, and Change Tern theme… in the command menu.

import { defineFacet, type Preference, Translations } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { AutoAwesomeIcon, command, EditIcon, pageHold, useCommand, useMessages } from "@earendil-works/pi-roam/v1/web";
import { CodingRailRows } from "@earendil-works/pi-roam/v1/web/coding";
import {
	PreferenceChoice,
	type PreferenceControlProps,
	preferenceSection,
	preferenceView,
	usePreference,
} from "@earendil-works/pi-roam/v1/web/preferences";
import { useLayoutEffect } from "react";
import { type Dress, remember, undress, wear, wearRemembered } from "./apply.ts";
import { useBackdrop, useDeskPlace, useNoDesktop } from "./backdrop.ts";
import {
	DarkTheme,
	GLASSES,
	Glass,
	type GlassValue,
	LightTheme,
	LOOKS,
	Look,
	type LookValue,
	MOTIONS,
	Motion,
	type MotionValue,
} from "./contract.ts";
import { FontHold, FontSection } from "./font-picker.tsx";
import { paletteOf, sharesOf } from "./glass.ts";
import { glides } from "./glides.ts";
import { useKnown } from "./known.ts";
import { messages } from "./messages.ts";
import { moveAlways } from "./motion.ts";
import { ProjectBlob } from "./project-blob.tsx";
import { followRail } from "./rail-compact.ts";
import { colorsOf, themeOf } from "./theme.ts";
import { ChangeTernTheme, ThemePage, ThemeSection } from "./theme-picker.tsx";
// Before tern.css, whose colours for the look replace the ones it falls back to.
import "./output.css";
import "./tern.css";
// After tern.css, whose frame and islands these let the desktop through, whose popups these move and whose rail this
// makes compact.
import "./glass.css";
import "./motion.css";
import "./rail-compact.css";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	pageHold(self, LookHold);
	pageHold(self, FontHold);
	command(self, ChangeTernTheme);
	self.contribute(CodingRailRows, [{ kind: Project.name, icon: ProjectBlob }]);
	preferenceView(self, {
		preference: Look,
		title: messages.message("look"),
		description: messages.message("description"),
		group: messages.message("appearance"),
		component: LookPicker,
	});
	preferenceView(self, {
		preference: Glass,
		title: messages.message("glassRow"),
		description: messages.message("glassHint"),
		group: messages.message("appearance"),
		component: GlassPicker,
	});
	preferenceView(self, {
		preference: Motion,
		title: messages.message("motionRow"),
		description: messages.message("motionHint"),
		group: messages.message("appearance"),
		component: MotionPicker,
	});
	preferenceSection(self, {
		name: "tern-themes",
		title: messages.message("themes"),
		icon: AutoAwesomeIcon,
		component: ThemeSection,
	});
	preferenceSection(self, {
		name: "tern-fonts",
		title: messages.message("fonts"),
		icon: EditIcon,
		component: FontSection,
	});
});

/** Whether the choices let the desktop through; not until they are known. */
function isThrough(look: LookValue | undefined, glass: GlassValue | undefined): boolean {
	return look !== undefined && look !== "off" && glass !== undefined && glass !== "solid";
}

/** Wears the remembered dress until every choice is known, then the choices'. */
export function LookHold() {
	const look = useKnown(Look);
	const dark = useKnown(DarkTheme);
	const light = useKnown(LightTheme);
	const glass = useKnown(Glass);
	const motion = useKnown(Motion);
	const dressed = look !== undefined && look !== "off";
	const through = isThrough(look, glass);
	const picture = useBackdrop(through);
	useLayoutEffect(() => {
		// The picture too: until the server says which it is, the one remembered stays.
		if (
			look === undefined ||
			dark === undefined ||
			light === undefined ||
			glass === undefined ||
			picture === undefined
		) {
			wearRemembered();
			return;
		}
		const themes = look === "tern" ? { dark: themeOf("dark", dark), light: themeOf("light", light) } : undefined;
		const theme = themes === undefined ? {} : colorsOf(themes.dark, themes.light);
		const dress: Dress =
			glass === "solid" || picture === null
				? { look, colors: theme }
				: {
						look,
						colors: {
							...theme,
							"--tern-backdrop": picture.picture,
							...sharesOf(
								glass,
								picture,
								themes && { dark: paletteOf(themes.dark), light: paletteOf(themes.light) },
							),
						},
						glass,
					};
		wear(dress);
		remember(dress);
	}, [look, dark, light, glass, picture]);
	useDeskPlace(through);
	const moves = dressed && motion === "always";
	useLayoutEffect(() => (moves ? moveAlways() : undefined), [moves]);
	useLayoutEffect(() => (dressed ? followRail() : undefined), [dressed]);
	useLayoutEffect(() => (dressed ? glides() : undefined), [dressed]);
	// The plugin going away (turned off, replaced) takes its look with it.
	useLayoutEffect(() => undress, []);
	useCommand(ChangeTernTheme, () => ({ page: <ThemePage /> }));
	return null;
}

function LookPicker(named: PreferenceControlProps) {
	return <Choice named={named} options={LOOKS} preference={Look} />;
}

/** Its line says why nothing shows through, where nothing can. */
function GlassPicker(named: PreferenceControlProps) {
	const look = useKnown(Look);
	const glass = useKnown(Glass);
	const { t } = useMessages(messages);
	const missing = useNoDesktop(isThrough(look, glass));
	const description = missing === undefined ? named.description : t(missing);
	return <Choice named={{ ...named, description }} options={GLASSES} preference={Glass} />;
}

function MotionPicker(named: PreferenceControlProps) {
	return <Choice named={named} options={MOTIONS} preference={Motion} />;
}

/** A preference's values side by side, each named by the text of its own name. */
function Choice<T extends LookValue | GlassValue | MotionValue>(props: {
	readonly named: PreferenceControlProps;
	readonly options: readonly T[];
	readonly preference: Preference<T>;
}) {
	const { named, options, preference } = props;
	const [value, set] = usePreference(preference);
	const { t } = useMessages(messages);
	const name = (each: LookValue | GlassValue | MotionValue) => t(each);
	return (
		<PreferenceChoice
			data={{ "data-preference-choice": preference.name }}
			onPick={set}
			options={options.map((each) => ({ value: each, label: name(each) }))}
			value={value}
			{...named}
		/>
	);
}
