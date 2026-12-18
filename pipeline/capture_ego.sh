#!/usr/bin/env bash
# Capture real website or logged-in system screenshots via Ego Lite (ego-browser nodejs).
# Usage:
#   pipeline/capture_ego.sh <url> <output_png_abs_path> [wait_ms]
# Note: Requires an active Ego Lite desktop session (e.g. a GUI macOS host with Ego Lite running).

set -euo pipefail

URL="${1:?Usage: pipeline/capture_ego.sh <url> <output_png_abs_path> [wait_ms]}"
OUT_PNG="${2:?Usage: pipeline/capture_ego.sh <url> <output_png_abs_path> [wait_ms]}"
WAIT_MS="${3:-2500}"

mkdir -p "$(dirname "$OUT_PNG")"

ego-browser nodejs <<EOF
const task = await taskSpace("motion-capture");
const page = task.page("p1");
try {
  await page.goto("${URL}", { timeout: 25000 });
  await page.waitForTimeout(${WAIT_MS});
  const title = await page.title();
  const url = await page.url();
  await page.screenshot({ path: "${OUT_PNG}" });
  console.log(JSON.stringify({ ok: true, title, url, path: "${OUT_PNG}" }));
} finally {
  await task.finish({ keep: [] });
}
EOF
