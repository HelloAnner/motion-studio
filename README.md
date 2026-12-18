# Motion Studio

Code-driven motion graphics, deterministic video production pipeline, and modular Agent Skills built on **HyperFrames + GSAP + FFmpeg + local Qwen3 speech models**.

Instead of static slide decks or opaque cloud generators, every frame is authored as deterministic HTML/CSS/SVG/GSAP motion, compiled against word-level audio timestamps or beat grids, validated by mechanical gates, and rendered deterministically to 1080p/30fps (or 60fps) H.264 masters.

---

## Visual Showcase

### 1. Product Launch PV (`product-launch-pv` v4)
Zero-voiceover, music-synced launch films featuring high-key tactile styling, inside-the-UI camera travel, full-bleed 3D macro props, a five-step two-beat silence twist, and dynamic loudness sculpting (`LRA 5.4 LU`).

| Mini-Turn Contrast Hook | Full-Bleed 3D Macro Mechanical Keyboard |
| :---: | :---: |
| ![Mini-Turn Hook](docs/screenshots/pv-01-mini-turn.jpg) | ![Full-Bleed 3D Keyboard](docs/screenshots/pv-02-keyboard.jpg) |
| **Five-Step Silence Twist & Cursor Flip** | **High-Key Interactive Release Gate** |
| ![Grand Silence Twist](docs/screenshots/pv-03-twist.jpg) | ![Release Gate](docs/screenshots/pv-04-release-gate.jpg) |

### 2. Voice-Led Editorial Explainer (`voice-led-explainer` + `editorial-director`)
Word-aligned Chinese/English tech explainers alternating 8 non-PPT shot grammars on a warm-paper editorial design system (`kinetic-type`, `desk-collage`, `data-story`, `scale-metaphor`, `web-spotlight`, `live-ui`, `split-compare`, `breathing-beat`).

| Editorial Illustration & Desk Collage | 24h Autonomous Workflow Diorama |
| :---: | :---: |
| ![Editorial Collage](docs/screenshots/explainer-01-collage.jpg) | ![Autonomous Workflow](docs/screenshots/explainer-02-agent.jpg) |
| **Warm-Paper Data Contrast Story** | **Architectural Cutaway Visual Metaphor** |
| ![Data Story](docs/screenshots/explainer-03-data.jpg) | ![Security Vault Cutaway](docs/screenshots/explainer-04-vault.jpg) |

---

## Four-Route Production Architecture

Run `pipeline/detect_workflow.py <episode_dir>` to inspect source media and route production automatically:

| Route | Workflow Skill | Core Mechanism |
| :---: | :--- | :--- |
| **A** | `voice-led-explainer` | Script → local Qwen3-TTS → Qwen3-ForcedAligner word timestamps → semantic anchor compilation → HyperFrames multi-grammar render |
| **B** | `demo-led-hybrid` | Raw narrated screencast → vocal studio polish → local Qwen3-ASR → smart text rough-cut → camera zoom + B-roll motion interleaving (preserves original human voice) |
| **C** | `talking-head-pro` | Raw talking-head camera clip (`16:9` or `9:16`) → Apple Vision dual-eye anchor tracking (`detect_face_anchor.swift`) → jump-cut polish + evidence cards + B-roll |
| **D** | `product-launch-pv` | Zero-voiceover launch PV → logged-in workspace capture → story-arc + motivated transitions + five-step silence twist + dynamic BGM sculptor (`synth_pv_audio.py`) + pixel-delta QA |

---

## Repository Layout

```text
.
├── pipeline/                 # Python/Node/Swift audio, alignment, capture & QA engines
│   ├── detect_workflow.py    # 4-route media & aspect-ratio auto-classifier
│   ├── tts.py                # Local Qwen3-TTS synthesis
│   ├── align.py              # Local Qwen3-ForcedAligner word-level timestamps
│   ├── compile_timeline.py   # Semantic anchor -> deterministic timeline compiler
│   ├── validate_storyboard.py# Mechanical anti-PPT grammar & pacing gate
│   ├── ingest_screencast.py  # Screencast activity & vocal ingestion
│   ├── apply_edl.py          # Edit-decision-list rough-cut engine
│   ├── detect_face_anchor.swift # macOS Vision eye-tracking anchor source
│   ├── sfx.py                # Procedural UI & editorial foley synthesis
│   └── capture_web.mjs       # 2x Retina DOM-anchored web evidence capture
├── studio/                   # Shared HyperFrames runtime & warm-paper visual foundation
│   ├── build_episode.mjs     # Episode bundler for deterministic HyperFrames render
│   ├── lib/primitives.js     # Reusable motion primitives
│   └── theme/warm-paper.css  # Warm-stone editorial visual tokens
├── principle/                # Reusable directing, storyboard grammar & QA craft guides
├── .agents/skills/           # 22 modular local skills (text specs, scripts & templates)
└── docs/screenshots/         # Curated showcase stills for this README
```

---

## Local Skills Catalog (`.agents/skills/`)

### End-to-End Video Pipelines
- **`product-launch-pv`** — Zero-voiceover commercial launch PV engine (story-arc framing, inside-the-UI macro camera, motivated transitions, full-bleed 3D keyboard, 5-step silence twist, dynamic LRA audio sculptor, pixel-delta QA)
- **`voice-led-explainer`** — Script + local TTS + forced-alignment animated explainer pipeline
- **`demo-led-hybrid`** — Narrated screencast rough-cut & B-roll hybrid director
- **`talking-head-pro`** — Talking-head eye-anchored punch-in, evidence cards & B-roll pipeline
- **`editorial-director`** — 8-grammar anti-PPT storyboard director & validator
- **`brand-launch-video-star`** — Fast 15–30s brand marketing film blueprint

### Motion Craft & Animation Principles
- **`disney-animation-rule-skill`** — Disney's 12 animation principles translated into procedural motion engineering rules
- **`pixel2motion`** — Raster logo → smooth vector SVG → choreographed standalone JS/HTML reveal with quantitative motion QA

### Single-Shot Motion & Visual Effect Renderers
- **`3d-chladni-render`** · **`claude-typer`** · **`colorize`** · **`fisheye-motion`** · **`light-spotlight-render`** · **`perspective-illusion`** · **`printed-curtain-render`** · **`procedural-fish-render`** · **`remotion-3d-ticker`** · **`remotion-candlestick`** · **`remotion-vinyl-player`** · **`ruler-progress-render`** · **`threejs-earth-render`** · **`wechat-2d-render`**

---

## Quick Start

### Prerequisites
- macOS / Linux with **Node.js 20+**, **Python 3.11+**, and **FFmpeg / FFprobe**
- For local speech pipelines (Routes A–C): MLX / PyTorch Python environment inside `pipeline/.venv`
- For `product-launch-pv` offline rendering: place your licensed CJK/Mono fonts in `.agents/skills/product-launch-pv/assets/fonts/` and optional BGM tracks in `02-原始素材/bgm/` (large binary media & font files are intentionally gitignored)

### Install Studio Dependencies
```bash
cd studio
npm install
```

### Run the Product Launch PV v4 Pipeline
```bash
# 1. Initialize a new project workspace
node .agents/skills/product-launch-pv/scripts/init_pv_project.mjs \
  projects/demo/D-product-launch-pv_demo \
  --title "Acme · Launch Film" --brand "Acme" --url "https://app.example.com"

# 2. Validate beat-sheet against v4 cinema gates (transitions, twist, pacing)
python3 .agents/skills/product-launch-pv/scripts/validate_beat_sheet.py \
  projects/demo/D-product-launch-pv_demo

# 3. Sculpt dynamic -13.5 LUFS / LRA 5.0–6.5 LU audio master
python3 .agents/skills/product-launch-pv/scripts/synth_pv_audio.py \
  projects/demo/D-product-launch-pv_demo

# 4. Bundle offline HyperFrames project & inspect keyframe/transition sheets
node .agents/skills/product-launch-pv/scripts/build_pv_bundle.mjs \
  projects/demo/D-product-launch-pv_demo
node .agents/skills/product-launch-pv/scripts/render_pv_master.mjs \
  projects/demo/D-product-launch-pv_demo --snapshot-only --check-transitions

# 5. Render deterministic 1080p master with chapter bookmarks & run QA audit
node .agents/skills/product-launch-pv/scripts/render_pv_master.mjs \
  projects/demo/D-product-launch-pv_demo --version v1
python3 .agents/skills/product-launch-pv/scripts/qa_contact_sheet.py \
  projects/demo/D-product-launch-pv_demo/04-交付/*_v1.mp4 \
  --out projects/demo/D-product-launch-pv_demo/03-制作/review/v1_qa
```

---

## License

Code, templates, and skill definitions in this repository are released for educational and creative automation use. Third-party render templates referenced by individual single-shot skills retain their respective upstream licenses.
