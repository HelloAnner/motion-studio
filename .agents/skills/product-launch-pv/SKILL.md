---
name: product-launch-pv
description: 制作零旁白、纯音乐卡点 + 物理拟音驱动的电影级旗舰产品发布片 / 产品 PV（深度对齐《悟帆 · 探索业务新世界》、Linear、Apple 发布会工艺）。全流程打通：通过 Ego Lite（ego-browser）登录后深层工作台多视图采图与 Design Token 扒壳；以「单主线实战故事剧场 + 界面内部微距穿行（Inside-the-UI Camera Travel）+ 三级转折引擎（微型钩子 + 五步声学预冷双段静音大反转 + 跨美学多世界爆发）+ 100% 动机绑定物理形变转场 + 真实视觉成果回收墙 + 动态编曲声学雕塑（LRA 5.0–6.5 LU）+ 像素级自动防穿帮 QA」，在本地 HyperFrames + GSAP 确定性渲染输出 1080p/30fps（或 60fps）商业成片。当用户要求做产品宣传片、发布会 PV、产品介绍动画、无旁白卡点产品片、或基于真实 Web 产品自动采样生成高质感产品演示视频时触发。
---

# Product Launch PV v4 — 故事剧场 × 界面内部微距穿行 × 动机转场 × 动态声学雕塑体系

> **v4 演进核心**：解决 v3“表皮暖白高调、内核仍是居中白卡片 PPT + 无动机贴片转场 + 平直音频”的顽疾，把《悟帆 · 探索业务新世界》真正的电影级内核工程化为硬标准——**用 1 条贯穿全片的真实人物与业务物件故事线、在真实产品工作台内部贴脸微距游走、每一个转场都有前镜物理动机、每 15–25s 一个小转折 + 唯一五步双段静音史诗大反转 + 反转后跨美学多世界爆发 + 全片视觉成果真实回收**。

---

## 一、八大核心创作铁律（v4 商业电影硬门禁）

1. **故事剧场优先（Story-Arc Mode），严禁前 4 镜连砸 B2B 痛点数字 PPT**：
   - 默认采用**单主线实战故事流**：设定 3–5 位固定团队卡司（真实姓名与专属色标）+ **1 个贯穿全片的真实业务物件**（如一份真实 PRD、一场新品发布会、一条生产订单），从起因 → 协作流转 → 拦截排障 → 一键落地一路物理接力。
   - 若需痛点钩子，最多占 **1 镜（≤ 10% 时长）** 快速破题；严禁连续 3–4 镜摆数据 KPI 像融资路演 Deck。
2. **「界面内部微距穿行」（Inside-the-UI Camera Travel），消灭“白卡片孤岛 PPT”**：
   - **单焦点 ≠ 空背景飘孤岛白卡片！** 展示核心产品功能时，先构建完整 16:9 真实产品工作台宇宙（优先复用登录后抓取的真实工作台高清截图或高保真 Design-Token 整屏界面），用 `createWorkspaceMacroStage` 把镜头 **2.0×–2.6× 微距贴脸**锁定某条消息、冲突预警或按钮 → 动作完成后 **拉远至 1.0×** 露出完整侧边栏、上下文与浅景深环境，支持 `boxSelect` 实时框选局部触发 AI 分析。
   - **严禁拿登录页截图（邮箱/密码表单）充当全片唯一的“真实产品铁证”！** 必须通过 Ego Lite 登录演示账号或复用用户登录态抓取至少 `2–4` 张登录后核心工作台视图。
3. **100% 动机绑定转场（Motivated Transition Contract），严禁无厘头硬贴片**：
   - **彻底废除硬编码红铁皮集装箱门与乱刷条形码！**
   - 通用空间转场仅用 `whip-left`、`whip-up`、`zoom-through`、`panel-wipe`（跟随当前品牌/主题色）、`cross-breathe`。
   - 强语义物理转场（`morph-element`、`barcode-wipe`、`aperture-iris`、`themed-door-open`）**必须在 `beat-sheet.json` 中显式声明 `transitionAnchor`**，且前镜画面中必须真实存在对应的条形码、镜头、门面或被形变元素（校验脚本机械拦截）。
4. **三级转折引擎（Mini-Turns + 五步双段静音大反转 + 跨美学多世界兑现）**：
   - **微型转折（Mini-Turn）**：全片 `≥ 40s` 时，前半场至少设计 `1–2` 次短促反问/升维转折（如 `就你一个？`、`等写完才发现撞车？`、`不止接一个 IDE`），打破功能流水账。
   - **唯一五步史诗大反转（`6.0s–8.5s`）**：
     1. **声学预冷假结局**（前镜末尾 `1.6s` 自动低通扫频至 `650 Hz` + 音量退 6dB，制造“要结束了”的假象）；
     2. **第一段真死静音（`1.8s–2.0s`）**：纯黑屏极简白字陈述句（`这就是 XX。`）；
     3. **标点反杀 + 第二段悬停静音（`1.1s–1.5s`）**：高对比柠檬黄问号弹入（`这就是 XX 吗？`）后再静默发酵悬念；
     4. **渐亮蓄力爬坡（`1.6s–2.5s`）**：背景从纯黑 → 靛蓝 → 电光蓝紫连续点亮，伴随低通打开 + Riser 抬升；
     5. **角色/光标物理翻牌**：大光标亲手把黄色关键词胶囊从前半场定位物理翻换为下半场新维度（如 `管任务` → `造组件`）。
   - **反转后强制多世界爆发（≥ 2 个差异化视觉世界）**：严禁大反转铺垫完只给 1 张单薄卡片！反转后必须连续炸出 **≥ 2–3 个色温、构图与界面形态截然不同的高能场景**（例如清爽看板 / 暗蓝实时大屏 / 实体操作台 / 高审美落地页），拉满多巴胺。
5. **90% 明亮暖白高调基底 + 异质视觉岛反差**：
   - 暖白/浅雾白/淡薄荷/暖蜜桃/浅樱粉为呼吸母体（开场严禁暗黑），但在大反转后的高潮段允许用 **1 个深暗科技/工业驾驶舱世界** 作为视觉反差岛（整体暗色占比仍控制在 `≤ 25%` 且唯一 `dark-twist` 保持绝对纯净）。
6. **真视觉成果回收墙（Visual Callback Finale），禁纯文字 KPI 九宫格**：
   - 片尾拼贴墙必须通过 `buildVisualCallbackWall` 展示**前面观众亲眼见证过的真实界面截图、高光交互缩略图与多色温视觉卡片**，从中心特写 3D 环绕拉远收拢成品牌落版；严禁堆 9 张长得一模一样的纯白文字统计卡。
7. **品牌基因一体化 + 满画幅物理微距道具 + 排他阶段切换**：
   - 角色视觉必须从品牌真实 Logo 几何基因衍生（`createBrandBadgeMascot` 支持圆角方形/Logo 字标活体化，不强行给工程产品套无关联通用蓝圆球）。
   - 机械键盘用 `buildFullBleedMacroKeyboard` 铺满全屏贴脸微距（告别漂浮小玩具）；同一镜头内前后阶段切换强制使用 `phaseSwap` 排他清场，零文字重叠穿帮；GSAP 时间线严格禁用 `tl.call()` 改 DOM（必须用 `syncAt` 保证 HyperFrames 多进程随机寻帧 100% 确定性）且所有 `fromTo` 强制 `immediateRender: false`。
8. **动态声学雕塑母带（LRA `4.8–6.8 LU`，商业 `-13.5 LUFS`）**：
   - `synth_pv_audio.py` v4 支持分幕滤镜与双段高潮换挡（`calm` 幕低通专注、`pre-twist` 扫频预冷、`silence-break` 双段真死静音、`peak` 幕切入副歌/高潮偏移 `peakBgmOffsetSec` 或第二首高能 BGM + 高频激励），告别一首歌平铺到底（LRA 3 LU）的机械感。

---

## 二、目录与脚本清单（自包含于本 skill 内）

```text
.agents/skills/product-launch-pv/
├── SKILL.md                               # 本主控手册（v4 故事剧场 × 界面微距 × 动机转场 × 动态声学体系）
├── assets/
│   ├── fonts/                             # NotoSansSC-Variable.ttf (100-900) + JetBrainsMono-Variable.ttf
│   ├── sfx/                               # 真实物理采样拟音 WAV + v4 增强物理拟音合成
│   └── bgm/                               # 3 首 CC BY 4.0 真实商业轻快 Funk/Upbeat 器乐
├── references/
│   ├── narrative-and-storyboard.md        # v4 故事剧场架构、三级转折引擎、五步大反转帧级时序表、口语减法对照
│   ├── match-cut-and-motion-craft.md      # v4 动机转场契约、界面微距穿行、满屏机械键盘、视觉回收墙、防穿帮铁律
│   ├── ego-product-capture.md             # v4 登录后深层工作台采图剧本、演示账号登录与 --remote/--quit-ego 规范
│   └── beat-sheet-schema.md               # v4 product-truth.json 与 beat-sheet.json 完整字段与强门禁规则
├── templates/
│   ├── pv-runtime.css                     # v4 视觉底座（无硬编码红铁皮门 + 界面微距舞台 + 满屏键盘 + 视觉回收墙 + 五步反转舞台）
│   ├── pv-primitives.js                   # v4 原语（createWorkspaceMacroStage / phaseSwap / buildFullBleedMacroKeyboard / buildVisualCallbackWall / createBrandBadgeMascot / animateFiveStepTwist / 动机转场引擎）
│   ├── starter-beat-sheet.json            # v4 44s 故事剧场示范分镜（含小转折 + 5步大反转 + 双世界高潮 + 视觉回收）
│   └── starter-scenes.js                  # 配套 100% 确定性无穿帮示范代码
└── scripts/
    ├── init_pv_project.mjs                # 初始化 projects/<项目>/D-product-launch-pv_产品发布片_<主题>/ 标准目录
    ├── ego_extract_product.mjs            # ★ v4 Ego Lite 深度采图（支持 loginSteps 登录后多视图采集 + 登录页告警）
    ├── extract_beats.mjs                  # 调用 HyperFrames beats 提取真实鼓点与 BPM
    ├── validate_beat_sheet.py             # ★ v4 机械校验门（转场动机锚点、小转折、大反转≥6s、反转后≥2世界、深层截图与回收墙校验）
    ├── synth_pv_audio.py                  # ★ v4 动态声学雕塑引擎（预冷低通扫频 + 双段死静音 + 分幕换挡 LRA 5.0–6.5 LU）
    ├── build_pv_bundle.mjs                # 打包零 CDN 离线 HyperFrames 工程
    ├── render_pv_master.mjs               # 关键帧 + 转场拼版快照（--snapshot-only / --check-transitions）+ FFmpeg 章节母版压制
    └── qa_contact_sheet.py                # ★ v4 验收引擎（1fps拼版 + EBU R128 LRA + 双段静音检测 + 像素级静帧检测 + 码率密度检查）
```

> **路径约定**：`<SKILL>` = `.agents/skills/product-launch-pv`，`<PY>` = `pipeline/.venv/bin/python`。

---

## 三、端到端 7 步执行流程

### Step 0：初始化项目制工程
```bash
node <SKILL>/scripts/init_pv_project.mjs projects/<项目名>/D-product-launch-pv_产品发布片_<主题> \
  --title "<产品名> · <一句话主题>" \
  --brand "<产品名>" \
  --url "<真实产品URL>"
```

### Step 1：Ego Lite 登录后深层工作台多视图采图（严禁只抓登录页！）
编写 `02-原始素材/capture-plan.json`（含演示登录或复用已有登录态，依次进入主工作台、核心交互弹窗、侧栏/信箱、数据视图，抓取 3–5 张真实高清截图）：
```bash
node <SKILL>/scripts/ego_extract_product.mjs walkthrough \
  --plan projects/<项目名>/.../02-原始素材/capture-plan.json \
  --out projects/<项目名>/.../02-原始素材 \
  --quit-ego
```
> 若本机无 GUI 会话可加 `--remote <gui-host>`；如遇 2FA/验证码则按规范 `handOff` 交由用户完成，绝不绕过验证；任务结束务必退出 Ego Lite。

### Step 2：设计「故事剧场 × 三级转折 × 动机转场」分镜表并过 v4 机械门禁
先读 [narrative-and-storyboard.md](references/narrative-and-storyboard.md) 与 [beat-sheet-schema.md](references/beat-sheet-schema.md)。写完 `03-制作/beat-sheet.json` 后运行 v4 校验门（**必须 0 ERROR**）：
```bash
<PY> <SKILL>/scripts/validate_beat_sheet.py <作品目录>
```

### Step 3：合成动态声学雕塑母带（预冷 + 双段静音 + 分幕换挡 + `-13.5 LUFS`）
```bash
<PY> <SKILL>/scripts/synth_pv_audio.py <作品目录>
```

### Step 4：用 v4 原语编写 `scenes.js` & `scenes.css` 并打包
先读 [match-cut-and-motion-craft.md](references/match-cut-and-motion-craft.md)，确保真实工作台微距穿行、`phaseSwap` 零穿帮、满屏机械键盘、五步大反转光标翻牌与真实视觉回收墙，然后打包：
```bash
node <SKILL>/scripts/build_pv_bundle.mjs <作品目录>
```

### Step 5：关键帧 + 转场中帧拼版双重肉眼审查（零穿帮才渲染）
```bash
node <SKILL>/scripts/render_pv_master.mjs <作品目录> --snapshot-only --check-transitions
```
用 `read_file` 同时检查 `review/snapshots/` 与 **`review/transitions/transitions_sheet.jpg`**：确认无双层文字重叠、无凭空出现的无动机转场元素、无孤岛白卡片疲劳、光标与主角不遮关键字。

### Step 6：全片确定性渲染 + FFmpeg 章节母版封装（版本严格递进不覆盖）
```bash
node <SKILL>/scripts/render_pv_master.mjs <作品目录> --version v1
# 后续迭代严格用 --version v2 / v3 / v5，绝不覆盖旧版！
```

### Step 7：v4 综合验尸（像素静帧 + LRA 动态 + 双段静音 + 1fps 拼版）与成品交付
```bash
<PY> <SKILL>/scripts/qa_contact_sheet.py <作品目录>/04-交付/<片名>_v1.mp4 \
  --out <作品目录>/03-制作/review/v1_qa
```
确认 `LRA` 落入 `4.5–7.0 LU`、像素静帧无异常死帧、大反转静音与章节书签全部通过后即可完成交付，并核查无残留后台进程。
