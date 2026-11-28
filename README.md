# Custom Visuals for Obsidian

Style stock Obsidian from an instant live sidebar with curated dark/light presets and saved custom presets — without installing a complex community theme or digging through nested settings menus.

Designed for Obsidian's Default theme, Custom Visuals lets you preview and fine-tune colors, fonts, reading layout, and tables right next to your notes while keeping **Obsidian Default** completely untouched whenever you switch back.

## Screenshots

### Dark Mode Preset (`Dracula Classic`) & Colors
![Dark mode preset preview and semantic color controls](assets/preview-dark.png)

### Light Mode (`Aperture Editorial`), Typography & Reading Layout
![Light mode serif editorial layout with typography and reading layout controls](assets/preview-light.png)

### Table Styling & Alignment Controls
![Table header, first column, striped rows, and alignment controls](assets/preview-tables.png)

## Features

- **Non-destructive presets:** Keep vanilla Obsidian completely untouched with **Obsidian Default**, pick a built-in dark/light preset, or enable **Edit preset** to customize and save your own presets.
- **Independent Dark & Light presets:** Configure separate palettes and custom presets for Dark and Light mode, with a quick header switch in the sidebar.
- **Colors:** Customize **Bold**, **Italic**, **Code**, **Code Background**, **Links**, **Link Hover**, **Unresolved Links**, and **Headers**, with live swatch preview.
- **Typography:** Choose separate **UI**, **Text**, and **Monospace** fonts, tune **Body Font Size**, **Heading Scale**, inline **Code Size**, and font weights, and set **Link Underline** behavior.
- **Reading Layout:** Fine-tune line height, readable column width, paragraph alignment, paragraph spacing, first-line indent, line padding, list/sublist spacing, and heading top spacing.
- **Tables:** Customize Reading view and Live Preview tables with cell horizontal/vertical alignment, toggleable header and first-column styling, zebra stripes, and row hover highlights.
- **Fold Animation & Local Fonts:** Configure smooth reveal duration (`0–400ms`, `0` = off), add extra device-installed font names, export/import custom presets as JSON, or restore deleted built-in presets in plugin settings.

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
npm install
npm run dev      # watch build -> main.js
npm run build    # type-check + production bundle -> main.js
```

## Support

If you find Custom Visuals useful, consider supporting its development:

<a href="https://buymeacoffee.com/alvadio" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me A Coffee" height="41" width="174"></a>

## License

[MIT](LICENSE)

Custom Visuals bundles third-party open-source libraries under the MIT License, including [React](https://react.dev/), [Base UI](https://base-ui.com/), and [Radix Icons](https://www.radix-ui.com/icons). See [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md) for full copyright notices and license terms.
