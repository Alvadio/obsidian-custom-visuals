# Custom Visuals for Obsidian

![Release](https://img.shields.io/github/v/release/Alvadio/obsidian-custom-visuals?label=release&color=7c3aed) ![Obsidian >= 1.8.0](https://img.shields.io/badge/Obsidian-%E2%89%A51.8.0-7c3aed?logo=obsidian&logoColor=white) ![License: MIT](https://img.shields.io/github/license/Alvadio/obsidian-custom-visuals?color=4b5563)

> **Custom Visuals doesn't re-skin Obsidian; it puts a reversible optical lens over stock Obsidian so your notes fit your eyes without handing the keys of your workspace to a theme.**

Preview every tweak live beside your note across Reading view and Live Preview, save as many Dark and Light presets as you like without altering built-ins, and return to an untouched **Obsidian Default** in one click.

[Repository](https://github.com/Alvadio/obsidian-custom-visuals) · [Changelog](https://github.com/Alvadio/obsidian-custom-visuals/blob/main/CHANGELOG.md) · [Community plugin](https://obsidian.md/plugins?id=custom-visuals) · [Features](#features) · [Presets](#built-in-presets) · [Installation](#installation) · [Support](#support)

## Screenshots

### Dracula Classic · Colors

![Dracula Classic applied to a note with distinct emphasis, code, and unresolved link colors beside the Colors controls](assets/preview-dark.png)

### Aperture Editorial · Typography and reading layout

![Aperture Editorial with serif typography, an indented blockquote, and a heading with inline code beside the font and layout controls](assets/preview-light.png)

### Nordic Night · Table styling

![Nordic Night with a styled table header, accented first column, and alternating row backgrounds beside the Tables controls](assets/preview-tables.png)

### Saved and edited presets · Live Preview

![The preset menu in Live Preview showing a saved Longform Notes preset and an edited Aperture Editorial draft](assets/preview-presets.png)

## Features

- **Non-destructive presets:** Keep vanilla Obsidian completely untouched with **Obsidian Default**, pick a built-in dark/light preset, or enable **Edit preset** to customize and save your own presets.
- **Independent Dark & Light presets:** Configure separate palettes and custom presets for Dark and Light mode, with a quick header switch in the sidebar.
- **Colors:** Customize **Bold**, **Italic**, **Code**, **Code Background**, **Links**, **Link Hover**, **Unresolved Links**, and **Headers**, with live swatch preview.
- **Typography:** Choose separate **UI**, **Text**, and **Monospace** fonts, tune **Body Font Size**, **Heading Scale**, inline **Code Size**, and font weights, and set **Link Underline** behavior.
- **Reading Layout:** Fine-tune line height, readable column width, paragraph alignment, paragraph spacing, first-line indent, line padding, list/sublist spacing, and heading top spacing.
- **Tables:** Customize Reading view and Live Preview tables with cell horizontal/vertical alignment, toggleable header and first-column styling, zebra stripes, and row hover highlights.
- **Fold Animation & Local Fonts:** Configure smooth reveal duration (`0–400ms`, `0` = off), add extra device-installed font names, export/import custom presets as JSON, or restore deleted built-in presets in plugin settings.

Open **Edit preset** to try changes beside your note. Edited presets appear with a dot and **(edited)** in the picker, so you can return to a draft after switching presets. Click **Save preset** and name the variation under **Save as new preset** to reuse it.

Use **Settings → Custom Visuals** for fold animation, local fonts, and preset management. On Obsidian 1.13 and later, you can also find these controls through Settings search.

## Built-in Presets

- **Dark mode:** `Obsidian Default`, `Dracula Classic`, `Aperture Noir`, `Nordic Night`, `Cyberpunk Neon`
- **Light mode:** `Obsidian Default`, `Dracula Day-Mode`, `Aperture Editorial`, `Nordic Forest`, `Warm Espresso & Rosegold`

## Optional Local Fonts

Some built-in presets and font dropdown choices reference Google Fonts (`Inter`, `Play`, `Roboto`, `Open Sans`, `Manrope`, `IBM Plex Sans`, `Source Sans 3`, `Rubik`, `Nunito`, `Montserrat`, `Literata`, `Lora`, `Merriweather`, `EB Garamond`, `Playfair Display`, `Roboto Slab`, `JetBrains Mono`, `Fira Code`, `IBM Plex Mono`, `Roboto Mono`).

If any font is not installed on your system, it cleanly falls back to your system sans-serif, serif, or monospace font (`SF Pro Text`, `SF Mono`, `Menlo`, etc.). You can also add any additional device-installed font names under **Settings → Custom Visuals → Additional local fonts**.

## Installation

### From Community Plugins
1. Open [Custom Visuals in Obsidian](https://obsidian.md/plugins?id=custom-visuals), or open **Settings → Community plugins → Browse** and search for **Custom Visuals**.
2. Click **Install**, then **Enable**.

### Using BRAT
1. Install the [BRAT](https://obsidian.md/plugins?id=obsidian42-brat) plugin.
2. Run **BRAT: Add a beta plugin for testing** and enter `Alvadio/obsidian-custom-visuals`.

### Manual Installation
1. Download `main.js`, `manifest.json`, and `styles.css` from the [latest GitHub Release](https://github.com/Alvadio/obsidian-custom-visuals/releases/latest).
2. Copy them into `<your-vault>/.obsidian/plugins/custom-visuals/`.
3. Reload Obsidian and enable **Custom Visuals** in **Settings → Community plugins**.

## Development

```bash
npm ci
npm run dev     # watch source changes
npm run build   # type-check and rebuild main.js and styles.css
npm test        # run automated tests
```

## Support

If you find Custom Visuals useful, consider supporting its development:

<a href="https://buymeacoffee.com/alvadio" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me A Coffee" height="41" width="174"></a>

## License

[MIT](LICENSE)

Custom Visuals bundles third-party open-source libraries under the MIT License, including [React](https://react.dev/), [Base UI](https://base-ui.com/), and [Radix Icons](https://www.radix-ui.com/icons). See [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md) for full copyright notices and license terms.
