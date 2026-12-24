// A preference's value once it is known.

import type { Preference } from "@earendil-works/pi-roam/v1";
import { MyPreferences, readPreferenceValue } from "@earendil-works/pi-roam/v1/preferences";
import { useHeld } from "@earendil-works/pi-roam/v1/web";

const CURRENT = ["current"] as const;

/** The person's value of `preference`, `undefined` until it is known: what the page wore before stays till then. */
export function useKnown<T extends string>(preference: Preference<T>): T | undefined {
	const hold = useHeld(MyPreferences, { key: preference.name }, CURRENT);
	const current = hold.kind === "ready" ? hold.held.data.current : undefined;
	return current === undefined ? undefined : readPreferenceValue(preference, current);
}
