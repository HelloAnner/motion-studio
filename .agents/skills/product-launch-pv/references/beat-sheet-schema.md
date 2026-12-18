# `product-truth.json` 与 `beat-sheet.json` 数据规范（v4）

---

## 一、`product-truth.json` 结构

与真实产品深采图脚本（`ego_extract_product.mjs`）对接，存储品牌基因、真实登录后多视图截图与卡司设定：

```json
{
  "brand": {
    "name": "Acme",
    "fullName": "Acme Collaborative Workspace",
    "tagline": "协调多人快速实现一个系统",
    "url": "https://app.example.com/",
    "logoSvg": "",
    "logoMarkText": "A",
    "mascotShape": "rounded-square"
  },
  "tokens": {
    "bg": "#FAF9F6",
    "surface": "#FFFFFF",
    "ink": "#14161A",
    "muted": "#64748B",
    "accent": "#3F76FF",
    "accentSoft": "#EBF2FF",
    "highlight": "#F2FF6B",
    "success": "#10B981",
    "danger": "#EF4444",
    "darkBg": "#07090F",
    "electricA": "#2B62FF",
    "electricB": "#6366F1",
    "radiusCard": "28px"
  },
  "chrome": {
    "sidebarIcons": ["chat", "team", "apps", "docs", "explore"],
    "topActions": ["共享契约", "协作信箱", "一键 MCP"],
    "inputPlaceholder": "拖入 PRD 或描述你的系统..."
  },
  "personas": [
    { "id": "anner", "name": "Anner", "role": "架构", "color": "#3F76FF", "avatar": "" },
    { "id": "levy", "name": "Levy", "role": "后端", "color": "#10B981", "avatar": "" },
    { "id": "linxi", "name": "林溪", "role": "产品", "color": "#F59E0B", "avatar": "" }
  ],
  "screens": [
    { "id": "workspace_main", "path": "screens/01_workspace_main.png", "kind": "workspace", "title": "登录后全景空间画布" },
    { "id": "workspace_inbox", "path": "screens/02_workspace_inbox.png", "kind": "workspace", "title": "协作信箱与契约通知" }
  ]
}
```

> **资产质量门槛**：`screens` 中必须包含至少 1 张**登录后真实工作台视图**（`kind: "workspace"` 或文件名不含 `login`），`validate_beat_sheet.py` 会检测是否只拍了一张登录页充数。

---

## 二、`beat-sheet.json` 结构（v4 新增声学与动机转场字段）

```json
{
  "meta": {
    "title": "产品名 · 一句话主题",
    "fps": 30,
    "width": 1920,
    "height": 1080,
    "bpm": 120,
    "durationSec": 56.0,
    "bgmPreset": "funky-chunk.mp3",
    "bgmSourceBpm": 115,
    "bgmOffsetSec": 0.025,
    "peakBgmPreset": "hyperfun.mp3",
    "peakBgmSourceBpm": 120,
    "peakBgmOffsetSec": 6.0,
    "bgmFile": "",
    "storyProp": "订单与支付系统 PRD"
  },
  "scenes": [
    {
      "id": "s01_hook",
      "act": 1,
      "chapter": "各自跑得飞快，合起来却撞车",
      "archetype": "story-hook",
      "tone": "ivory",
      "energy": "normal",
      "startSec": 0.0,
      "endSec": 3.5,
      "transition": "none",
      "cameraMoves": ["macro-collide", "brand-morph"],
      "copyLines": ["AI 快了 10 倍", "合代码却撞车"],
      "sfx": [
        { "atSec": 0.25, "kind": "pop", "repeat": 3, "stepMs": 130, "gain": 0.78 }
      ]
    },
    {
      "id": "s08_dark_twist",
      "act": 4,
      "chapter": "不止管任务，还能造组件",
      "archetype": "dark-twist",
      "tone": "dark",
      "energy": "silence-break",
      "twistSpec": {
        "preCoolSec": 1.6,
        "silence1Sec": 1.85,
        "silence2Sec": 1.25,
        "riserSec": 1.2
      },
      "startSec": 33.5,
      "endSec": 40.0,
      "transition": "cross-breathe",
      "cameraMoves": ["vacuum-silence", "qmark-pop", "electric-rise", "cursor-flip"],
      "copyLines": ["这就是 Moot。", "这就是 Moot 吗？", "除了管任务", "还能造组件"],
      "sfx": [
        { "atSec": 35.35, "kind": "pop", "gain": 0.92 },
        { "atSec": 36.60, "kind": "riser", "gain": 0.96 },
        { "atSec": 37.80, "kind": "stamp", "gain": 0.94 },
        { "atSec": 38.75, "kind": "click", "gain": 0.92 }
      ]
    }
  ]
}
```

---

## 三、v4 字段枚举与 `validate_beat_sheet.py` 强制门禁

### 1. 合法枚举
- **`tone`**：
  - 高调母体：`ivory` | `light` | `mint` | `peach` | `blush` | `warm` | `indigo-pop`
  - 唯一反转 / 反差岛：`dark` | `cyber-cockpit` | `electric`
- **`energy`**：`normal` | `calm`（专注低通）| `pre-twist`（尾段 1.6s 扫频预冷）| `silence-break`（五步双段静音）| `peak`（高潮换挡激励）| `closing`（渐柔收尾）
- **`transition`**：
  - 通用空间转场：`none` | `whip-left` | `whip-up` | `zoom-through` | `panel-wipe` | `radial-punch` | `card-fly-in` | `dot-eyes-zoom` | `slide-momentum` | `cross-breathe`
  - **强动机物理转场**（必须填写非空 `transitionAnchor`）：`morph-element` | `barcode-wipe` | `aperture-iris` | `themed-door-open`
  - *(兼容旧名 `door-slide` / `shutter-iris` 会在 v4 校验中强制要求 `transitionAnchor` 并发出升级警告)*
- **`archetype`**：
  - `story-hook` | `macro-hook` | `metric-flash` | `symbol-hook` | `micro-pain` | `workspace-macro` | `camera-workspace` | `tilted-workspace` | `mini-turn` | `multi-agent-relay` | `odometer-training` | `permission-badge` | `proactive-alert` | `macro-keyboard` | `dark-twist` | `prompt-burst` | `cockpit-world` | `visual-callback` | `library-loop` | `hero-3d-insert` | `closing-brand`
- **可选扩展字段**：
  - `miniTurn: true`：标记微型叙事转折镜；
  - `transitionAnchor: "前镜工牌底部条形码"`：说明强动机转场的物理承接物；
  - `callbackScenes: ["s02_workspace", "s05_conflict", ...]`：在 `visual-callback` 回收墙中显式声明回收的前序真实场景；
  - `doorStyle: "frost-glass" | "cobalt-gate" | "mint-shutter"`：当使用 `themed-door-open` / `panel-wipe` 时定制门面材质。

### 2. v4 `validate_beat_sheet.py` 强制拦截门禁（0 ERROR 才允许渲染）
1. **拍点网格**：所有 `startSec`/`endSec` 精确为 `0.5s` 整数倍，无缝覆盖 `[0.0, durationSec]`；
2. **开场明亮 + 暗色可控**：第 1 镜严禁暗黑；全片暗色占比 `≤ 25%`，`dark-twist` 最多 1 个；
3. **禁止痛点数据 PPT 开场**：开场连续 `metric-flash` 超过 `2` 镜直接报错拦截（推荐 ≤ 1 镜）；
4. **转场动机强门禁**：调用 `barcode-wipe` / `aperture-iris` / `themed-door-open` / `morph-element` / `door-slide` / `shutter-iris` 时若缺少 `transitionAnchor`，直接 **ERROR 拦截**！
5. **五步大反转与高潮兑现门禁**：
   - `dark-twist` 时长必须 **`≥ 6.0s`**（保证双段静音 + 渐亮爬坡 + 光标翻牌完整呼吸）且 `energy == "silence-break"`；
   - `dark-twist` 之后、`closing-brand` 之前，必须存在 **≥ 2 个高潮兑现镜**（含不同 `tone`/形态或至少 1 个视觉回收墙），杜绝反转后只给 1 张单薄卡片！
6. **微型转折校验**：全片 `≥ 40s` 时，若前半场无 `miniTurn: true` 或 `archetype == "mini-turn"`，发出强警告；
7. **口语短句门禁**：单条 `copyLine` 硬上限 `≤ 18` 字（超过报错），理想 `≤ 12` 字；
8. **真实工作台截图校验**：自动读取同目录 `02-原始素材/product-truth.json`，若 `screens` 为空或全部是 `login` 登录页截图，发出强警告提醒补充登录后工作台深采图！
