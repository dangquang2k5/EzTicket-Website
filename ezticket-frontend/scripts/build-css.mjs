import fs from "node:fs";
import path from "node:path";
import { compile, optimize, Polyfills } from "@tailwindcss/node";
import { Scanner } from "@tailwindcss/oxide";

const rootDir = process.cwd();
const inputPath = path.join(rootDir, "src", "app", "tailwind-source.css");
const outputPath = path.join(rootDir, "src", "app", "globals.css");

async function buildCss() {
  const sourceCss = fs.readFileSync(inputPath, "utf8");
  const baseDir = path.dirname(inputPath);

  const compiler = await compile(sourceCss, {
    from: inputPath,
    base: baseDir,
    shouldRewriteUrls: true,
    onDependency: () => {},
    polyfills: Polyfills.All,
  });

  const sources = [
    { base: path.join(rootDir, "src"), pattern: "**/*", negated: false },
  ].concat(compiler.sources);

  const scanner = new Scanner({ sources });
  const candidates = [...scanner.scan()];

  const rawCss = compiler.build(candidates);
  const optimized = optimize(rawCss, { minify: false }).code;

  fs.writeFileSync(outputPath, optimized, "utf8");
  console.log(`[build-css] Compiled ${candidates.length} Tailwind classes -> src/app/globals.css`);
}

buildCss().catch((err) => {
  console.error("[build-css] Failed to compile Tailwind CSS:", err);
  process.exit(1);
});

