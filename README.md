# Tern look

A plugin for [Pi Roam](https://github.com/earendil-works/pi) that dresses it as [Tern](https://stencil.so): Geist for the
interface and Ioskeley Mono Term for code, Tern's 102 built-in themes, rounded panes, pill tabs, glass popups, the
desktop showing through the window, and Tern's motion.

![Pi Roam in Tern look, dark](docs/dark.png)

![Pi Roam in Tern look, light](docs/light.png)

Unofficial: not made or endorsed by Stencil, who make Tern, or by Earendil, who make Pi Roam.

## Install

It needs Pi Roam 1.10 or newer. On the **Plugins** page choose **Add plugin** and give it this source, or run the same in
a terminal:

```sh
pi-roam plugin install git:github.com/AlucarDWeb/pi-tern-look
```

`git:github.com/AlucarDWeb/pi-tern-look@v0.1.8` stays on that version. Reload the page if the look isn't there. To update
or remove it:

```sh
pi-roam plugin update git:github.com/AlucarDWeb/pi-tern-look
pi-roam plugin remove git:github.com/AlucarDWeb/pi-tern-look
```

## The settings

Your settings → Preferences → Appearance → **Tern look**:

- **Full**: everything, its colors over any theme plugin's.
- **Without colors**: fonts, shapes, glass and motion, over the palette in force: Pi's own, or a theme plugin's.
- **Off**: Pi Roam as it ships.

**Tern transparency**, beside it, lets the desktop show through: **Like Tern** (its default opacity, 60%), **More** (35%)
or **None**. Over a light wallpaper in the dark, or a dark one in the light, the sidebar and the top bar let through a
little less, as much as their text needs. **Tern motion** follows the device, its Reduce Motion included, until you
choose **Always**: then the page moves whatever the system says, as Tern does.

Your settings → **Tern themes**: Tern's 54 dark and 48 light themes. The page wears one of each, Abyss and Classic until
you pick; Preferences → Theme says which shows. **Change Tern theme…** in the command menu lists those of the scheme on
screen. Picking a theme turns **Tern look** to Full.

![Tern themes in Your settings: the dark themes, each with its colors, and Abyss picked](docs/themes.png)

Your settings → **Fonts**: the fonts installed on the Pi's machine, Nerd Fonts first, one for the interface and the answers
and one for code and the terminal (monospaced ones only). They apply while **Tern look** is on.

## How it works

`tern.css` is the look; `data-tern-look` on `<html>` turns it on. Most of it sets Elanor's `--semantic-*` tokens again.
The rest hooks on `data-*` attributes and on Elanor's module class names (`popover-module_popup`), which an update of
Pi Roam may rename: a part that goes back to Pi's own look after an update is one of those selectors.

The values are Tern's: its kit's `theme.css`, and in `themes.ts` the colors a running Tern resolves for each theme, its
legibility corrections included. A theme's colors go on `<html>` as `--tern-*`, dark and light in one `light-dark()`.

Pi Roam's window is opaque and no plugin can change that, so the page draws the desktop itself (`glass.css`): the server
reads the main screen's wallpaper, blurs it once (`wallpaper.ts`, macOS only) and hands it to the owner's pages, which
place it as the window lies on the screen. So other windows behind Pi Roam don't show, a wallpaper that is a video shows
nothing, and a page open on another computer shows this Mac's. It is looked at again when the window comes to the front.
With the picture goes how light and how dark it gets (`reach` in `pixels.ts`). From that and the theme's colors `glass.ts`
works out how much of the frame's own color its text needs over the picture, never less than Tern's opacity gives, and
how much less the panes then need to look the same.
The last blurred picture is kept, one only, in Pi's cache folder: macOS goes on showing a wallpaper whose file was deleted
or moved, and so does the page. Where there is no picture to show, Tern transparency's row in the settings says why.

With motion on Always, `motion.ts` answers "no preference" to every `prefers-reduced-motion` in the page's style sheets
and to `matchMedia`, Pi Roam's own included.

A terminal takes its background and text from the theme; its 16 ANSI colors are Pi Roam's own, worked out from those.

In the coding app's rail each project is a small blob with two eyes, in the manner of Grok Bot's agents; the shapes
(`blobs.ts`) are this plugin's own. It sways and blinks while a session listed below it works. Each wears one of the
theme's six hues: the one the fewest others have when this browser first shows it, kept in the browser's storage, so
another device may give it another.

Made compact, Pi Roam's rail only hides its list; `rail-compact.css` shows the blobs of that list again, and
`rail-compact.ts` keeps their names beside them as it scrolls.

![The compact sidebar in Tern look, dark: each project is its blob, the shown session's one marked](docs/compact.png)

Pi Roam draws each change of its layout in one frame; `glides.ts` finds the rail and the main area and lets them glide
there. The layout is Pi's own, done once and never held back: what moves is a transform, a clip or a fade over it, begun
from where a part was seen before the change, and nothing of it stays afterwards. `rail-glide.ts` moves the rail's rows
and the shown session's mark, `leaving-words.ts` fades the words of rows that went, `rail-edge.ts` moves the edge between
the rail and the panes as the rail is made compact or full, and `main-glide.ts` with `motion.css` brings in the next
session and moves the shown tab's pill. None of it watches a conversation. A move starts only once its first frame is
drawn, or WebKit, whose clock runs during that long frame, would show the end of it alone.

A conversation's looks are in `output.css`: by `data-transcript-answer` (`note` on the way, `final`), the activity and
step rows, and the thinking. Their colors are the ones Tern gives an agent's chat (`--omp-mdHeading`, …).
So is its spacing: the column, text included, fills its pane up to `--tern-column`, and `--tern-room` is the room around
what is read (both in `tern.css`).

The person's font goes before Tern's own (`--own-font-ui`, `--own-font-code` in `tern.css`). The server reads the files in
the user's and the machine's font folders for their names (`font-file.ts`); a device without the chosen font gets its
files from there, to people signed in and by an id of that list only (`fonts-server.ts`).

## Develop

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
```

## License

MIT (`LICENSE`). Tern's values and themes are Stencil's, also MIT; they and the fonts are in `THIRD-PARTY-NOTICES.md`.
