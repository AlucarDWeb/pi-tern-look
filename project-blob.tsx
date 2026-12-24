// A project's icon in the coding app's rail: a small blob with two eyes, in the manner of Grok Bot's agents, in the
// project's own hue and shape. Its hue is an attribute, which tern.css also reads to colour the project's rows. With the
// look off, the folder Pi draws, open while its row is.

import { FolderIcon, FolderOpenIcon } from "@earendil-works/pi-roam/v1/web";
import type { RailRow } from "@earendil-works/pi-roam/v1/web/coding";
import { BLOBS } from "./blobs.ts";
import { hueOf, shapeOf } from "./hue.ts";
import styles from "./project-blob.module.css";

export function ProjectBlob({ row }: { readonly row: RailRow }) {
	const blob = BLOBS[shapeOf(row.workspace)];
	return (
		<>
			<svg aria-hidden="true" className={styles.blob} data-tern-hue={hueOf(row.workspace)} viewBox="0 0 100 100">
				<path d={blob?.body} />
				<path className={styles.eyes} d={blob?.eyes} data-tern-eyes="" />
			</svg>
			<span className={styles.folder}>
				<FolderIcon />
			</span>
			<span className={styles.openFolder}>
				<FolderOpenIcon />
			</span>
		</>
	);
}
