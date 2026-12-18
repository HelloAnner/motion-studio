#!/usr/bin/env node
/**
 * Extract musical beats & onset timestamps from a real commercial BGM track using HyperFrames `beats`.
 * Usage:
 *   node scripts/extract_beats.mjs <audio_file> [--out beats.json]
 */

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOTION_ROOT = path.resolve(__dirname, "..", "..", "..", "..");
const STUDIO_DIR = path.join(MOTION_ROOT, "studio");
const HF_BIN = path.join(STUDIO_DIR, "node_modules", ".bin", "hyperframes");

const argv = process.argv.slice(2);
let audioPath = "";
let outPath = "";
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith("--") && !audioPath) audioPath = argv[i];
  else if (argv[i] === "--out") outPath = argv[++i] || "";
}

if (!audioPath || !fs.existsSync(audioPath)) {
  console.error("Usage: node extract_beats.mjs <bgm_audio_file> [--out beats.json]");
  process.exit(1);
}

const absAudio = path.resolve(audioPath);
if (outPath) {
  const absOut = path.resolve(outPath);
  fs.mkdirSync(path.dirname(absOut), { recursive: true });
  const r = spawnSync(HF_BIN, ["beats", absAudio, "--json"], {
    cwd: STUDIO_DIR,
    encoding: "utf-8",
    maxBuffer: 20 * 1024 * 1024,
  });
  if (r.status !== 0) {
    if (r.stderr) process.stderr.write(r.stderr);
    process.exit(r.status ?? 1);
  }
  fs.writeFileSync(absOut, r.stdout, "utf-8");
  const parsed = JSON.parse(r.stdout);
  console.log(
    `[extract_beats] Saved ${parsed.beatTimes?.length ?? parsed.count ?? 0} beats (bpm=${parsed.bpm ?? "?"}) -> ${absOut}`
  );
  process.exit(0);
}

const r = spawnSync(HF_BIN, ["beats", absAudio], { cwd: STUDIO_DIR, stdio: "inherit" });
process.exit(r.status ?? 0);
