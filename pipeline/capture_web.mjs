#!/usr/bin/env node
/**
 * Reusable real-web screenshot & text-anchor capture script for Motion pipeline.
 * Captures 2x Retina screenshots of real websites/news/docs (dismissing cookie banners)
 * and measures exact percentage bounding boxes of key phrases on the live DOM so
 * HyperFrames can 2.5D zoom, radial-blur, and highlight real webpage sentences accurately.
 *
 * Usage:
 *   node pipeline/capture_web.mjs <capture-plan.json> <output_dir>
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const pup = require(path.resolve(path.dirname(new URL(import.meta.url).pathname), "../studio/node_modules/puppeteer-core"));

const planPath = process.argv[2];
const outDir = process.argv[3];
if (!planPath || !outDir) {
  console.error("Usage: node pipeline/capture_web.mjs <capture-plan.json> <output_dir>");
  process.exit(1);
}

const plan = JSON.parse(fs.readFileSync(planPath, "utf-8"));
fs.mkdirSync(outDir, { recursive: true });

// Locate local Chrome/headless-shell cleanly
function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    path.join(os.homedir(), ".cache/puppeteer/chrome-headless-shell/mac_arm-142.0.7444.162/chrome-headless-shell-mac-arm64/chrome-headless-shell"),
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].filter(Boolean);
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error("No local Chrome or chrome-headless-shell found");
}

const proxyUrl = process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || "http://127.0.0.1:7897";

const browser = await pup.launch({
  executablePath: findChrome(),
  args: ["--no-sandbox", `--proxy-server=${proxyUrl}`],
});

const manifest = {};

for (const job of plan.jobs || []) {
  const page = await browser.newPage();
  const vw = job.width || 1440;
  const vh = job.height || 900;
  await page.setViewport({ width: vw, height: vh, deviceScaleFactor: 2 });
  await page.setUserAgent(
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36"
  );

  console.log(`[capture_web] Opening ${job.url}`);
  await page.goto(job.url, { waitUntil: "networkidle2", timeout: 30000 });
  await new Promise((r) => setTimeout(r, job.waitMs || 1600));

  // Dismiss common cookie banners so screenshots are clean
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll("button"));
    for (const b of btns) {
      const t = (b.innerText || "").trim().toLowerCase();
      if (t === "accept all" || t === "reject non-essential" || t === "accept" || t === "got it") {
        b.click();
        break;
      }
    }
    // Also hide fixed cookie banners if still present
    for (const el of document.querySelectorAll('[class*="cookie" i], [id*="cookie" i], [aria-label*="cookie" i]')) {
      const style = window.getComputedStyle(el);
      if (style.position === "fixed" || style.position === "sticky") {
        el.style.display = "none";
      }
    }
  });
  await new Promise((r) => setTimeout(r, 600));

  for (const shot of job.shots || []) {
    if (shot.headingMatch) {
      await page.evaluate((match, offsetY) => {
        const hs = Array.from(document.querySelectorAll("h1,h2,h3,h4"));
        const target = hs.find((el) => (el.innerText || "").trim().toLowerCase().includes(match.toLowerCase()));
        if (target) {
          const y = Math.max(0, target.getBoundingClientRect().top + window.scrollY + (offsetY || -80));
          window.scrollTo(0, y);
        }
      }, shot.headingMatch, shot.offsetY ?? -80);
    } else if (typeof shot.scrollY === "number") {
      await page.evaluate((y) => window.scrollTo(0, y), shot.scrollY);
    }
    await new Promise((r) => setTimeout(r, 700));

    // Measure exact viewport-percentage boxes of target phrases visible on screen
    const highlights = {};
    for (const hl of shot.highlights || []) {
      const box = await page.evaluate((phrase, vwArg, vhArg) => {
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let node;
        const lowerPhrase = phrase.toLowerCase();
        while ((node = walker.nextNode())) {
          const txt = node.nodeValue || "";
          const idx = txt.toLowerCase().indexOf(lowerPhrase);
          if (idx !== -1) {
            const range = document.createRange();
            range.setStart(node, idx);
            range.setEnd(node, idx + phrase.length);
            const rect = range.getBoundingClientRect();
            if (rect.width > 4 && rect.height > 4 && rect.top >= 0 && rect.bottom <= vhArg) {
              return {
                x: Number(((rect.left / vwArg) * 100).toFixed(2)),
                y: Number(((rect.top / vhArg) * 100).toFixed(2)),
                w: Number(((rect.width / vwArg) * 100).toFixed(2)),
                h: Number(((rect.height / vhArg) * 100).toFixed(2)),
              };
            }
          }
        }
        return null;
      }, hl.phrase, vw, vh);
      if (box) highlights[hl.id] = { phrase: hl.phrase, ...box };
    }

    const outFile = path.join(outDir, shot.file);
    await page.screenshot({ path: outFile });
    manifest[shot.id] = {
      file: shot.file,
      url: page.url(),
      title: await page.title(),
      width: vw,
      height: vh,
      highlights,
    };
    console.log(`[capture_web] Saved ${shot.file} (${Object.keys(highlights).length} measured DOM highlights)`);
  }
  await page.close();
}

await browser.close();
fs.writeFileSync(path.join(outDir, "capture-manifest.json"), JSON.stringify(manifest, null, 2) + "\n", "utf-8");
console.log(`[capture_web] Wrote manifest -> ${path.join(outDir, "capture-manifest.json")}`);
