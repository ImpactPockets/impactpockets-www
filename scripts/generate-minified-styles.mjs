import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { minify } from "csso";
import { scopePageStyles } from "./scope-page-styles.mjs";
import { optimizeScopedStyles } from "./optimize-scoped-styles.mjs";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outputDirectory = resolve(projectRoot, "src/generated");
const stylesheets = [
  ["public/css/styles.css", "styles.min.css"],
  ["public/css/worker-overrides.css", "worker-overrides.min.css"]
];

await mkdir(outputDirectory, { recursive: true });

for (const [sourcePath, outputName] of stylesheets) {
  const source = await readFile(resolve(projectRoot, sourcePath), "utf8");
  const optimized = minify(source, { restructure: false }).css;
  await writeFile(resolve(outputDirectory, outputName), `${optimized}\n`, "utf8");
  console.log(`Minified ${sourcePath} to src/generated/${outputName}.`);
}

const fullStyles = (await Promise.all(stylesheets.map(async ([source]) =>
  readFile(resolve(projectRoot, source), "utf8")
))).join("\n");
const pages = await readdir(resolve(projectRoot, "src/pages"));
const scoped = {};
const layout = await readFile(resolve(projectRoot, "src/layouts/LegacyDocument.astro"), "utf8");
const browserScripts = await readdir(resolve(projectRoot, "public/js"));
const runtimeSources = (await Promise.all(browserScripts.filter((name) => name.endsWith(".js")).map((name) =>
  readFile(resolve(projectRoot, "public/js", name), "utf8")
))).join("\n");
for (const page of pages.filter((name) => name.endsWith(".astro"))) {
  const source = await readFile(resolve(projectRoot, "src/pages", page), "utf8");
  const archetype = /pageArchetype="([^"]+)"/.exec(source)?.[1];
  if (archetype) {
    const markupImport = /import source from "([^"?]+)\?raw"/.exec(source)?.[1];
    if (!markupImport) throw new Error(`Missing static markup input for ${page}`);
    const markup = await readFile(resolve(projectRoot, "src/pages", markupImport), "utf8");
    const pageStyles = scopePageStyles(fullStyles, archetype, [source, markup, layout, runtimeSources].join("\n"));
    scoped[archetype] = optimizeScopedStyles(pageStyles);
  }
}
await writeFile(resolve(outputDirectory, "styles-by-archetype.json"), `${JSON.stringify(scoped)}\n`);
console.log("Generated page-scoped styles with redundant legacy declarations consolidated.");
