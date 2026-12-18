#!/usr/bin/env node
/**
 * Package a self-contained offline HyperFrames composition into <episode>/03-制作/hyperframes/
 * combining:
 *   - Shared studio foundation: studio/theme/warm-paper.css + studio/lib/primitives.js + gsap
 *   - Episode-specific bespoke visuals: <episode>/03-制作/scenes.css + <episode>/03-制作/scenes.js
 *   - Episode timeline & audio: <episode>/03-制作/timeline.json + waveform.json + master-mix.wav
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const episodeArg = process.argv[2];
if (!episodeArg) {
  console.error("Usage: node studio/build_episode.mjs <episode_dir>");
  process.exit(1);
}

const episodeDir = path.resolve(episodeArg);
const prodDir = path.join(episodeDir, "03-制作");
const timelinePath = path.join(prodDir, "timeline.json");
const waveformPath = path.join(prodDir, "audio", "waveform.json");
const scenesCssPath = path.join(prodDir, "scenes.css");
const scenesJsPath = path.join(prodDir, "scenes.js");
const outDir = path.join(prodDir, "hyperframes");

if (!fs.existsSync(scenesJsPath)) {
  console.error(`Missing episode bespoke scenes script: ${scenesJsPath}`);
  process.exit(1);
}

const timeline = JSON.parse(fs.readFileSync(timelinePath, "utf-8"));
const waveform = JSON.parse(fs.readFileSync(waveformPath, "utf-8"));

fs.mkdirSync(outDir, { recursive: true });

// 1. Copy shared offline studio base
fs.copyFileSync(path.join(__dirname, "node_modules", "gsap", "dist", "gsap.min.js"), path.join(outDir, "gsap.min.js"));
fs.copyFileSync(path.join(__dirname, "theme", "warm-paper.css"), path.join(outDir, "warm-paper.css"));
fs.copyFileSync(path.join(__dirname, "lib", "primitives.js"), path.join(outDir, "primitives.js"));

// 2. Copy episode's own bespoke scenes CSS & JS
if (fs.existsSync(scenesCssPath)) {
  fs.copyFileSync(scenesCssPath, path.join(outDir, "scenes.css"));
} else {
  fs.writeFileSync(path.join(outDir, "scenes.css"), "/* episode scenes css */\n", "utf-8");
}
fs.copyFileSync(scenesJsPath, path.join(outDir, "scenes.js"));

// 3. Copy episode screens, generated illustrations, and edited A-roll video if present
const screensDir = path.join(episodeDir, "02-原始素材", "screens");
if (fs.existsSync(screensDir)) {
  fs.cpSync(screensDir, path.join(outDir, "screens"), { recursive: true });
}
const genDir = path.join(prodDir, "generated");
if (fs.existsSync(genDir)) {
  fs.cpSync(genDir, path.join(outDir, "generated"), { recursive: true });
}
const arollVideoSrc = path.join(prodDir, "video", "edited-aroll.mp4");
const hasArollVideo = fs.existsSync(arollVideoSrc);
if (hasArollVideo) {
  fs.copyFileSync(arollVideoSrc, path.join(outDir, "edited-aroll.mp4"));
}

// 4. Copy mixed audio
const mixAudioSrc = path.join(prodDir, "audio", "master-mix.wav");
const fallbackAudioSrc = path.join(prodDir, "audio", "master-voice.wav");
const audioSrc = fs.existsSync(mixAudioSrc) ? mixAudioSrc : fallbackAudioSrc;
const hasAudio = fs.existsSync(audioSrc);
if (hasAudio) {
  fs.copyFileSync(audioSrc, path.join(outDir, "master-audio.wav"));
}

const durationSec = Number(timeline.durationSec).toFixed(3);
const fps = Number(timeline.fps || 30);
const stageW = Number(timeline.width || 1920);
const stageH = Number(timeline.height || 1080);
const orientation = timeline.orientation || (stageH > stageW ? "portrait" : "landscape");
const audioTag = hasAudio
  ? `<audio id="master-audio" src="./master-audio.wav" data-start="0" data-duration="${durationSec}" data-volume="1"></audio>`
  : "";
const arollLayerHtml = hasArollVideo
  ? `<div id="aroll-layer">
      <div id="aroll-camera">
        <div class="aroll-frame">
          <video id="aroll-video" src="./edited-aroll.mp4" data-start="0" data-duration="${durationSec}" muted playsinline preload="auto"></video>
          <div id="aroll-dim"></div>
          <div id="aroll-focus-box"></div>
        </div>
      </div>
      <div id="aroll-callout"><span class="wc-dot"></span><span id="aroll-callout-text"></span></div>
      <div id="aroll-speed-pill">3× FAST FORWARD</div>
    </div>`
  : "";

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=${stageW}, initial-scale=1.0" />
  <title>${timeline.meta?.title || "Motion Studio Video"}</title>
  <link rel="stylesheet" href="./warm-paper.css" />
  <link rel="stylesheet" href="./scenes.css" />
  <style>:root { --stage-w: ${stageW}px; --stage-h: ${stageH}px; }</style>
  <script src="./gsap.min.js"></script>
</head>
<body>
  <div id="stage-root" data-composition-id="root" data-orientation="${orientation}" data-start="0" data-duration="${durationSec}" data-width="${stageW}" data-height="${stageH}" data-fps="${fps}">
    ${audioTag}
    <svg id="paper-grain" xmlns="http://www.w3.org/2000/svg">
      <filter id="grain-filter">
        <feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="3" stitchTiles="stitch" />
      </filter>
      <rect width="100%" height="100%" filter="url(#grain-filter)" />
    </svg>

    <div id="hud-chapter">
      <span class="dot"></span>
      <span id="hud-chapter-text"></span>
    </div>

    ${arollLayerHtml}
    <div id="scenes-layer"></div>

    <div id="hud-subtitle">
      <span id="hud-subtitle-text"></span>
    </div>

    <div id="hud-progress-track">
      <div id="hud-progress-fill"></div>
    </div>
  </div>

  <script src="./primitives.js"></script>
  <script src="./scenes.js"></script>
  <script>
    const TIMELINE_DATA = ${JSON.stringify(timeline)};
    const WAVEFORM_DATA = ${JSON.stringify(waveform)};
    window.MotionStudio.bootStudio(TIMELINE_DATA, WAVEFORM_DATA, window.EPISODE_SCENES || {});
  </script>
</body>
</html>
`;

fs.writeFileSync(path.join(outDir, "index.html"), html, "utf-8");
console.log(`[build_episode] Built bespoke HyperFrames episode (${durationSec}s @ ${fps}fps) -> ${path.join(outDir, "index.html")}`);
