# 定稿后的制作规程（TTS → 强制对齐 → 语义锚点 → HyperFrames）

## 一期一处，原件和派生物分开

```text
本期目录/
  01-内容/       brief.md、outline.md、draft.md、read.txt、lines.json
  02-原始素材/   screens/（截图和录屏）、voice-ref/（可选音色参考）、extras/（照片、音效）
  03-制作/       audio/（voice-config.json、单行干声、拼接后的 master-voice.wav）
                alignment.json（行级 + 字/词级双层时间戳）
                beats.md、anchors.json（语义锚点分镜）、timeline.json（自动编译的帧时间线）
                assets.json、hyperframes/（HyperFrames 动画工程）
                generated/（生成图与提示词）、review/（低清预览与疑点）
  04-交付/       正片.mp4、正片.srt、章节时间码.txt；需要时另出媒体短版及其 SRT
```

每行一个稳定 ID，如 `L012`。已生成的行不因为插入新行而重新编号。保存 `lines.json` 与音频的哈希或版本，不覆盖原始素材和旧版定稿音频。`alignment.json` 是时间轴的唯一事实源；`timeline.json` 由语义锚点脚本自动编译，不手工维护绝对帧号。

## 一、TTS 配音与音色管理

1. **首选引擎**：开源 **Qwen3-TTS**（Apache 2.0，支持本地部署或百炼 API），按场景选变体：
   - 选固定预设声线：`Qwen3-TTS-12Hz-1.7B-CustomVoice`（轻量可用 `0.6B-CustomVoice`）。
   - 按风格描述定制声线：`Qwen3-TTS-12Hz-1.7B-VoiceDesign`（自然语言控音色与情绪）。
   - 用 3 秒参考音复刻特定声线：`Qwen3-TTS-12Hz-1.7B-Base`（或 `0.6B-Base`）。
   - 若本期需多语种高表现力或特定商业音色，也可切换 ElevenLabs 等外部 API（涉密/内部素材禁止外发）。
2. **先试听小样，再全篇合成**：新风格先取 1–2 句典型稿行试音，定下音色、语速和停顿风格后写入 `03-制作/audio/voice-config.json`（含模型、说话人/描述、采样率、句间默认停顿毫秒数）。
3. **按行合成、拼接主干声**：优先按 `lines.json` 逐行合成 WAV 并按设定的句间停顿拼成 `master-voice.wav`。这样改某一句词或纠正某个多音字时，只需重配该行再重拼，不用整篇返工。合成后用 `ffprobe` 检查时长、采样率与响度，确保只听旁白也自然连贯。

## 二、字/词级强制对齐

1. **默认对齐器**：使用开源 **`Qwen3-ForcedAligner-0.6B`**（`qwen_asr` 套件，非自回归 LLM 强制对齐器，专为已知文本+音频生成高精度字/词级时间戳）。
2. **双层时间戳结构**：对齐脚本读取 `lines.json` + `master-voice.wav`，输出 `03-制作/alignment.json`，同时记录：
   - **行级区间**：`{ id: "L012", text, startMs, endMs }`
   - **字/词级区间**：`words: [{ text, startMs, endMs }, ...]`
3. **核对与局部返工**：重点抽检数字、英文缩写、产品名、多音字和否定词的读音及边界。若某行读音出错或对齐漂移，回到 TTS 修正该行文本/读音标注并重配，再局部重算对齐；不把未核对的时间码当精确对齐。

## 三、语义锚点 → 自动编译时间线

1. **只绑语义，不写死帧号**：在 `beats.md` 梳理每章问题与镜头后，把画面触发时机写成 `03-制作/anchors.json`，例如：
   ```json
   {
     "id": "show-align-diagram",
     "trigger": { "line": "L012", "word": "强制对齐", "offsetMs": -80 },
     "settleMs": 600,
     "visualOwner": "alignment-timeline-card"
   }
   ```
2. **自动编译 `timeline.json`**：编译脚本根据 `alignment.json` + 目标帧率（默认 30fps 或 60fps）把所有锚点转换成精确的 `startFrame` / `endFrame` 和字幕断句。任何改词、重配音或调整停顿，只需重跑编译脚本，全片镜头、字幕和提示音自动重新卡准、零错位。
3. **克制卡词**：字级时间戳用于精准触发关键转折词和信息揭示，不把每个词都做成闪烁特效；每个变化结束后保留足够的 `settleMs` 让观众读清结果。

## 四、公共视觉底座 vs 每期定制画面（反 PPT 原则）

仓库严格区分**公共底座**和**每期专属定制画面**，避免做出千篇一律的“AI 绘画 PPT”：

- **公共底座（`studio/`，跨视频复用）**：
  - `studio/theme/warm-paper.css`：只沉淀美学语言（暖米色方格纸基底 `#F6F2E8`、纸纹噪点、炭黑/琥珀金/赤陶三色克制体系、中文字体、底部无边框字幕、顶部章节胶囊与进度条）。
  - `studio/lib/primitives.js`：只沉淀底层动效原语（`animateDofFocus` 2.5D 摄像机推镜 + 径向景深虚化 + 荧光笔划重点 + 鼠标指针、`buildDofMarkup`、`bootStudio` 确定性运行时）。
  - `studio/build_episode.mjs`：把公共底座与**本期专属的 `03-制作/scenes.js` + `scenes.css`** 打包成自包含离线 HyperFrames 工程（零 CDN 依赖）。
- **每期定制画面（`videos/<本期主题>/03-制作/scenes.js` & `scenes.css`）**：
  - 每条视频的画面都必须**从定稿文字逐句反推**，严格服务于当前这一句要解释的对象（如真实时间标尺、终端交互流、账单小票对比、音画轨道合拢、官方报告景深推镜等），不套固定卡片三联排或无关模板。
- **浏览器与真实素材采图**：
  - **公开官网 / 新闻 / 榜单 / 文档页**：通过 `pipeline/capture_web.mjs <capture-plan.json> <screens_dir>` 自动用本地 Chromium 抓取 2× Retina 实景截图（自动清理 cookie 弹窗并测量 DOM 关键句坐标）存入 `02-原始素材/screens/`；
  - **需本人登录态的真实业务系统**：通过 `pipeline/capture_ego.sh` 驱动 Ego Lite（`ego-browser nodejs`）抓取真实系统画面存入 `02-原始素材/screens/`；
  - **画面制作铁律**：优先以**真实网页/新闻/系统截图**作为视觉主体，配合 `studio/lib/primitives.js` 的 `buildRealWebStage` + `animateWebFocus`（2.5D 摄像机推镜 + 径向景深虚化 + 荧光笔划重点 + 鼠标跟手 + 精简中文批注）做连续动态展示，**绝不用假 SVG 盒子凑 PPT 幻灯片**。
  - **离线确定性逐帧渲染 MP4**：交由 HyperFrames 并发渲染离线 HTML。
- **本机已配置的可执行流水线脚本**（`pipeline/` + `studio/`）：
  ```bash
  # 1. 配音稿 -> 稳定行号 lines.json
  pipeline/.venv/bin/python pipeline/script_to_lines.py videos/<本期主题>
  # 2. 本地 MLX Qwen3-TTS 逐行合成 + 拼接主干声 + 提取真实波形包络
  pipeline/.venv/bin/python pipeline/tts.py videos/<本期主题>
  # 3. 本地 MLX Qwen3-ForcedAligner-0.6B 字/词级强制对齐 + 导出 SRT 与章节时间码
  pipeline/.venv/bin/python pipeline/align.py videos/<本期主题>
  # 4. 语义锚点 anchors.json -> 编译精确帧时间线 timeline.json 并通过导演防疲劳校验门
  pipeline/.venv/bin/python pipeline/compile_timeline.py videos/<本期主题>
  pipeline/.venv/bin/python pipeline/validate_storyboard.py videos/<本期主题>
  # 5. 按锚点与转场生成 J-Cut 分层物理音效并与旁白混音（-16 LUFS）
  pipeline/.venv/bin/python pipeline/sfx.py videos/<本期主题>
  # 6. 打包公共底座 + 本期 scenes.js/css 为离线 HyperFrames 工程并抽帧自检/渲染
  node studio/build_episode.mjs videos/<本期主题>
  cd studio && npx hyperframes snapshot ../videos/<本期主题>/03-制作/hyperframes --at ... -o ../videos/<本期主题>/03-制作/review
  cd studio && npx hyperframes render ../videos/<本期主题>/03-制作/hyperframes -o ../videos/<本期主题>/04-交付/正片.mp4
  ```

## 五、混音、字幕与交付验收

- **混音**：FFmpeg 以旁白为主轨（统一响度）；不默认铺满 BGM；仅在关键画面变化需要反馈时叠加轻音效，音效与 `anchors.json` 同步且不压住词尾。
- **渲染与封装**：HyperFrames 确定性渲染无损/高质量画面，FFmpeg 合成主干声与音效。正片默认输出**无烧录字幕 MP4 + 独立中文 SRT + 章节时间码**；媒体短版默认**烧录中文字幕 + 独立本版 SRT**（不把长版字幕直接贴短版）。不要因为工具名出现在此文就声称已运行。
- **交付前验证**：用 `ffprobe` 查音视频流、时长、帧率和分辨率；检查 SRT 起止与成片完全对齐、无越界；抽查关键转折词的音画卡点、重配句衔接处及片尾；抽看带字幕画面确认关键控件无遮挡、结果停留时间够读完。
- **最小范围返工**：换插图不动对齐；改某行台词或读音，只重配该行音频 → 重跑局部对齐与 `timeline.json` 编译 → 重渲受影响片段；只改短版开头，不动正片。交付保留旧版，报告实际文件路径与检查结果。
