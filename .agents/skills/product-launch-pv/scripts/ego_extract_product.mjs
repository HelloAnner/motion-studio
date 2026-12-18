#!/usr/bin/env node
/**
 * Ego Lite (ego-browser v2.2.1) v4 Deep Logged-In Workspace Asset & Design-Token Extractor.
 *
 * v4 Upgrades:
 *   - Supports `viewport` in capture-plan.json (e.g. { width: 1440, height: 900 }) for crisp 16:10/16:9 workspace framing
 *   - Supports `optional: true` steps (e.g. click demo-login button only when on login screen)
 *   - Supports `skipAuthHandoff: true` on demo-login entry steps (never bypasses real passwords/CAPTCHA)
 *   - Records `kind` ("workspace" | "dialog" | "dashboard" | "login") on each screen in product-truth.json
 *   - Warns explicitly if all captured screens appear to be login forms (v4 forbids login-only proof!)
 */

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

function parseArgs(argv) {
  const mode = argv[0];
  const opts = {
    mode,
    url: "",
    plan: "",
    out: "",
    waitMs: 2500,
    spaceId: null,
    cleanUi: true,
    handoffOnLogin: true,
    quitEgo: false,
    fallbackHyperframes: false,
    remote: "",
    dryRun: false,
  };
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--url") opts.url = argv[++i] || "";
    else if (a === "--plan") opts.plan = argv[++i] || "";
    else if (a === "--out") opts.out = argv[++i] || "";
    else if (a === "--wait-ms") opts.waitMs = Number(argv[++i] || 2500);
    else if (a === "--space-id") opts.spaceId = Number(argv[++i]);
    else if (a === "--no-clean-ui") opts.cleanUi = false;
    else if (a === "--clean-ui") opts.cleanUi = true;
    else if (a === "--no-handoff") opts.handoffOnLogin = false;
    else if (a === "--quit-ego") opts.quitEgo = true;
    else if (a === "--fallback-hyperframes") opts.fallbackHyperframes = true;
    else if (a === "--remote") opts.remote = argv[++i] || "";
    else if (a === "--dry-run") opts.dryRun = true;
  }
  if (!["inspect", "walkthrough"].includes(mode) || !opts.out) {
    console.error(
      "Usage:\n" +
        "  node ego_extract_product.mjs inspect --url <URL> --out <02-原始素材> [--wait-ms 2500] [--space-id N] [--remote <host>] [--fallback-hyperframes] [--quit-ego]\n" +
        "  node ego_extract_product.mjs walkthrough --plan <capture-plan.json> --out <02-原始素材> [--space-id N] [--remote <host>] [--quit-ego]"
    );
    process.exit(1);
  }
  return opts;
}

function buildPlan(opts) {
  if (opts.mode === "inspect") {
    if (!opts.url) {
      console.error("inspect mode requires --url <URL>");
      process.exit(1);
    }
    return {
      productName: "Product",
      baseUrl: opts.url,
      spaceName: "pv-product-inspect",
      cleanCss: opts.cleanUi,
      steps: [
        {
          id: "landing",
          action: "goto",
          url: opts.url,
          waitMs: opts.waitMs,
          extractTokens: true,
          screenshot: "00_landing.png",
        },
        {
          id: "landing_snapshot",
          action: "snapshot",
        },
      ],
    };
  }
  if (!opts.plan || !fs.existsSync(opts.plan)) {
    console.error(`walkthrough mode requires an existing --plan file: ${opts.plan}`);
    process.exit(1);
  }
  const plan = JSON.parse(fs.readFileSync(path.resolve(opts.plan), "utf-8"));
  if (plan.cleanCss === undefined) plan.cleanCss = opts.cleanUi;
  return plan;
}

function buildEgoScript(config) {
  const cfgJson = JSON.stringify(config);
  return `
const fs = await import("node:fs/promises");
const path = await import("node:path");
const CFG = ${cfgJson};

await fs.mkdir(CFG.screensDir, { recursive: true });
await fs.mkdir(CFG.brandDir, { recursive: true });

let task;
if (CFG.spaceId !== null) {
  const entry = (await listTaskSpaces()).find((s) => s.id === CFG.spaceId);
  if (!entry) {
    task = await taskSpace(CFG.plan.spaceName || "pv-product-capture");
  } else if (entry.ownership === "user") {
    task = await claimTaskSpace(CFG.spaceId);
  } else if (entry.ownership === "agentDelegatedToUser") {
    task = await takeOverTaskSpace(CFG.spaceId);
  } else {
    task = await taskSpace(CFG.spaceId);
  }
} else {
  task = await taskSpace(CFG.plan.spaceName || "pv-product-capture");
}

const existingPages = await task.pages();
let page = existingPages[0];
if (!page) {
  const tabs = await task.tabs();
  page = tabs[0] ? await task.adopt(tabs[0].page) : await task.newPage();
}

if (CFG.plan.viewport && typeof page.setViewportSize === "function") {
  try {
    await page.setViewportSize(CFG.plan.viewport);
  } catch {}
}

const report = {
  ok: true,
  taskSpaceId: task.spaceId,
  handedOff: false,
  handoffReason: null,
  extracted: null,
  screens: [],
  evaluations: {},
  skippedSteps: [],
};

const CLEAN_CSS = \`
  ::-webkit-scrollbar { display: none !important; }
  [class*="cookie" i], [id*="cookie" i], [class*="intercom" i], [class*="crisp-client" i] {
    display: none !important;
  }
\`;

async function injectCleanUi(p) {
  await p.evaluate((css) => {
    if (document.getElementById("__pv_clean_css")) return;
    const st = document.createElement("style");
    st.id = "__pv_clean_css";
    st.textContent = css;
    document.head.appendChild(st);
  }, CLEAN_CSS);
}

async function detectAuthOrCaptchaGate(p) {
  return await p.evaluate(() => {
    const url = location.href.toLowerCase();
    const text = (document.body?.innerText || "").slice(0, 2000).toLowerCase();
    const hasPwd = !!document.querySelector('input[type="password"]');
    const hasCaptcha =
      !!document.querySelector('iframe[src*="captcha" i], iframe[src*="turnstile" i], iframe[src*="recaptcha" i], [class*="captcha" i]') ||
      /verify you are human|滑动验证|安全验证|人机验证/.test(text);
    const loginUrl = /\\/(login|signin|sign-in|auth|sso|oauth)(\\/|\\?|$)/.test(url);
    return { gated: hasCaptcha || (hasPwd && loginUrl), hasCaptcha, hasPwd, loginUrl, url: location.href };
  });
}

async function extractProductTokens(p) {
  return await p.evaluate(() => {
    const csBody = getComputedStyle(document.body);
    const csHtml = getComputedStyle(document.documentElement);
    const accentCandidates = [];
    const surfaceCandidates = [];
    const radii = [];
    const buttons = [...document.querySelectorAll("button, a[role='button'], [class*='btn' i]")].slice(0, 40);
    for (const b of buttons) {
      const s = getComputedStyle(b);
      const r = b.getBoundingClientRect();
      if (r.width < 20 || r.height < 16) continue;
      if (s.backgroundColor && !s.backgroundColor.includes("rgba(0, 0, 0, 0)")) {
        accentCandidates.push({ bg: s.backgroundColor, color: s.color, text: (b.innerText || "").trim().slice(0, 24) });
      }
      if (s.borderRadius && s.borderRadius !== "0px") radii.push(s.borderRadius);
    }

    const cards = [...document.querySelectorAll("main section, article, [class*='card' i], [class*='panel' i]")].slice(0, 25);
    for (const c of cards) {
      const s = getComputedStyle(c);
      if (s.backgroundColor && !s.backgroundColor.includes("rgba(0, 0, 0, 0)")) surfaceCandidates.push(s.backgroundColor);
    }

    const svgs = [];
    const svgNodes = [...document.querySelectorAll("header svg, nav svg, [class*='logo' i] svg, [class*='brand' i] svg, svg")].slice(0, 12);
    const seen = new Set();
    for (const node of svgNodes) {
      const rect = node.getBoundingClientRect();
      if (rect.width < 16 || rect.width > 360 || rect.height < 16 || rect.height > 180) continue;
      const html = node.outerHTML;
      if (html.length > 35000 || seen.has(html)) continue;
      seen.add(html);
      svgs.push({ width: Math.round(rect.width), height: Math.round(rect.height), svg: html });
      if (svgs.length >= 4) break;
    }

    const navItems = [...document.querySelectorAll("nav a, nav button, aside a, aside button, [role='navigation'] a, [role='menuitem']")]
      .map((el) => (el.innerText || el.getAttribute("aria-label") || "").trim())
      .filter((t) => t && t.length <= 20)
      .filter((v, i, a) => a.indexOf(v) === i)
      .slice(0, 14);

    const headerActions = [...document.querySelectorAll("header button, header a, [role='banner'] button")]
      .map((el) => (el.innerText || el.getAttribute("aria-label") || "").trim())
      .filter((t) => t && t.length <= 16)
      .filter((v, i, a) => a.indexOf(v) === i)
      .slice(0, 8);

    const placeholders = [...document.querySelectorAll("input[placeholder], textarea[placeholder]")]
      .map((el) => el.getAttribute("placeholder"))
      .filter(Boolean)
      .slice(0, 5);

    const headings = [...document.querySelectorAll("h1, h2")]
      .map((el) => (el.innerText || "").trim())
      .filter(Boolean)
      .slice(0, 8);

    return {
      title: document.title,
      url: location.href,
      favicon: document.querySelector("link[rel*='icon']")?.href || "",
      bodyBg: csBody.backgroundColor || csHtml.backgroundColor,
      bodyInk: csBody.color,
      fontSans: csBody.fontFamily,
      accentCandidates: accentCandidates.slice(0, 12),
      surfaceCandidates: [...new Set(surfaceCandidates)].slice(0, 6),
      radii: [...new Set(radii)].slice(0, 6),
      navItems,
      headerActions,
      placeholders,
      headings,
      svgs,
    };
  });
}

let shouldCloseSpace = true;

try {
  for (const step of CFG.plan.steps || []) {
    const act = step.action;
    try {
      if (act === "goto") {
        await page.goto(step.url, { timeout: step.timeout || 30000 });
        await page.waitForLoadState();
      } else if (act === "click") {
        await page.click(step.selector, step.label ? { label: step.label } : undefined);
      } else if (act === "fill") {
        await page.fill(step.selector, step.value ?? "");
      } else if (act === "press") {
        await page.press(step.selector, step.key || "Enter");
      } else if (act === "hover") {
        await page.hover(step.selector, step.label ? { label: step.label } : undefined);
      } else if (act === "scroll") {
        await page.mouse.wheel(0, step.deltaY ?? 600, { label: step.label || "scroll page" });
      } else if (act === "evaluate") {
        const val = await page.evaluate((code) => (0, eval)(code), step.js);
        report.evaluations[step.id || "eval"] = val;
      } else if (act === "snapshot") {
        const snap = await page.snapshot(step.fullPage ? { scope: "full_page" } : undefined);
        const snapPath = path.join(CFG.screensDir, (step.id || "page") + ".snapshot.txt");
        await fs.writeFile(snapPath, String(snap), "utf-8");
      }
    } catch (err) {
      if (step.optional) {
        report.skippedSteps.push({ id: step.id || act, reason: String(err?.message || err).slice(0, 160) });
        continue;
      }
      throw err;
    }

    if (step.waitForSelector) {
      await page.waitForSelector(step.waitForSelector, { state: "visible", timeout: step.timeout || 15000 });
    }
    if (step.waitMs) {
      await page.waitForTimeout(step.waitMs);
    }

    if (CFG.handoffOnLogin && act === "goto" && !step.skipAuthHandoff) {
      const gate = await detectAuthOrCaptchaGate(page);
      if (gate.gated) {
        report.handedOff = true;
        report.handoffReason = gate.hasCaptcha ? "CAPTCHA/human verification detected" : "Login page detected";
        report.gate = gate;
        shouldCloseSpace = false;
        await task.handOff();
        break;
      }
    }

    if (CFG.plan.cleanCss) {
      await injectCleanUi(page);
    }

    if (step.extractTokens) {
      const ext = await extractProductTokens(page);
      const savedSvgs = [];
      for (let i = 0; i < (ext.svgs || []).length; i++) {
        const fname = \`logo_\${String(i + 1).padStart(2, "0")}.svg\`;
        const abs = path.join(CFG.brandDir, fname);
        await fs.writeFile(abs, ext.svgs[i].svg, "utf-8");
        savedSvgs.push(\`brand/\${fname}\`);
      }
      ext.savedSvgs = savedSvgs;
      delete ext.svgs;
      report.extracted = ext;
    }

    if (step.screenshot) {
      const absPng = path.join(CFG.screensDir, step.screenshot);
      await page.screenshot({ path: absPng });
      const gateNow = await detectAuthOrCaptchaGate(page);
      report.screens.push({
        id: step.id || path.basename(step.screenshot, ".png"),
        path: "screens/" + step.screenshot,
        kind: step.kind || (gateNow.hasPwd ? "login" : "workspace"),
        title: step.title || (await page.title()),
        url: await page.url(),
      });
    }
  }
} finally {
  if (shouldCloseSpace) {
    await task.finish({ keep: [] });
  }
}

await fs.writeFile(CFG.reportPath, JSON.stringify(report, null, 2), "utf-8");
console.log(JSON.stringify(report, null, 2));
`;
}

function mergeProductTruth(outDir, report) {
  const truthPath = path.join(outDir, "product-truth.json");
  let truth = {
    brand: { name: "Product", tagline: "", url: "", logoSvg: "", logoMarkText: "(··" },
    tokens: {},
    chrome: { sidebarIcons: ["chat", "team", "apps", "docs", "explore"], topActions: ["数据", "发布", "框选", "问助理"], inputPlaceholder: "" },
    personas: [
      { id: "me", name: "我", color: "#2563EB", avatar: "" },
      { id: "lin", name: "林悦", color: "#EC4899", avatar: "" },
      { id: "xia", name: "夏天", color: "#0EA5E9", avatar: "" },
      { id: "zhou", name: "周宁", color: "#10B981", avatar: "" },
    ],
    screens: [],
  };
  if (fs.existsSync(truthPath)) {
    try {
      truth = JSON.parse(fs.readFileSync(truthPath, "utf-8"));
    } catch {}
  }

  if (report.extracted) {
    const ext = report.extracted;
    if (ext.url) truth.brand.url = ext.url;
    if (ext.savedSvgs && ext.savedSvgs.length && !truth.brand.logoSvg) truth.brand.logoSvg = ext.savedSvgs[0];
    if (ext.bodyBg) truth.tokens.bg = ext.bodyBg;
    if (ext.bodyInk) truth.tokens.ink = ext.bodyInk;
    if (ext.fontSans) truth.tokens.fontSans = ext.fontSans;
    if (ext.headerActions && ext.headerActions.length >= 2) truth.chrome.topActions = ext.headerActions.slice(0, 4);
    if (ext.placeholders && ext.placeholders.length) truth.chrome.inputPlaceholder = ext.placeholders[0];
    truth.extracted = ext;
  }

  if (Array.isArray(report.screens) && report.screens.length) {
    const existing = new Map((truth.screens || []).map((s) => [s.id, s]));
    for (const s of report.screens) existing.set(s.id, s);
    truth.screens = [...existing.values()];
    const hasWorkspace = truth.screens.some((s) => s.kind !== "login" && !String(s.path || "").toLowerCase().includes("login"));
    if (!hasWorkspace) {
      console.warn("[ego_extract_product v4 WARN] Only login/pre-auth screenshots captured! Capture logged-in workspace views via walkthrough mode.");
    }
  }

  fs.writeFileSync(truthPath, JSON.stringify(truth, null, 2) + "\n", "utf-8");
  return truthPath;
}

const opts = parseArgs(process.argv.slice(2));
const outDir = path.resolve(opts.out);
const plan = buildPlan(opts);
const reportPath = path.join(outDir, "ego-capture-report.json");

const script = buildEgoScript({
  plan,
  screensDir: path.join(outDir, "screens"),
  brandDir: path.join(outDir, "brand"),
  reportPath,
  spaceId: opts.spaceId,
  handoffOnLogin: opts.handoffOnLogin,
});

if (opts.dryRun) {
  console.log(script);
  process.exit(0);
}

fs.mkdirSync(outDir, { recursive: true });

if (opts.remote) {
  const remoteTmp = `/tmp/ego_pv_cap_${Date.now()}`;
  const remoteScript = buildEgoScript({
    plan,
    screensDir: `${remoteTmp}/screens`,
    brandDir: `${remoteTmp}/brand`,
    reportPath: `${remoteTmp}/ego-capture-report.json`,
    spaceId: opts.spaceId,
    handoffOnLogin: opts.handoffOnLogin,
  });
  console.log(`[ego_extract_product v4] Dispatching Ego Lite capture on remote host: ${opts.remote}`);
  const rRun = spawnSync("ssh", [opts.remote, `export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"; mkdir -p ${remoteTmp} && ego-browser nodejs`], {
    input: remoteScript,
    encoding: "utf-8",
    maxBuffer: 10 * 1024 * 1024,
  });
  if (rRun.stdout) process.stdout.write(rRun.stdout);
  if (rRun.stderr) process.stderr.write(rRun.stderr);
  if (rRun.status !== 0) {
    spawnSync("ssh", [opts.remote, `rm -rf ${remoteTmp}`], { stdio: "ignore" });
    console.error(`[ego_extract_product v4] Remote ego-browser on ${opts.remote} exited with code ${rRun.status}`);
    process.exit(rRun.status || 1);
  }
  spawnSync("rsync", ["-az", `${opts.remote}:${remoteTmp}/`, `${outDir}/`], { stdio: "inherit" });
  spawnSync("ssh", [opts.remote, `rm -rf ${remoteTmp}`], { stdio: "ignore" });
  if (opts.quitEgo) {
    spawnSync("ssh", [opts.remote, `osascript -e 'tell application "ego lite" to quit'`], { stdio: "ignore" });
    console.log(`[ego_extract_product v4] Quit remote Ego Lite on ${opts.remote} cleanly.`);
  }
  if (fs.existsSync(reportPath)) {
    const report = JSON.parse(fs.readFileSync(reportPath, "utf-8"));
    const merged = mergeProductTruth(outDir, report);
    console.log(`[ego_extract_product v4] Synced remote capture & updated ${merged}`);
  }
  process.exit(0);
}

const res = spawnSync("ego-browser", ["nodejs"], {
  input: script,
  encoding: "utf-8",
  maxBuffer: 10 * 1024 * 1024,
});

if (res.stdout) process.stdout.write(res.stdout);
if (res.stderr) process.stderr.write(res.stderr);

if (res.status !== 0) {
  const errCombined = `${res.stdout || ""}\n${res.stderr || ""}`;
  const isNoGui = errCombined.includes("Failed to start ego lite");
  if (isNoGui && opts.fallbackHyperframes && plan.baseUrl) {
    console.warn("[ego_extract_product v4] Ego Lite unavailable in headless Background session; falling back to HyperFrames capture...");
    const hfBin = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../../../../studio/node_modules/.bin/hyperframes");
    const tmpCap = path.join(outDir, "_hf_capture_tmp");
    fs.rmSync(tmpCap, { recursive: true, force: true });
    const hfRes = spawnSync(hfBin, ["capture", plan.baseUrl, "-o", tmpCap, "--skip-vision", "--max-screenshots=4", "--json"], { encoding: "utf-8" });
    if (hfRes.status === 0) {
      fs.mkdirSync(path.join(outDir, "screens"), { recursive: true });
      fs.mkdirSync(path.join(outDir, "brand"), { recursive: true });
      const shot = path.join(tmpCap, "screenshots", "scroll-000.png");
      if (fs.existsSync(shot)) fs.copyFileSync(shot, path.join(outDir, "screens", "00_landing.png"));
      const svgDir = path.join(tmpCap, "assets", "svgs");
      if (fs.existsSync(svgDir)) {
        for (const f of fs.readdirSync(svgDir).filter((x) => x.endsWith(".svg"))) {
          fs.copyFileSync(path.join(svgDir, f), path.join(outDir, "brand", f));
        }
      }
      mergeProductTruth(outDir, {
        extracted: { url: plan.baseUrl, fallback: "hyperframes-capture" },
        screens: fs.existsSync(shot) ? [{ id: "landing", path: "screens/00_landing.png", kind: "landing", title: plan.productName || "Landing" }] : [],
      });
      fs.rmSync(tmpCap, { recursive: true, force: true });
      console.log("[ego_extract_product v4] HyperFrames capture fallback succeeded.");
      process.exit(0);
    }
  }
  console.error(`[ego_extract_product v4] ego-browser nodejs exited with code ${res.status}`);
  process.exit(res.status || 1);
}

if (fs.existsSync(reportPath)) {
  const report = JSON.parse(fs.readFileSync(reportPath, "utf-8"));
  if (report.handedOff) {
    console.log(
      `\n[HANDOFF REQUIRED] ${report.handoffReason}. Complete login/verification in Ego Lite, then resume with:\n` +
        `  --space-id ${report.taskSpaceId}`
    );
    process.exit(0);
  }
  const merged = mergeProductTruth(outDir, report);
  console.log(`[ego_extract_product v4] Updated ${merged}`);
}

if (opts.quitEgo) {
  spawnSync("osascript", ["-e", 'tell application "ego lite" to quit'], { stdio: "ignore" });
  console.log("[ego_extract_product v4] Quit Ego Lite cleanly to free resources.");
}
