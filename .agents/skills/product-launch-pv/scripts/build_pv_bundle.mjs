#!/usr/bin/env node
/**
 * Package a self-contained offline HyperFrames PV composition into <episode>/03-制作/hyperframes/.
 * Zero CDN dependencies — copies local GSAP, pv-runtime.css, pv-primitives.js, episode scenes.js/css,
 * product-truth.json, beat-sheet.json, master-audio.wav, screens/, brand/, generated/, hero3d/.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SKILL_DIR = path.resolve(__dirname, "..");
const TPL_DIR = path.join(SKILL_DIR, "templates");
const MOTION_ROOT = path.resolve(SKILL_DIR, "..", "..", "..");

const epArg = process.argv[2];
if (!epArg) {
  console.error("Usage: node build_pv_bundle.mjs <episode_dir>");
  process.exit(1);
}

const epDir = path.resolve(epArg);
const rawDir = path.join(epDir, "02-原始素材");
const prodDir = path.join(epDir, "03-制作");
const outDir = path.join(prodDir, "hyperframes");

const beatPath = path.join(prodDir, "beat-sheet.json");
const truthPath = path.join(rawDir, "product-truth.json");
const scenesJsPath = path.join(prodDir, "scenes.js");
const scenesCssPath = path.join(prodDir, "scenes.css");

if (!fs.existsSync(beatPath) || !fs.existsSync(scenesJsPath)) {
  console.error(`Missing beat-sheet.json or scenes.js in ${prodDir}`);
  process.exit(1);
}

const gsapCandidates = [
  path.join(MOTION_ROOT, "studio", "node_modules", "gsap", "dist", "gsap.min.js"),
  path.join(process.cwd(), "studio", "node_modules", "gsap", "dist", "gsap.min.js"),
];
const gsapSrc = gsapCandidates.find((p) => fs.existsSync(p));
if (!gsapSrc) {
  console.error("Cannot locate gsap.min.js in studio/node_modules/gsap/dist/gsap.min.js");
  process.exit(1);
}

const beatSheet = JSON.parse(fs.readFileSync(beatPath, "utf-8"));
const productTruth = fs.existsSync(truthPath) ? JSON.parse(fs.readFileSync(truthPath, "utf-8")) : {};

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

// 1. Copy runtime assets
fs.copyFileSync(gsapSrc, path.join(outDir, "gsap.min.js"));
fs.copyFileSync(path.join(TPL_DIR, "pv-runtime.css"), path.join(outDir, "pv-runtime.css"));
fs.copyFileSync(path.join(TPL_DIR, "pv-primitives.js"), path.join(outDir, "pv-primitives.js"));
fs.copyFileSync(scenesJsPath, path.join(outDir, "scenes.js"));
fs.writeFileSync(
  path.join(outDir, "scenes.css"),
  fs.existsSync(scenesCssPath) ? fs.readFileSync(scenesCssPath, "utf-8") : "/* custom episode styles */\n",
  "utf-8"
);

// 2. Copy bundled variable fonts (NotoSansSC 100-900 + JetBrainsMono) & visual media folders
const skillFontsDir = path.join(SKILL_DIR, "assets", "fonts");
const bundleFontsDir = path.join(outDir, "fonts");
let hasFonts = false;
if (fs.existsSync(skillFontsDir)) {
  fs.cpSync(skillFontsDir, bundleFontsDir, { recursive: true });
  hasFonts = true;
}
const epFontsDir = path.join(rawDir, "fonts");
if (fs.existsSync(epFontsDir)) {
  fs.cpSync(epFontsDir, bundleFontsDir, { recursive: true });
  hasFonts = true;
}

for (const [src, name] of [
  [path.join(rawDir, "screens"), "screens"],
  [path.join(rawDir, "brand"), "brand"],
  [path.join(rawDir, "hero3d"), "hero3d"],
  [path.join(prodDir, "generated"), "generated"],
]) {
  if (fs.existsSync(src)) {
    fs.cpSync(src, path.join(outDir, name), { recursive: true });
  }
}

// 3. Copy master audio if built
const audioSrc = path.join(prodDir, "audio", "master-audio.wav");
const hasAudio = fs.existsSync(audioSrc);
if (hasAudio) {
  fs.copyFileSync(audioSrc, path.join(outDir, "master-audio.wav"));
}

const durationSec = Number(beatSheet.meta.durationSec).toFixed(3);
const fps = Number(beatSheet.meta.fps || 30);
const width = Number(beatSheet.meta.width || 1920);
const height = Number(beatSheet.meta.height || 1080);

const audioTag = hasAudio
  ? `<audio id="master-audio" src="./master-audio.wav" data-start="0" data-duration="${durationSec}" data-volume="1"></audio>`
  : "";

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=${width}, initial-scale=1.0" />
  <title>${beatSheet.meta.title || "Product Launch PV"}</title>
  <link rel="stylesheet" href="./pv-runtime.css" />
  <link rel="stylesheet" href="./scenes.css" />
  <style>:root { --stage-w: ${width}px; --stage-h: ${height}px; }</style>
  <script src="./gsap.min.js"></script>
</head>
<body>
  <div id="stage-root" data-composition-id="root" data-start="0" data-duration="${durationSec}" data-width="${width}" data-height="${height}" data-fps="${fps}">
    ${audioTag}
    <div id="scenes-mount"></div>
    <div id="pv-fx-overlay"></div>
    <div class="pv-grain"></div>
  </div>
  <script>
    window.__PV_BEAT_SHEET = ${JSON.stringify(beatSheet)};
    window.__PV_PRODUCT_TRUTH = ${JSON.stringify(productTruth)};
  </script>
  <script src="./pv-primitives.js"></script>
  <script src="./scenes.js"></script>
  <script>
    window.PVPrimitives.bootPVComposition(
      window.__PV_BEAT_SHEET,
      window.__PV_PRODUCT_TRUTH,
      window.PV_SCENES || {}
    );
  </script>
</body>
</html>
`;

fs.writeFileSync(path.join(outDir, "index.html"), html, "utf-8");
console.log(
  JSON.stringify(
    {
      ok: true,
      bundleDir: outDir,
      durationSec: Number(durationSec),
      fps,
      width,
      height,
      scenes: beatSheet.scenes.length,
      hasAudio,
      hasFonts,
    },
    null,
    2
  )
);
