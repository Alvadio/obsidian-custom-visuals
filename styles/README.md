# Stylesheet sources

Edit these files, then run `npm run build:styles` from the plugin source directory
(or use `npm run dev`). Commit both the sources and the generated `styles.css` whenever
CSS changes. `npm run check:styles` verifies the output without modifying it.

`manifest.json` lists every CSS source exactly once in cascade order. Assembly
concatenates their bytes without adding separators, formatting, minification,
runtime imports, or cascade layers. Each source retains its boundary whitespace.

| Source | Ownership |
| --- | --- |
| `presets/dark.css`, `presets/light.css` | Built-in palette tokens and stylesheet header |
| `tokens.css` | Theme versus manual override resolution and link modes |
| `obsidian/appearance.css` | App typography, editor colors, and reading layout |
| `editor/unfold.css` | Note fold-reveal animation |
| `obsidian/tables.css` | Table alignment and appearance |
| `sidebar/shell.css` | Panel shell, header, sticky area, and preset indicators |
| `modals/presets.css` | Preset naming and overwrite dialogs |
| `sidebar/preset-picker.css` | Picker, focus rules, preview, and probe styles |
| `ui/controls.css` | Cards, rows, selects, portal popups, and switches |
| `sidebar/sections.css` | Disclosures, shared icons, groups, and control surfaces |
| `modals/reset.css` | Reset popover and fallback dialog |
| `ui/fields.css` | Color fields, reset buttons, and sliders |
| `sidebar/actions.css` | Mode buttons, modification indicators, labels, and segmented controls |
| `sidebar/responsive.css` | Narrow-panel container queries |

Shared selectors depend on cascade order. Portal popups can live outside the
sidebar DOM, so keep their styles independent of sidebar-only selectors.
Keep animations with their existing reduced-motion and feature-query guards.
