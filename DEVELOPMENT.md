# Development

Use Node.js 26 and npm. Run commands from the plugin source directory containing
`package.json`. Source paths below are relative to that directory.

## Setup and build

```sh
npm ci
npm run dev           # watch TypeScript and CSS
npm run build         # type-check and generate main.js and styles.css
npm run build:styles  # assemble styles.css
npm run check:styles  # check stylesheet freshness without writing
```

Commit generated `main.js` and `styles.css` alongside their source changes.

## Tests

```sh
npm test
npm run test:compat
npx playwright install chromium
npm run test:browser
npm run qa:static
```

- `npm test` runs Node tests for preset state, migrations, persistence,
  controller coordination, UI callbacks, stylesheet assembly, and QA tooling.
- `test:compat` checks production TypeScript against Obsidian 1.7.2 API
  definitions. This is a conservative API check for the declared 1.8.0 minimum;
  test the minimum supported Obsidian runtime separately.
- `test:browser` runs Chromium tests against production React controls and CSS.
  Coverage includes controlled and uncontrolled selects and switches, keyboard
  navigation, focus styling, slider bounds, resets, and pointer dragging.
  Failure screenshots and traces are saved in `test-results/`.
- `qa:static` checks source conventions, preset identifiers, version consistency,
  and generated release files without launching Obsidian.

Continuous integration runs the build, Node tests, API compatibility
check, browser tests, and static QA. It also checks that rebuilding leaves the
committed release files unchanged.

## Live QA

Live QA requires an Obsidian desktop installation with CLI `eval` and `dev:cdp`
support. Separate Settings windows also require the host's `@electron/remote`
API. Prepare a disposable vault named `test-vault` with the fixture notes and
plugin installation layout expected by `qa/test-vault-qa.mjs`.

Install the current `main.js`, `manifest.json`, and `styles.css` in that vault,
open it in Obsidian, then run:

```sh
npm run qa
```

The runner looks for `test-vault` inside or beside the plugin source directory.
Set `CV_QA_VAULT_DIR` to use another location. `CV_QA_TIMEOUT_MS` overrides the
30-second timeout for each CLI call. Keep the vault available and avoid manual
interaction while the suite runs.

Live checks exercise editor styling, presets, dialogs, Settings controls,
sidebar lifecycle, popouts, and migrations. Import/export checks substitute the
OS file picker and download destination while running the plugin's handlers.
The report records Obsidian, Electron, and operating-system versions.

The runner backs up plugin settings, prevents overlapping sessions with a lock,
and restores settings and UI state after completion, failure, or interruption.
If restoration fails, it reports the retained backup and lock paths. Recover
the settings before removing a retained lock.

## Source organization

| Module | Responsibility |
| --- | --- |
| `main.ts` | Obsidian registration, lifecycle wiring, and compatibility delegates |
| `controller.ts` | Coordinate preset state, styling, persistence, and panel updates |
| `types.ts`, `defaults.ts` | Shared model, defaults, and constants |
| `presets/` | Catalogs, identifiers, patches, import/export, drafts, and preset transitions |
| `settings/` | Migrations, fonts, settings storage, serialized saves, and Settings UI |
| `styling/` | CSS tokens, theme probes, previews, readiness, and document styling |
| `editor/` | CodeMirror indentation extensions and fold animation lifecycle |
| `sidebar/` | View lifecycle, React roots and portals, controls, and section rendering |
| `modals/` | Preset naming, overwrite, and confirmation dialogs |
| `ui/` | Shared React controls |
| `qa/` | Static checks, live integration checks, session handling, and tooling tests |
| `tests/` | Unit tests, browser fixtures, compatibility configuration, and test runners |

Settings consumers read the store's current value so replacing settings does
not leave stale references. Saves persist cloned snapshots in invocation order.
Preset transitions are synchronous; the controller coordinates their effects.

Shared state modules have no Obsidian or React runtime dependency. UI modules
use type-only controller imports. Unmount React controls before removing their
DOM hosts, and dispose observers, timers, and document styling on unload.

## Stylesheets

Edit CSS in `styles/`. `styles/manifest.json` lists sources in cascade order;
the build concatenates them into `styles.css`. Preserve that order and the
source boundary whitespace. See the [stylesheet source guide](styles/README.md).

The JavaScript entrypoint bundles to `main.js`. Plugin installation uses
`main.js`, `manifest.json`, and `styles.css`.
