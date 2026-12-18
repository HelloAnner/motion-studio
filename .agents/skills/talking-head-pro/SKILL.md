---
name: talking-head-pro
description: 路线 C（真人出镜纯口播精剪流）：当作者使用手机或相机真人出镜聊观点/做分享（横屏 16:9 或竖屏 9:16 均可，无需提前写稿）时自动触发。全自动完成手机人声棚录化、Apple Vision 双眼锚点检测、Qwen3-ASR 转写与字级对齐、去口误留气口粗剪、AI 自动调研抓取网页铁证/插画、假双机位推拉+悬浮证据卡+B-Roll 动画穿插编排、关键词高亮字幕与 HyperFrames 一键渲染交付。严格保留本人原声，绝不混入 AI 配音。
---

# 真人出镜纯口播精剪工作流（Talking-Head Pro · 全自动端到端）

## 适用场景与核心铁律

- **触发条件**：`videos/<本期主题>/02-原始素材/talking/`（或 `02-原始素材/raw/` 中经 Apple Vision 检测到显著真人出镜人脸）存在带人声轨的实拍视频，由 `pipeline/detect_workflow.py` 自动识别为 `talking-head-pro` 并同步识别横屏（`1920×1080`）或竖屏（`1080×1920`，自动解析手机旋转元数据）。
- **原声唯一铁律**：全片只使用作者本人真实原声（棚录化降噪 + 3kHz 人声清晰度微提 + 压缩 + `-16 LUFS`），绝不混入陌生 AI TTS 音色；漏说转折或总结用**极简字卡/章节卡**补足。
- **高级理性基调**：克制、高对齐、无抖音土味花字。整体保留 **55%–70% 真人出镜信任感**，穿插 **30%–45% 画中叠层/悬浮调研证据/全屏 B-Roll 动画**。

---

## 六步全自动执行流水线

### 1. 自动识别路线、画幅与人脸锚点

```bash
pipeline/.venv/bin/python pipeline/detect_workflow.py videos/<本期主题> --write
pipeline/.venv/bin/python pipeline/ingest_screencast.py videos/<本期主题> \
  --workflow talking-head-pro --hotwords "关键词1,关键词2"
```

产出：
- `faceAnchor.eyeCenter`：Apple Vision 测出的双眼连线百分比坐标（所有 `punch-in` 与缓推均锚定此处，绝不切头顶）；
- `03-制作/raw-transcript.json` & `01-内容/raw-transcript.txt`：本地 MLX `Qwen3-ASR-1.7B-8bit` + `Qwen3-ForcedAligner-0.6B-8bit` 字级转写；
- `03-制作/edl.json`：自动将 `>0.55s` 死寂停顿收紧为自然 `0.20s` 呼吸气口（**绝不对口播人物做静音倍速快进**）。

### 2. 智能去口误精修与全画幅粗剪

审阅 `01-内容/raw-transcript.txt`：
- 若发现明显卡壳重说（连续两句重复同一意思），直接编辑 `03-制作/edl.json` 删掉卡壳那一遍；
- 运行 `apply_edl.py` 生成满画幅（无黑边）、轻度电影质感微调的 `edited-aroll.mp4` + 无爆音本人原声 `master-voice.wav` + 重映射 `alignment.json` + 跳切接缝表 `edited-screen-log.json`（含 `cutSeamsSec`）：

```bash
pipeline/.venv/bin/python pipeline/apply_edl.py videos/<本期主题>
```

### 3. AI 自动调研取证（按口播内容补齐 B-Roll 证据）

通读剪后口播稿 `alignment.json`，把作者口头提到的**新闻报道、官网页面、论文数据、行业对比、抽象痛点**列成取证清单：
- 真实新闻/官网/数据 → 用 `pipeline/capture_web.mjs` 或 `pipeline/capture_ego.sh` 抓取一手 2× 截图至 `02-原始素材/screens/`；
- 抽象商业/技术场景隐喻 → 用 `image-generator` 生成无文字扁平编辑部插画至 `03-制作/generated/`。

### 4. 口播导演编排（`anchors.json` + `scenes.js`）

在 `03-制作/anchors.json` 中声明 `"workflow": "talking-head-pro"` 与 `"subtitleHighlights": ["核心数字", "关键术语"]`，交替编排 **4 种出镜形态 + 8 种 B-Roll 动画语法**：

| 语法 | 用法 | 核心原语 |
| :--- | :--- | :--- |
| **`talking-wide`** | 自然中景建立（单段严格 `≤ 10s`） | `resetScreencastCamera(tl, t, { scale: 1.0 })` |
| **`talking-punch`** | **跳切接缝假双机位（`1.00× ↔ 1.16×`）** 或金句缓推（`1.00× → 1.11×`） | `animatePunchIn(tl, { timeSec, eyeCenter, scale: 1.16 })` / `animateSmoothPush` |
| **`talking-overlay`** | 人继续在镜头里讲，身侧/上方滑入调研截图卡、关键词大字卡或 1-2-3 清单 | `buildTalkingOverlayCard({ imgSrc, tag, title, sub })` |
| **`talking-split`** | 人景分屏（横屏左右 / 竖屏上下），一边点评一边拆证据 | 缩放 `#aroll-camera` 占一侧 + 另半屏展证据 |
| **B-Roll 全屏切出** | `web-spotlight` / `scale-metaphor` / `data-story` / `desk-collage` / `kinetic-type`（4–7s，原声不断，优先盖住大跳切接缝） | 复用公共底座与 8 大动画语法 |

### 5. 编译、防呆板与跳切校验、混音打包

```bash
pipeline/.venv/bin/python pipeline/compile_timeline.py videos/<本期主题>
pipeline/.venv/bin/python pipeline/validate_storyboard.py videos/<本期主题>
pipeline/.venv/bin/python pipeline/sfx.py videos/<本期主题>
node studio/build_episode.mjs videos/<本期主题>
```

> `validate_storyboard.py` 自动拦截：裸中景 `> 10.5s`、缺少叠层或 B-Roll、未遮盖的跳切接缝（`WARN` 提示）。

### 6. 抽帧自检与成片交付

- 抽帧确认人脸双眼构图完整（推镜无切头顶）、竖屏字幕未落入底部 22% 平台遮挡区、B-Roll 完整覆盖底层画面、关键词高亮清晰；
- 渲染 `04-交付/<主题>-口播精剪.mp4` 并校验音画与响度后交付。
