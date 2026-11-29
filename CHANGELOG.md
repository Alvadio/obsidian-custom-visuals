# Changelog

All notable changes to **Custom Visuals for Obsidian** are documented in this file.

## [1.1.4] - 2026-11-30

### Fixed

- **Settings after reset.** Preset actions, fold animation, and local-font controls continue reading and editing the active settings after a reset.
- **Preset actions across windows.** Preset selection, editing, and reset consistently follow the main window's color mode when a popout is active.
- **Editor caret alignment.** Leading spaces and list markers keep the caret aligned with the displayed text when first-line indentation is enabled.
- **Popout cleanup.** Fold-animation timers are cancelled in the window that created them, and queued editor measurements cannot restore styling after unload.

### Changed

- Split plugin logic and stylesheet sources into focused modules while preserving saved settings, preset IDs, drafts, and import/export formats.
- Replaced relational CSS selectors with content markers for quote indentation and heading-code spacing, with cleanup when the plugin unloads.
- Added automated coverage for migrations, save ordering, real browser controls, editor styling, and plugin lifecycle, plus build and artifact checks in CI.

## [1.1.3] - 2026-11-28

- Updated the plugin description to meet Community Plugins directory requirements.
- Moved the theme color probe’s static styling into CSS while preserving theme color previews.
- Made plugin settings searchable in Obsidian 1.13 and later, with the same controls on earlier supported versions.
- Updated the README screenshots to show color controls, typography and blockquote layout, table styling, and saved and edited presets in Live Preview.

## [1.1.2] - 2026-11-28

### Fixed

- **Blockquote indentation.** Live Preview and Source mode now apply First-Line Indent to the first line of a blockquote paragraph, with wrapped and continued lines aligned to the quote margin.
- **Editor typography.** Inline code in headings now follows the same Code Size setting as Reading view. Body Font Size and Paragraph Space apply in Live Preview, and bold, italic, code, and links retain their preset colors inside editor blockquotes.
- **Presets across windows.** The sidebar waits for preset styles at startup, and preset changes stay in sync across the main window and popouts. Theme Default fonts and Obsidian Default color swatches follow the active theme.

### Changed

- The README now uses **custom presets** consistently and focuses on the Obsidian sidebar. The repository and plugin bundle include license notices for bundled libraries.

## [1.1.1] - 2026-11-28

### Fixed
- **Obsidian `1.8.0` compatibility check:** Removed the `1.13.0`-only `setDestructive()` reference on the **Restore factory presets** settings button in favor of `mod-warning`, resolving `obsidianmd/no-unsupported-api`.

## [1.1.0] - 2026-11-28

### Added
- **Unresolved Links color control:** Every built-in preset now sets a harmonious `--theme-link-unresolved` default instead of falling back to Obsidian's default accent color, with an **Unresolved Links** color picker in the **Colors** grid.

### Changed
- **Cleaner Typography & Reading Layout organization:** Moved **Body Font Size**, **Heading Scale** (under **Size & Scale**), and **Link Underline** (under **Links**) into **Typography**, keeping **Reading Layout** focused on **Page & Measure**, **Paragraphs**, **Lists**, and **Headings** spacing.
- **Simplified table weight labels:** Renamed First Column weight options to **Normal**, **Medium**, **Semibold**, and **Bold** (keeping underlying CSS weights intact).
- **Polished Save Preset modal:** Matched the sidebar's card styling, streamlined the **Save as new preset** label and focus ring, and added clear inline validation feedback.
- **README installation link:** Added a direct Community Plugins directory link alongside in-app installation steps.

### Fixed
- **Edit mode paragraph indentation:** Stopped indenting single-newline continuation lines in Live Preview so first-line indentation matches Reading view.
- **Edit mode cursor-click flicker:** Scoped unfold reveal animations strictly to expanding folded headings, lists, and placeholders so moving between lines never causes lines to jump.
- **Startup preset baseline sync:** Fixed a startup race where resetting a preset value (such as `First-Line Indent` to `0em` in *Aperture Editorial*) could fall back to theme defaults instead of applying the override.
- **Sidebar unfold scrolling:** Expanding **Tables** (or toggleable subsections) now scrolls only by the height actually needed instead of stretching to the top of the panel.
- **Duplicate tooltips:** Removed overlapping native browser tooltips on sidebar controls so only Obsidian's tooltips appear.
- **Popout window & lint hardening:** Switched document/body checks to `activeDocument`, added strict typing to settings loading and async event handlers, and adopted version-safe destructive button styling.

## [1.0.2] - 2026-11-28
- Removed unused runtime script-loading paths from the bundled React renderer.
- Moved preset preview styling into a CSS class and simplified selectors for the sidebar.

## [1.0.1] - 2026-11-28
- Save preset edits as a new preset or update an existing one while keeping **Obsidian Default** protected.
- Clarified the save, delete, and factory reset dialogs.

## [1.0.0] - 2026-11-28
- Initial release of **Custom Visuals for Obsidian**.
