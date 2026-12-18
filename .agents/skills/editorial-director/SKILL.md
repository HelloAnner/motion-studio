---
name: editorial-director
description: 担任视频导演与视觉编排器。在文字稿（read.txt）定稿、配音与字级强制对齐（alignment.json）完成后，严格遵循八大分镜语法与防疲劳交替规则，从稿子逐句反推生成多语法交错的导演分镜表（storyboard.json / anchors.json），并通过 pipeline/validate_storyboard.py 机械校验后交由 HyperFrames 实现。
---

# 专业理性科普 / 产品讲解导演规程

你的职责不是“套模板”，而是像**影视飓风 + Vox + Apple Keynote** 的剪辑导演一样：把作者写好的理性文字稿，拆解成**视觉形态丰富、明暗有节奏、转场顺畅、毫无 AI PPT 味**的导演分镜表。

## 何时触发

当一期视频已完成以下前置产物时进入本 skill：
1. `01-内容/read.txt` 与 `01-内容/lines.json`（作者已确认定稿）；
2. `03-制作/alignment.json`（已通过 `Qwen3-ForcedAligner-0.6B` 拿到行级 + 字/词级时间戳）。

## 导演编排五步法

### 1. 划定五幕节奏波浪（Pacing Arc）
先读完整篇 `lines.json`，标出全片的张弛波浪（绝不匀速平铺）：
- **开场钩子（0–8s，快）**：优先用 `kinetic-type` 清屏抓人，绝不用沉闷的网页截图开场；
- **背景铺垫（中快）**：用 `desk-collage` 3D 视差拼贴或 `split-compare` 交代痛点/背景；
- **核心机制/产品演示（稳、清晰）**：用 `live-ui` 动态操作流或 `scale-metaphor` 物理隐喻把最难讲的机制讲透；
- **铁证与数据冲击（快、硬核）**：用 `scale-metaphor` + `web-spotlight`（官方原话/真实系统截图，全片 ≤ 30%）+ `data-story` 交替砸出说服力；
- **收束留白（慢、稳）**：最后 8–12 秒用 `breathing-beat` 抽离噪音，给核心结论留足消化空间。

### 2. 逐句分配八大分镜语法（强制交错）
详见 [八大分镜语法与实现速查](references/shot-archetypes.md) 与 [principle/storyboard-grammar.md](../../../principle/storyboard-grammar.md)。

编排 `03-制作/anchors.json`（每个 scene 必须声明 `archetype`、`tone`（`light`/`dark`/`color`）、`transition`、`purpose`）时遵守 5 条硬红线：
1. **相邻两镜 `archetype` 绝不重复**；
2. **`web-spotlight` 占比 ≤ 30%**，只用在最需要“一手截图盖章”的关键论据；
3. **60 秒以上视频至少使用 5 种不同 `archetype`**；
4. **明暗交替**：不连续 3 镜使用同一种 `tone`；
5. **微节拍推进**：每 3–6 秒必有一个绑定到具体关键词的 `event`（视觉推进、推镜、步骤点亮或音效反馈）；
6. **反 PPT 电影动画硬规**（详见 `principle/storyboard-grammar.md` 第五节）：
   - **禁止**居中圆角卡片浮在空白网格上、**禁止**“顶部标题 + 左右两栏图文”的 Keynote 模板感；
   - **必须**满画幅构图 + 镜头内机位演进（微距推镜 / 甩摇 / 拉远）+ 连续活态层（实时跳数、滚动胶片/行情底纹、游走播放头、扫描光束、打字光标），做到任意截停相邻两秒都能感受到动画在持续推进。

### 3. 设计匹配转场与分层音效
为每个镜头指定 `transition`：
- 因果递进/横移 → `match-slide-left` 或 `match-slide-up`
- 提出问题切入展开 → `match-scale-in`
- 新旧/方案对比 → `curtain-wipe`
- 进入留白/结语 → `cross-breathe`

按物理语义给事件配 `sfx`（`bass` / `paper` / `click` / `tick` / `highlight` / `pop`），转场 `whoosh` 自动 J-Cut 提前 120ms。

### 4. 运行机械校验门（必须通过！）
写完 `anchors.json` 并跑完 `compile_timeline.py` 后，**必须执行**：

```bash
pipeline/.venv/bin/python pipeline/validate_storyboard.py videos/<本期主题>
```

校验器会自动检查：连续重复语法、单语法超标、多样性不足、长静帧死气、连暗/连亮超标、缺转场。**有任何 ERROR 必须先改分镜表重跑校验，通过后才允许写 `scenes.js` 与渲染。**

### 5. 输出简洁导演分镜表给作者预览（可选快审）
把通过校验的镜头表以 Markdown 表格呈现（时间段 / 分镜语法 / 明暗 / 转场 / 画面怎么服务当前那句词），作者点头或无异议后立即按该分镜表编写本期专属 `03-制作/scenes.js` & `scenes.css`，抽帧自检后渲染交付。
