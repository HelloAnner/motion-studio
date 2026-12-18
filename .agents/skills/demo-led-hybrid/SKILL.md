---
name: demo-led-hybrid
description: 路线 B（实录驱动混剪流）：当作者提供“边录屏边讲解”的原始录屏视频（无需提前写稿）时自动触发。全自动完成人声棚录化增强、本地 Qwen3-ASR 转写与字级对齐、智能文字粗剪（去长停顿/口误/加速等待）、录屏活跃度分析、A/B 轨穿插导演编排（主录屏推镜聚焦 + B-roll 动画/插画/网页铁证穿插）、机械校验与 HyperFrames 1080p 成片交付。严格保留作者原声，绝不混入 AI 配音。
---

# 实录驱动混剪工作流（Demo-Led Hybrid · 全自动端到端）

## 适用场景与核心铁律

- **触发条件**：`videos/<本期主题>/02-原始素材/raw/`（或 `02-原始素材/`）中存在带人声轨的原始录屏文件（`.mov`/`.mp4`/`.mkv`），由 `pipeline/detect_workflow.py` 自动识别为 `demo-led-hybrid`。
- **原声唯一铁律**：**全片只使用作者本人真实原声**（经 `ffmpeg` 降噪/压缩/-16 LUFS 棚录化处理），绝不混入任何陌生 AI TTS 音色；若某处漏说转折或总结，一律通过**动态画面字卡/标注**补足。
- **反枯燥铁律**：绝不输出干巴巴的全程全屏录屏；通过 Screen Studio 级 2.5D 推镜、B-roll 全屏穿插动画（原声不断，J/L-Cut 顺便隐藏粗剪跳切）、同屏原理分栏与等待段 3× 快进，打造专业理性产品讲解片。
- **执行模式（全自动）**：默认一口气跑完转写、粗剪、导演编排、素材齐备、抽帧质检与成片渲染交付，完成后请作者审成片再按需微调。

---

## 六步端到端执行流水线

### 1. 自动识别与素材入库

```bash
pipeline/.venv/bin/python pipeline/detect_workflow.py videos/<本期主题> --write
pipeline/.venv/bin/python pipeline/ingest_screencast.py videos/<本期主题> \
  --hotwords "产品名,核心术语1,核心术语2"
```

产出：
- `03-制作/audio/raw-polished.wav`：作者原声棚录化增强版；
- `03-制作/raw-transcript.json` 与 `01-内容/raw-transcript.txt`：本地 MLX `Qwen3-ASR-1.7B-8bit` 转写 + `Qwen3-ForcedAligner-0.6B-8bit` 毫秒字级时间戳；
- `03-制作/screen-log.json` 与 `03-制作/screen-frames/U*.jpg`：每 0.5 秒录屏活跃度曲线（标记 `active-ui` vs `static-broll-window`）与每句关键预览帧；
- `03-制作/edl.json`：初始自动粗剪决策表（自动削减 >0.7s 死寂停顿，将 >1.8s 静音加载等待标为 `3× speed`）。

### 2. 智能文字粗剪精修（可选 AI 自动删口误/重说）与生成干净 A 轨

阅读 `01-内容/raw-transcript.txt`：
- 若发现明显口误重说（如“不对我重说一遍…”或连续两句重复表达），直接更新 `03-制作/edl.json` 删除废句并保留最干脆的一遍；
- 若开场前 5 秒较平淡而中后段有极强的结果展示，可在 `edl.json` 首位增加一段 4–5 秒 `Cold Open` 倒叙钩子片段；
- 执行无爆音音画同步粗剪与时间轴重映射：

```bash
pipeline/.venv/bin/python pipeline/apply_edl.py videos/<本期主题>
```

产出：
- `03-制作/video/edited-aroll.mp4`（1080p@30fps、密集关键帧 `-g 15` 供 HyperFrames 毫秒级随机寻帧）；
- `03-制作/audio/master-voice.wav` + `waveform.json`；
- `03-制作/alignment.json`（已精准重映射到剪后时间轴）+ `03-制作/edited-screen-log.json`（含全部跳切接缝 `cutSeamsSec` 与快进段 `speedRamps`）+ `04-交付/正片.srt`。

### 3. A/B 轨穿插导演编排（编写 `anchors.json`）

阅读 `03-制作/edited-screen-log.json` 与 `screen-frames/`，结合 [editorial-director](../editorial-director/SKILL.md) 与 [storyboard-grammar.md](../../../principle/storyboard-grammar.md) 编排 `03-制作/anchors.json`（声明 `"workflow": "demo-led-hybrid"`）：

- **`screencast-clean`**：真实界面建立镜（单段连续停留严格 `≤ 12s`）；
- **`screencast-zoom`**：点击关键按钮/输入/看结果时调用 `ctx.primitives.animateScreencastZoom(tl, { timeSec, boxPct, zoom, callout })` 2.5D 推镜聚光；
- **`screencast-pip`**：调用 `ctx.primitives.resetScreencastCamera(tl, t, { scale: 0.54, x: -420 })` 把实录平滑缩至左侧，右侧滑入原理/代码/指标面板；
- **`speed-ramp`**：对应 `speedRamps` 加载段，调用 `ctx.primitives.showSpeedBadge(tl, t, "3× FAST FORWARD")`；
- **B-roll 全屏动画切出**（占比 `25%–45%`）：遇到 `static-broll-window`（屏幕没动、口播讲痛点/原理/对比）或 `cutSeamsSec`（粗剪跳切接缝）时，原声不断、画面丝滑切入 8 大动画语法（`kinetic-type` / `desk-collage` / `scale-metaphor` / `data-story` / `web-spotlight` / `split-compare` / `live-ui` / `breathing-beat`），讲完再匹配转场切回主录屏！
- 用 `subtitleReplacements` 顺手把 ASR 里的产品专有名词/英文大小写统一润色成高质量屏幕字幕（不动原声）。

### 4. 编译 + 机械校验 + 混音 + 打包

```bash
pipeline/.venv/bin/python pipeline/compile_timeline.py videos/<本期主题>
pipeline/.venv/bin/python pipeline/validate_storyboard.py videos/<本期主题>
pipeline/.venv/bin/python pipeline/sfx.py videos/<本期主题>
node studio/build_episode.mjs videos/<本期主题>
```

> `validate_storyboard.py` 会自动检查：`screencast-clean` 是否超时未推镜、B-roll 占比是否 ≥ 20%、是否有连续重复语法、转场是否完整。必须 0 ERROR 通过后再渲染。

### 5. 抽帧逐镜质检与 1080p 渲染交付

```bash
cd studio
npx hyperframes snapshot ../videos/<本期主题>/03-制作/hyperframes --at <代表时间点> --no-end -o ../videos/<本期主题>/03-制作/review
npx hyperframes render ../videos/<本期主题>/03-制作/hyperframes --fps 30 --quality high --workers 4 \
  -o ../videos/<本期主题>/04-交付/<主题>-成片.mp4
```

逐帧核验 `review/contact-sheet*.jpg`（确认推镜框精准框住 UI 目标、B-roll 遮罩完全覆盖底层录屏、字幕清晰无遮挡）+ `ffprobe` 校验音画与响度，再按交付规范输出成片。
