# Development

This workspace keeps the plugin under `plugin/` and an Obsidian test vault under
`test-vault/`. The published `Alvadio/obsidian-custom-visuals` source repository
places the contents of `plugin/` at its root. QA tools and tests are self-contained
under `plugin/qa/` and `plugin/tests/` so both layouts work.

`plugin/README.md` is copied to the published repository and displayed in
Obsidian. Keep it focused on users and minimal build/test commands. Contributor
architecture, CI, and QA recovery notes belong in this workspace document.

## Commands

Run these commands from `plugin/` here, or from the repository root in the
published source layout. CI uses Node.js 26.

```sh
npm ci
npm run dev           # watch TypeScript and CSS
npm run build         # type-check and regenerate main.js and styles.css
npm run build:styles  # assemble CSS without rebuilding JavaScript
npm run check:styles  # read-only stylesheet freshness check
npm test              # plugin, stylesheet, UI callback, and QA-runner tests
npm run test:compat   # conservative check against the published pre-1.8 API
npx playwright install chromium # install the real-browser test dependency once
npm run test:browser  # real React controls: keyboard, focus, pointer, slider commits
npm run qa:static     # offline source and release-artifact checks
npm run qa            # live Obsidian, lifecycle, and upgrade checks
```

## Continuous integration

[CI](.github/workflows/ci.yml) runs on pushes and pull requests, and can also be
started manually. It locates `plugin/package.json` in this workspace or
`package.json` in the published repository. Installation, npm caching, tests,
and artifact checks all use that directory.

When publishing source, copy the contents of `plugin/` to the release repository
root, including `qa/` and `tests/`, and copy `.github/workflows/ci.yml` to its
`.github/workflows/ci.yml`. CI runs a clean install, production build, all tests,
and static QA. It fails if rebuilding changes committed `main.js` or
`styles.css`; commit regenerated files with their sources. Live Obsidian QA
remains a manual check before merging or releasing.

CI also runs the legacy API check and Chromium interaction tests. Browser tests
bundle production `ui/controls.tsx` with real React and Base UI, load production
CSS, and substitute only Obsidian's icon API. They exercise Tab/Shift-Tab order,
visible focus, select selection/dismissal, switch activation, slider bounds,
reset, and drag/commit behavior. Controlled and uncontrolled selects and switches
are covered, including the Edit preset card's markup and focus styling.
Failure screenshots and traces are written to
`test-results/`. See the [Playwright input documentation](https://playwright.dev/docs/input).

The manifest supports Obsidian 1.8.0. Its exact API package was never published
to npm, so `test:compat` uses 1.7.2, the preceding published definitions, as a
conservative API check. This checks production TypeScript without substituting
new API declarations. It does not establish compatibility with the 1.8 runtime,
its Electron version, or its CSS support. An actual 1.8 smoke test remains a
release requirement; the current live suite requires a host with CLI eval and
DevTools protocol commands.

## Live QA

Open the supplied `test-vault` in Obsidian, then run `npm run qa` from the plugin
source directory. The runner finds the test vault inside that directory or
beside it. Set `CV_QA_VAULT_DIR` to an absolute vault path for another location;
its Obsidian vault name must be `test-vault`. The test plugin installation must
expose this checkout's `main.js`, `manifest.json`, and `styles.css`; the local
vault uses symlinks. The vault and local `.obsidian` state are not distributable
plugin files.

Before changing settings, QA verifies that `eval` is available, the selected
vault is `test-vault`, and Custom Visuals is installed. Failed preflight leaves
settings untouched. Each CLI call has a 30-second timeout; `CV_QA_TIMEOUT_MS`
accepts a positive integer override. Failures produce a summary and nonzero exit.

Live QA records Obsidian, Electron, and OS versions. Interaction checks send real
keyboard and pointer input through `dev:cdp`; keep the test-vault window available
and avoid interacting with Obsidian during the run. These checks supplement
controller checks with real dropdown, slider, and preset-dialog workflows.
Separate Settings renderers use Electron's awaited
[debugger API](https://www.electronjs.org/docs/latest/api/debugger), accessed
through the host's `@electron/remote`, so protocol errors propagate immediately.
QA detaches only debugger connections it owns. Import/export tests
substitute the OS file picker and download destination while running the real
settings handlers and JSON processing. Temporary browser API substitutions are
restored during session cleanup, including after cancellation. Cleanup also
closes Settings, restores the starting color mode, and drains queued saves
before restoring the settings-file snapshot. Cleanup failures are reported
separately without replacing the original interaction failure.

Each session owns a unique temporary settings backup and an exclusive
`data.json.qa-lock` beside test plugin settings. Overlapping sessions are
rejected. Settings are restored before cleanup reload, including after failures
and timeouts. Failed restoration retains the backup and lock and reports their
paths. Remove a retained lock only after confirming no session is running and
restoring settings from its backup.

Ctrl-C (`SIGINT`) and `SIGTERM` stop in-flight CLI calls, restore settings, and
finish cleanup reload before releasing the lock. Repeated signals do not skip
cleanup. Interrupted runs exit with status 130 or 143 respectively. Signal
listeners are removed when the session ends.

## Source organization

Paths below are relative to the plugin source directory:

- `main.ts` registers Obsidian integrations and cleanup and retains callable
  methods as delegates. `controller.ts` coordinates state, styling, saves, and
  panel refreshes.
  Compatibility delegates derive their argument types from the controller; keep
  them for existing callers. The `settings` property forwards to the current
  store value. QA calls service owners directly so new internals need no plugin
  delegate.
- `types.ts` and `defaults.ts` define the model. `presets/` owns catalogs,
  identifiers, patches, import/export, and synchronous preset state.
- `settings/` owns migrations, fonts, the current settings object, serialized
  saves, and the settings tab. Services and UI callbacks read current settings
  so replacement during reset cannot leave stale references.
- `styling/` owns CSS tokens, main-document theme probing, previews, readiness,
  and styling across tracked documents. `editor/` owns fold observers and the
  CodeMirror quote and paragraph indentation extensions.
- `sidebar/` owns views, roots/portals, headers, pickers, builders, and section
  renderers. `modals/` owns preset dialogs. UI imports the controller only as a
  type; state and persistence have no UI dependency.
  `control-portals.ts` keeps portal identity and replacement inside the sidebar;
  control renderers receive a mount callback and a handle for updating their own
  control. Views still unmount controls before removing their DOM hosts.
- `qa/` owns static checks, the live suite, CLI/session handling, and its tests.
  `tests/` owns plugin tests and the runner. Browser/Obsidian substitutes stay
  in test support; live QA checks the real integration.

The entrypoint bundles to one `main.js`. Edit CSS in `styles/`; its ordered
manifest assembles tracked `styles.css`. Preserve manifest order and commit
generated output. See [stylesheet ownership](styles/README.md). Dev mode
watches sources and the manifest, preserves the last successful CSS after errors,
and recovers on edits. Release installation requires only `main.js`,
`manifest.json`, and `styles.css`.
