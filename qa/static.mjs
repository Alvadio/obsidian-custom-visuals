import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkStyles } from "../build-styles.mjs";

const PLUGIN_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function runStaticChecks(record) {
  const check = (category, name, condition, detail = "") => record(condition ? "PASS" : "FAIL", category, name, detail);
  const warn = (category, name, detail = "") => record("WARN", category, name, detail);
  try {
    checkStyles();
    check("Static", "Generated styles.css matches ordered sources", true);
  } catch (error) {
    check("Static", "Generated styles.css matches ordered sources", false, error.message);
    throw error;
  }
  const sourceFiles = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === "node_modules" || entry.name === "tests") return [];
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? sourceFiles(file) : /\.tsx?$/.test(entry.name) ? [file] : [];
  });
  const allSources = sourceFiles(PLUGIN_DIR).map((file) => readFileSync(file, "utf8")).join("\n");
  const themeTs = readFileSync(path.join(PLUGIN_DIR, "styling", "theme.ts"), "utf8");
  const iconsTs = readFileSync(path.join(PLUGIN_DIR, "sidebar", "icons.ts"), "utf8");
  const sidebarTs = sourceFiles(path.join(PLUGIN_DIR, "sidebar")).map((file) => readFileSync(file, "utf8")).join("\n");
  const catalogTs = readFileSync(path.join(PLUGIN_DIR, "presets", "catalog.ts"), "utf8");
  const pluginCss = readFileSync(path.join(PLUGIN_DIR, "styles.css"), "utf8");
  const manifest = JSON.parse(readFileSync(path.join(PLUGIN_DIR, "manifest.json"), "utf8"));
  const pkg = JSON.parse(readFileSync(path.join(PLUGIN_DIR, "package.json"), "utf8"));
  const versions = JSON.parse(readFileSync(path.join(PLUGIN_DIR, "versions.json"), "utf8"));

  // 1. Balanced braces in plugin CSS
  const open = (pluginCss.match(/\{/g) || []).length;
  const close = (pluginCss.match(/\}/g) || []).length;
  check("Static", "plugin/styles.css balanced braces", open === close, `${open} open / ${close} close`);

  // 2. Version sync
  check(
    "Static",
    "Version consistency (manifest, package, versions)",
    manifest.version === pkg.version && versions[manifest.version] === manifest.minAppVersion,
    `manifest=${manifest.version}, package=${pkg.version}, versions[${manifest.version}]=${versions[manifest.version]}`
  );

  // 3. Release artifacts are available without requiring an Obsidian vault
  for (const file of ["main.js", "manifest.json", "styles.css"]) {
    check("Static", `Release plugin has ${file}`, existsSync(path.join(PLUGIN_DIR, file)));
  }

  // 4. Token sync between PRESET_VARIABLES and plugin/styles.css
  const presetVarBlock = themeTs.match(/const PRESET_VARIABLES[\s\S]*?\];/);
  check("Static", "PRESET_VARIABLES parsed", Boolean(presetVarBlock));
  if (presetVarBlock) {
    const tokens = [...presetVarBlock[0].matchAll(/\["[^"]+",\s*"([^"]+)"/g)].map((m) => m[1]);
    const previewBlock = pluginCss.match(/\.cv-panel-preset-preview\s*\{[\s\S]*?\}/)?.[0] ?? "";
    for (const token of tokens) {
      check("Static", `styles.css uses --override-${token}`, pluginCss.includes(`--override-${token}`));
      if (pluginCss.includes(`--theme-${token}:`) && !previewBlock.includes(`--theme-${token}: initial`)) {
        warn("Static", `.cv-panel-preset-preview missing --theme-${token}: initial`);
      }
    }
  }

  // 5. No duplicate HTML title tooltips on controls
  const tsxTitleMatches = [...allSources.matchAll(/\btitle\s*=/g)];
  const tsAttrTitleMatches = [...allSources.matchAll(/attr:\s*\{[^}]*\btitle\s*:/g)];
  const tsPropTitleMatches = [...allSources.matchAll(/\.\s*title\s*=/g)];
  check(
    "Static",
    "No HTML title tooltip attributes in plugin TypeScript sources",
    tsxTitleMatches.length === 0 && tsAttrTitleMatches.length === 0 && tsPropTitleMatches.length === 0,
    `tsx=${tsxTitleMatches.length}, attr=${tsAttrTitleMatches.length}, prop=${tsPropTitleMatches.length}`
  );

  // 6. SIDEBAR_SETTING_ICONS covers every sidebar control label without custom icon
  const iconsBlock = iconsTs.match(/const SIDEBAR_SETTING_ICONS:[\s\S]*?\};/)?.[0] ?? "";
  const iconKeys = new Set([
    ...[...iconsBlock.matchAll(/^\s*"([^"]+)":/gm)].map((m) => m[1]),
    ...[...iconsBlock.matchAll(/^\s*([A-Za-z0-9_]+):/gm)].map((m) => m[1]),
  ]);
  const controlLabels = new Set();
  for (const m of sidebarTs.matchAll(/\badd(?:ColorItem|SelectRow|SegmentedRow)\(\s*[^,]+,\s*"([^"]+)"/g)) {
    controlLabels.add(m[1]);
  }
  for (const m of sidebarTs.matchAll(/\baddToggleRow\(([^;]+)\);/g)) {
    const labelMatch = m[1].match(/^[^,]+,\s*"([^"]+)"/);
    if (!labelMatch) continue;
    const isFullCard = /,\s*true\s*$/.test(m[1].trim());
    if (!isFullCard) controlLabels.add(labelMatch[1]);
  }
  for (const m of sidebarTs.matchAll(/\bcreateControlGroup\([^,]+,\s*"[^"]+",\s*\{\s*name:\s*"([^"]+)"/g)) {
    controlLabels.add(m[1]);
  }
  const missingIcons = [];
  for (const m of sidebarTs.matchAll(/\baddSliderRow\(([^;]+)\);/g)) {
    const labelMatch = m[1].match(/^[^,]+,\s*"([^"]+)"/);
    if (!labelMatch) continue;
    const hasCustomIcon = m[1].includes("createElement(");
    if (!hasCustomIcon && !iconKeys.has(labelMatch[1])) missingIcons.push(labelMatch[1]);
  }
  for (const label of controlLabels) {
    if (!iconKeys.has(label)) missingIcons.push(label);
  }
  check("Static", "All sidebar controls have icons", missingIcons.length === 0, missingIcons.join(", "));

  // 7. No stray console.log calls
  const consoleLogs = (allSources.match(/\bconsole\.log\(/g) || []).length;
  check("Static", "No stray console.log calls", consoleLogs === 0, `found ${consoleLogs}`);

  // 8. Weight labels have no parenthetical numbers
  check("Static", "Plugin Weight labels omit (400)-(700)", !/"Normal \(400\)"/.test(allSources));

  // 9. Upgrade-safe plugin ID and built-in preset IDs
  check("Static", 'manifest.id remains "custom-visuals"', manifest.id === "custom-visuals", manifest.id);
  const requiredPresetIds = [
    "cv-dark-none",
    "cv-dark-dracula",
    "cv-dark-noir",
    "cv-dark-nordic",
    "cv-dark-cyber",
    "cv-light-none",
    "cv-light-dracula",
    "cv-light-editorial",
    "cv-light-nordic",
    "cv-light-warm",
  ];
  const missingPresetIds = requiredPresetIds.filter((id) => !catalogTs.includes(`"${id}":`) && !catalogTs.includes(`'${id}':`));
  check("Static", "All built-in preset IDs preserved in catalog", missingPresetIds.length === 0, missingPresetIds.join(", "));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const results = [];
  const record = (status, category, name, detail = "") => {
    results.push(status);
    console.log(`[${status}] (${category}) ${name}${detail ? ` — ${detail}` : ""}`);
  };
  try {
    runStaticChecks(record);
  } catch (error) {
    record("FAIL", "Runner", "Static QA could not complete", error.message);
  }
  const count = (status) => results.filter((value) => value === status).length;
  console.log(`\nQA Summary: ${count("PASS")} passed, ${count("WARN")} warnings, ${count("FAIL")} failed`);
  if (count("FAIL")) process.exitCode = 1;
}
