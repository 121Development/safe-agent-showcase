// Lets Node load Vite-style `?raw` imports (the prompts) as text, so the evaluation runner can run
// the exact pipeline code the site runs (handover rule 6). Used with: node --import ./eval/raw-hooks.mjs
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.endsWith("?raw")) {
      const url = new URL(specifier, context.parentURL);
      return { url: url.href, shortCircuit: true };
    }
    return next(specifier, context);
  },
  load(url, context, next) {
    if (url.endsWith("?raw")) {
      const text = readFileSync(fileURLToPath(url.slice(0, -4)), "utf8");
      return { format: "module", source: `export default ${JSON.stringify(text)};`, shortCircuit: true };
    }
    return next(url, context);
  },
});
