#!/usr/bin/env node
/**
 * Initialize a Product Launch PV project directory inside projects/<project>/D-product-launch-pv_产品发布片_<topic>/.
 * Usage:
 *   node scripts/init_pv_project.mjs projects/<project>/D-product-launch-pv_产品发布片_<topic> --title "产品名 · 探索业务新世界" --brand "产品名" --url "https://example.com"
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SKILL_DIR = path.resolve(__dirname, "..");
const TPL_DIR = path.join(SKILL_DIR, "templates");

function parseArgs(argv) {
  const args = { dir: "", title: "", brand: "产品名", tagline: "下一代企业级 AI 原生业务空间", url: "", force: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--") && !args.dir) args.dir = a;
    else if (a === "--title") args.title = argv[++i] || "";
    else if (a === "--brand") args.brand = argv[++i] || "";
    else if (a === "--tagline") args.tagline = argv[++i] || "";
    else if (a === "--url") args.url = argv[++i] || "";
    else if (a === "--force") args.force = true;
  }
  if (!args.dir) {
    console.error("Usage: node init_pv_project.mjs <episode_dir> [--title ...] [--brand ...] [--tagline ...] [--url ...]");
    process.exit(1);
  }
  if (!args.title) args.title = `${args.brand} · 探索业务新世界`;
  return args;
}

function writeIfAbsent(filePath, content, force) {
  if (fs.existsSync(filePath) && !force) return false;
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, "utf-8");
  return true;
}

const opts = parseArgs(process.argv.slice(2));
const epDir = path.resolve(opts.dir);

const dirs = [
  "01-内容",
  "02-原始素材/screens",
  "02-原始素材/brand",
  "02-原始素材/bgm",
  "02-原始素材/hero3d",
  "03-制作/audio",
  "03-制作/generated",
  "03-制作/review",
  "04-交付",
];
for (const d of dirs) fs.mkdirSync(path.join(epDir, d), { recursive: true });

// 1. brief.md & universe.md
writeIfAbsent(
  path.join(epDir, "01-内容/brief.md"),
  `# ${opts.title} — 产品发布片立项 Brief\n\n- **产品名称**：${opts.brand}\n- **一句话定位**：${opts.tagline}\n- **真实产品地址**：${opts.url || "（待补充）"}\n- **目标片长**：60s–180s（零旁白音乐卡点驱动）\n- **核心卖点（最多 4 项）**：\n  1. 个人日常高频微痛点（看消息/查数据/填单）\n  2. 核心差异化机制（多角色协作/训练/权限闭环）\n  3. 主动智能与深度洞察（预警/框选追问）\n  4. 下半场暗屏反转：一句话创造智能应用 + 资料知识库闭环\n`,
  opts.force
);

writeIfAbsent(
  path.join(epDir, "01-内容/universe.md"),
  `# 统一虚构业务宇宙设定\n\n## 1. 固定虚拟同事（全片复用）\n- 我（#2563EB）\n- 林悦（#EC4899，运营/招聘）\n- 夏天（#0EA5E9，产品/项目）\n- 周宁（#10B981，供应链/培训）\n- 许晴（#F59E0B，IT/研发）\n\n## 2. 前半段贯穿主线业务事件\n- （例：筹备 Sonom 新品发布会 / 双十一大促备货 / 新门店开业）\n\n## 3. 后半段高审美虚构品牌案例（3–5 个不同色温）\n1. 效率工具案例（蓝/白）\n2. 工业/数据大屏案例（暗蓝/荧光绿）\n3. 营销活动页案例（深青/酸橙绿）\n4. 消费品牌官网案例（暖橙/朱红）\n\n## 4. 终局知识闭环\n- 以上所有产出卡片在资料库同屏回收，抽出一份手册标黄一句经验，反哺 AI 主动提醒。\n`,
  opts.force
);

// 2. product-truth.json
const productTruth = {
  brand: {
    name: opts.brand,
    tagline: opts.tagline,
    url: opts.url,
    logoSvg: "",
    logoMarkText: "(··",
  },
  tokens: {
    bg: "#F6F7FB",
    surface: "#FFFFFF",
    ink: "#0F172A",
    muted: "#64748B",
    accent: "#2563EB",
    accentSoft: "#DBEAFE",
    highlight: "#EFFF6B",
    success: "#10B981",
    danger: "#EF4444",
    darkBg: "#07090F",
    electricA: "#2554F8",
    electricB: "#4F46E5",
    radiusCard: "26px",
  },
  chrome: {
    sidebarIcons: ["chat", "team", "apps", "docs", "explore"],
    topActions: ["数据", "发布", "框选", "问助理"],
    inputPlaceholder: `发消息给 ${opts.brand} 助理...`,
  },
  personas: [
    { id: "me", name: "我", color: "#2563EB", avatar: "" },
    { id: "lin", name: "林悦", color: "#EC4899", avatar: "" },
    { id: "xia", name: "夏天", color: "#0EA5E9", avatar: "" },
    { id: "zhou", name: "周宁", color: "#10B981", avatar: "" },
  ],
  screens: [],
  extracted: null,
};
writeIfAbsent(
  path.join(epDir, "02-原始素材/product-truth.json"),
  JSON.stringify(productTruth, null, 2) + "\n",
  opts.force
);

// 3. capture-plan.json
const capturePlan = {
  productName: opts.brand,
  baseUrl: opts.url || "https://example.com",
  spaceName: `pv-capture-${opts.brand}`,
  cleanCss: true,
  steps: [
    {
      id: "landing",
      action: "goto",
      url: opts.url || "https://example.com",
      waitMs: 2500,
      extractTokens: true,
      screenshot: "01_landing.png",
    },
    {
      id: "dom_snapshot",
      action: "snapshot",
    },
  ],
};
writeIfAbsent(
  path.join(epDir, "02-原始素材/capture-plan.json"),
  JSON.stringify(capturePlan, null, 2) + "\n",
  opts.force
);

// 4. starter beat-sheet.json & scenes.js & scenes.css
const starterBeat = JSON.parse(fs.readFileSync(path.join(TPL_DIR, "starter-beat-sheet.json"), "utf-8"));
starterBeat.meta.title = opts.title;
writeIfAbsent(
  path.join(epDir, "03-制作/beat-sheet.json"),
  JSON.stringify(starterBeat, null, 2) + "\n",
  opts.force
);

writeIfAbsent(
  path.join(epDir, "03-制作/scenes.js"),
  fs.readFileSync(path.join(TPL_DIR, "starter-scenes.js"), "utf-8"),
  opts.force
);

writeIfAbsent(
  path.join(epDir, "03-制作/scenes.css"),
  `/* Episode-specific overrides & custom visual accents for ${opts.title} */\n`,
  opts.force
);

console.log(JSON.stringify({ ok: true, projectDir: epDir, title: opts.title, brand: opts.brand }, null, 2));
