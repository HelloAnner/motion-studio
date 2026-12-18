#!/usr/bin/env node
/**
 * Render Product Launch PV deterministically via HyperFrames (v4):
 *   - --snapshot-only: captures representative keyframes per scene + tiles snapshots_sheet.jpg
 *   - --check-transitions: captures 3 mid-frames around every scene boundary + auto-tiles transitions_sheet.jpg
 *     so unmotivated transitions or double-text overlaps are caught BEFORE full render!
 *   - Full master encode reproduces exact Wufan high-clarity specs + chapter bookmarks, never overwrites old versions.
 */

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SKILL_DIR = path.resolve(__dirname, "..");
const MOTION_ROOT = path.resolve(SKILL_DIR, "..", "..", "..");
const STUDIO_DIR = path.join(MOTION_ROOT, "studio");
const HF_BIN = path.join(STUDIO_DIR, "node_modules", ".bin", "hyperframes");

function parseArgs(argv) {
  const opts = { dir: "", snapshotOnly: false, checkTransitions: false, version: "v1", outName: "" };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--") && !opts.dir) opts.dir = a;
    else if (a === "--snapshot-only") opts.snapshotOnly = true;
    else if (a === "--check-transitions") opts.checkTransitions = true;
    else if (a === "--version") opts.version = argv[++i] || "v1";
    else if (a === "--name") opts.outName = argv[++i] || "";
  }
  if (!opts.dir) {
    console.error("Usage: node render_pv_master.mjs <episode_dir> [--snapshot-only] [--check-transitions] [--version v1] [--name custom]");
    process.exit(1);
  }
  return opts;
}

function runOrDie(cmd, args, cwd) {
  console.log(`[run] ${cmd} ${args.join(" ")}`);
  const r = spawnSync(cmd, args, { cwd, stdio: "inherit" });
  if (r.status !== 0) {
    console.error(`[ERROR] Command failed with status ${r.status}: ${cmd}`);
    process.exit(r.status || 1);
  }
}

function tileFramesToSheet(dirPath, outFile, cols = 3) {
  const files = fs.readdirSync(dirPath).filter((f) => /^frame-.*\.png$/i.test(f)).sort();
  if (!files.length) return null;
  const rows = Math.ceil(files.length / cols);
  // Write ffmpeg concat list so arbitrarily named frame-XX-at-YYs.png files tile cleanly
  const listPath = path.join(dirPath, "_tile_list.txt");
  const lines = files.map((f) => `file '${path.join(dirPath, f).replace(/'/g, "'\\''")}'`);
  fs.writeFileSync(listPath, lines.join("\n") + "\n", "utf-8");
  const r = spawnSync(
    "ffmpeg",
    ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", listPath, "-vf", `scale=480:270,tile=${cols}x${rows}`, "-frames:v", "1", "-q:v", "3", outFile],
    { stdio: "inherit" }
  );
  fs.rmSync(listPath, { force: true });
  return r.status === 0 ? outFile : null;
}

function formatHms(sec) {
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${String(m).padStart(2, "0")}:${s.toFixed(1).padStart(4, "0")}`;
}

function buildFfmetadata(beatSheet) {
  const lines = [
    ";FFMETADATA1",
    `title=${(beatSheet.meta.title || "Product Launch PV").replace(/[=;#\\\n]/g, " ")}`,
    "",
  ];
  for (const sc of beatSheet.scenes) {
    const startMs = Math.round(Number(sc.startSec) * 1000);
    const endMs = Math.round(Number(sc.endSec) * 1000);
    const ch = String(sc.chapter || sc.id).replace(/[=;#\\\n]/g, " ");
    lines.push("[CHAPTER]");
    lines.push("TIMEBASE=1/1000");
    lines.push(`START=${startMs}`);
    lines.push(`END=${endMs}`);
    lines.push(`title=${ch}`);
    lines.push("");
  }
  return lines.join("\n");
}

function safeFileName(str) {
  return String(str).replace(/[\\/:*?"<>|]/g, "").replace(/\s+/g, "_").slice(0, 60);
}

const opts = parseArgs(process.argv.slice(2));
const epDir = path.resolve(opts.dir);
const prodDir = path.join(epDir, "03-制作");
const bundleDir = path.join(prodDir, "hyperframes");
const reviewDir = path.join(prodDir, "review");
const deliverDir = path.join(epDir, "04-交付");

if (!fs.existsSync(path.join(bundleDir, "index.html"))) {
  console.error(`Missing bundle: ${bundleDir}/index.html — run build_pv_bundle.mjs first.`);
  process.exit(1);
}
if (!fs.existsSync(HF_BIN)) {
  console.error(`HyperFrames binary not found at ${HF_BIN}`);
  process.exit(1);
}

const beatSheet = JSON.parse(fs.readFileSync(path.join(prodDir, "beat-sheet.json"), "utf-8"));
fs.mkdirSync(reviewDir, { recursive: true });
fs.mkdirSync(deliverDir, { recursive: true });

if (opts.snapshotOnly || opts.checkTransitions) {
  if (opts.snapshotOnly) {
    const times = [];
    for (const sc of beatSheet.scenes) {
      const dur = Number(sc.endSec) - Number(sc.startSec);
      const t1 = Number(sc.startSec) + Math.min(dur * 0.35, 1.8);
      const t2 = Number(sc.startSec) + Math.max(dur * 0.78, dur - 0.7);
      times.push(t1.toFixed(2));
      if (dur >= 3.0) times.push(t2.toFixed(2));
    }
    const snapOut = path.join(reviewDir, "snapshots");
    fs.rmSync(snapOut, { recursive: true, force: true });
    fs.mkdirSync(snapOut, { recursive: true });
    runOrDie(HF_BIN, ["snapshot", bundleDir, "--at", times.join(","), "-o", snapOut], STUDIO_DIR);
    const tiled = tileFramesToSheet(snapOut, path.join(snapOut, "snapshots_sheet.jpg"), 4);
    console.log(`[render_pv_master v4] Keyframe snapshots -> ${snapOut} (tiled: ${tiled || "N/A"})`);
  }
  if (opts.checkTransitions) {
    const tTimes = [];
    for (let i = 1; i < beatSheet.scenes.length; i++) {
      const s0 = Number(beatSheet.scenes[i].startSec);
      tTimes.push(Math.max(0.05, s0 - 0.06).toFixed(2), (s0 + 0.02).toFixed(2), (s0 + 0.14).toFixed(2));
    }
    const transOut = path.join(reviewDir, "transitions");
    fs.rmSync(transOut, { recursive: true, force: true });
    fs.mkdirSync(transOut, { recursive: true });
    if (tTimes.length) {
      runOrDie(HF_BIN, ["snapshot", bundleDir, "--at", tTimes.join(","), "-o", transOut], STUDIO_DIR);
      const tiled = tileFramesToSheet(transOut, path.join(transOut, "transitions_sheet.jpg"), 3);
      console.log(`[render_pv_master v4] Transition mid-frame contact sheet -> ${tiled || transOut}`);
    }
  }
  process.exit(0);
}

const rawRenderMp4 = path.join(prodDir, "hyperframes-raw.mp4");
runOrDie(HF_BIN, ["render", bundleDir, "-o", rawRenderMp4], STUDIO_DIR);

const ffmetaPath = path.join(prodDir, "chapters.ffmetadata");
fs.writeFileSync(ffmetaPath, buildFfmetadata(beatSheet), "utf-8");

const chaptersTxt = beatSheet.scenes
  .map((sc, i) => `${String(i + 1).padStart(2, "0")}. ${formatHms(Number(sc.startSec))} - ${formatHms(Number(sc.endSec))}  ${sc.chapter}`)
  .join("\n");
fs.writeFileSync(path.join(deliverDir, "chapters.txt"), chaptersTxt + "\n", "utf-8");

const baseName = safeFileName(opts.outName || beatSheet.meta.title || path.basename(epDir));
let finalMp4 = path.join(deliverDir, `${baseName}_${opts.version}.mp4`);
if (fs.existsSync(finalMp4)) {
  const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 12);
  finalMp4 = path.join(deliverDir, `${baseName}_${opts.version}_${stamp}.mp4`);
}

const masterAudio = path.join(prodDir, "audio", "master-audio.wav");
const fps = String(beatSheet.meta.fps || 30);
const gop = String(Number(fps) * 2);

const ffArgs = ["-y", "-i", rawRenderMp4, "-i", ffmetaPath];
if (fs.existsSync(masterAudio)) {
  ffArgs.push("-i", masterAudio, "-map", "0:v:0", "-map", "2:a:0", "-map_metadata", "1", "-map_chapters", "1");
} else {
  ffArgs.push("-map", "0:v:0", "-map", "0:a?", "-map_metadata", "1", "-map_chapters", "1");
}

ffArgs.push(
  "-r", fps,
  "-c:v", "libx264",
  "-profile:v", "high",
  "-pix_fmt", "yuv420p",
  "-preset", "veryfast",
  "-crf", "14.5",
  "-g", gop,
  "-keyint_min", "15",
  "-x264-params", "aq-mode=3:aq-strength=0.88:bframes=3:ref=1",
  "-c:a", "aac",
  "-b:a", "320k",
  "-ar", "48000",
  "-ac", "2",
  "-movflags", "+faststart",
  "-shortest",
  finalMp4
);

runOrDie("ffmpeg", ffArgs, epDir);
console.log(JSON.stringify({ ok: true, masterMp4: finalMp4, chaptersTxt: path.join(deliverDir, "chapters.txt") }, null, 2));
