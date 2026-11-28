import { readFile } from "node:fs/promises";
import { dirname } from "node:path";

// Custom Visuals renders local controls. Its React DOM renderer has no reason
// to create or load scripts. Remove those paths from the bundled dependency.
const disabledScript = '(() => { throw new Error("Script resources are disabled in Custom Visuals."); })()';

function replaceExpected(source, pattern, replacement, count, path) {
  if ([...source.matchAll(pattern)].length !== count) {
    throw new Error(`React DOM changed in ${path}. Review its script resource paths before building.`);
  }
  return source.replace(pattern, replacement);
}

export const disableReactScriptResources = {
  name: "disable-react-script-resources",
  setup(build) {
    build.onLoad({
      filter: /[\\/]react-dom[\\/]cjs[\\/]react-dom-client\.(production|development)\.js$/,
    }, async ({ path }) => {
      let contents = await readFile(path, "utf8");

      // Block script and module preinit, along with hoisted script resources.
      contents = replaceExpected(contents, /\b\w+\.createElement\("script"\)/g, disabledScript, 3, path);
      // Remove the parser-created element used for non-hoisted scripts.
      contents = replaceExpected(contents, /\b\w+\.innerHTML = "<script>\\x3c\/script>";/g, `${disabledScript};`, 1, path);
      // Reject script host elements before any DOM or SVG element is created.
      contents = replaceExpected(
        contents,
        /function createFiberFromTypeAndProps\(\s*type,[^)]*\) \{/g,
        (declaration) => `${declaration}
          if (typeof type === "string" && type.toLowerCase() === "script") ${disabledScript};
        `,
        1,
        path,
      );

      return { contents, loader: "js", resolveDir: dirname(path) };
    });
  },
};
