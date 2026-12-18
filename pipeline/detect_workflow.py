#!/usr/bin/env python3
"""Auto-detect which of the 3 creator workflows an episode belongs to:
- Workflow A (voice-led-explainer): script/outline only, no narrated raw video -> local Qwen3-TTS
- Workflow B (demo-led-hybrid): narrated screen recording (no dominant human face) -> Qwen3-ASR + author voice
- Workflow C (talking-head-pro): on-camera talking-head video (dominant face detected or under 02-原始素材/talking/) -> Qwen3-ASR + author voice + Vision eye anchor + portrait/landscape support
"""

from __future__ import annotations

import argparse
import json
import statistics
import subprocess
import tempfile
from pathlib import Path

VIDEO_EXTS = {".mov", ".mp4", ".mkv", ".webm", ".m4v"}
FACE_BIN = Path(__file__).resolve().parent / "bin" / "detect_face_anchor"


def probe_video_info(video_path: Path) -> dict | None:
    cmd = [
        "ffprobe",
        "-v",
        "error",
        "-show_entries",
        "stream=codec_type,width,height,side_data_list:stream_tags=rotate",
        "-show_entries",
        "format=duration",
        "-of",
        "json",
        str(video_path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        return None
    data = json.loads(res.stdout or "{}")
    v_stream = next((s for s in data.get("streams", []) if s.get("codec_type") == "video"), None)
    a_stream = next((s for s in data.get("streams", []) if s.get("codec_type") == "audio"), None)
    if not v_stream or not a_stream:
        return None

    w = int(v_stream.get("width", 1920))
    h = int(v_stream.get("height", 1080))
    # Handle smartphone rotation metadata (displaymatrix / rotate tag)
    rot = 0
    tags = v_stream.get("tags") or {}
    if "rotate" in tags:
        rot = abs(int(float(tags["rotate"])))
    for sd in v_stream.get("side_data_list") or []:
        if "rotation" in sd:
            rot = abs(int(float(sd["rotation"])))
    if rot in (90, 270):
        w, h = h, w

    orientation = "portrait" if h > w else "landscape"
    return {
        "width": w,
        "height": h,
        "targetWidth": 1080 if orientation == "portrait" else 1920,
        "targetHeight": 1920 if orientation == "portrait" else 1080,
        "orientation": orientation,
        "durationSec": float(data.get("format", {}).get("duration", 0.0)),
    }


def detect_face_in_video(video_path: Path, duration_sec: float, samples: int = 3) -> dict:
    if not FACE_BIN.exists() or duration_sec <= 0.2:
        return {"detected": False, "faceAreaRatio": 0.0, "eyeCenter": None, "faceBox": None}

    with tempfile.TemporaryDirectory(prefix="face_probe_") as td:
        img_paths: list[str] = []
        for i in range(samples):
            frac = (i + 1) / (samples + 1)
            ts = max(0.1, duration_sec * frac)
            out_img = str(Path(td) / f"f{i}.jpg")
            subprocess.run(
                ["ffmpeg", "-y", "-v", "error", "-ss", f"{ts:.2f}", "-i", str(video_path), "-frames:v", "1", "-q:v", "4", out_img],
                check=False,
            )
            if Path(out_img).exists():
                img_paths.append(out_img)
        if not img_paths:
            return {"detected": False, "faceAreaRatio": 0.0, "eyeCenter": None, "faceBox": None}

        res = subprocess.run([str(FACE_BIN)] + img_paths, capture_output=True, text=True)
        if res.returncode != 0 or not res.stdout.strip():
            return {"detected": False, "faceAreaRatio": 0.0, "eyeCenter": None, "faceBox": None}
        reports = json.loads(res.stdout)

    valid = [r for r in reports if r.get("faceCount", 0) > 0 and r.get("eyeCenter")]
    if not valid:
        return {"detected": False, "faceAreaRatio": 0.0, "eyeCenter": None, "faceBox": None}

    med_area = round(statistics.median(r["faceAreaRatio"] for r in valid), 4)
    med_eye = {
        "x": round(statistics.median(r["eyeCenter"]["x"] for r in valid), 2),
        "y": round(statistics.median(r["eyeCenter"]["y"] for r in valid), 2),
    }
    med_box = {
        "x": round(statistics.median(r["faceBox"]["x"] for r in valid), 2),
        "y": round(statistics.median(r["faceBox"]["y"] for r in valid), 2),
        "w": round(statistics.median(r["faceBox"]["w"] for r in valid), 2),
        "h": round(statistics.median(r["faceBox"]["h"] for r in valid), 2),
    }
    return {
        "detected": med_area >= 0.018 and len(valid) >= max(1, (samples + 1) // 2),
        "faceAreaRatio": med_area,
        "eyeCenter": med_eye,
        "faceBox": med_box,
    }


def find_raw_videos(episode_dir: Path) -> list[tuple[Path, str]]:
    found: list[tuple[Path, str]] = []
    for sub_name, hint in [("02-原始素材/talking", "talking"), ("02-原始素材/raw", "raw"), ("02-原始素材", "raw")]:
        sub = episode_dir / sub_name
        if not sub.exists():
            continue
        for p in sorted(sub.iterdir()):
            if p.is_file() and p.suffix.lower() in VIDEO_EXTS:
                found.append((p, hint))
    return found


def detect(episode_dir: Path, force_workflow: str | None = None) -> dict:
    raw_candidates = find_raw_videos(episode_dir)
    narrated: list[tuple[Path, str, dict]] = []
    for p, hint in raw_candidates:
        info = probe_video_info(p)
        if info:
            narrated.append((p, hint, info))

    read_txt = episode_dir / "01-内容" / "read.txt"
    draft_md = episode_dir / "01-内容" / "draft.md"

    if narrated:
        primary, folder_hint, vinfo = narrated[0]
        face = detect_face_in_video(primary, vinfo["durationSec"])
        is_talking = (
            force_workflow == "talking-head-pro"
            or (force_workflow is None and (folder_hint == "talking" or face["detected"]))
        )
        wf = "talking-head-pro" if is_talking else "demo-led-hybrid"
        skill = ".agents/skills/talking-head-pro/SKILL.md" if is_talking else ".agents/skills/demo-led-hybrid/SKILL.md"
        reason = (
            f"Detected on-camera talking-head video ({vinfo['orientation']}, faceArea={face['faceAreaRatio']}): {primary.relative_to(episode_dir)}"
            if is_talking
            else f"Detected narrated screen recording ({vinfo['orientation']}): {primary.relative_to(episode_dir)}"
        )
        return {
            "workflow": wf,
            "reason": reason,
            "rawVideo": str(primary.relative_to(episode_dir)),
            "allRawVideos": [str(p.relative_to(episode_dir)) for p, _, _ in narrated],
            "orientation": vinfo["orientation"],
            "targetWidth": vinfo["targetWidth"],
            "targetHeight": vinfo["targetHeight"],
            "faceAnchor": face,
            "voicePolicy": "author-original-only",
            "skill": skill,
            "nextCommands": [
                f"pipeline/.venv/bin/python pipeline/ingest_screencast.py {episode_dir} --workflow {wf}",
                f"pipeline/.venv/bin/python pipeline/apply_edl.py {episode_dir}",
                f"pipeline/.venv/bin/python pipeline/compile_timeline.py {episode_dir}",
                f"pipeline/.venv/bin/python pipeline/validate_storyboard.py {episode_dir}",
                f"pipeline/.venv/bin/python pipeline/sfx.py {episode_dir}",
                f"node studio/build_episode.mjs {episode_dir}",
            ],
        }

    return {
        "workflow": "voice-led-explainer",
        "reason": "No narrated raw video found; using script-led local Qwen3-TTS workflow.",
        "hasReadTxt": read_txt.exists(),
        "hasDraftMd": draft_md.exists(),
        "orientation": "landscape",
        "targetWidth": 1920,
        "targetHeight": 1080,
        "voicePolicy": "local-qwen3-tts",
        "skill": ".agents/skills/voice-led-explainer/SKILL.md",
        "nextCommands": [
            f"pipeline/.venv/bin/python pipeline/script_to_lines.py {episode_dir}",
            f"pipeline/.venv/bin/python pipeline/tts.py {episode_dir}",
            f"pipeline/.venv/bin/python pipeline/align.py {episode_dir}",
            f"pipeline/.venv/bin/python pipeline/compile_timeline.py {episode_dir}",
            f"pipeline/.venv/bin/python pipeline/validate_storyboard.py {episode_dir}",
            f"pipeline/.venv/bin/python pipeline/sfx.py {episode_dir}",
            f"node studio/build_episode.mjs {episode_dir}",
        ],
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Auto-route an episode into Workflow A, B, or C")
    parser.add_argument("episode_dir", type=Path, help="Episode directory")
    parser.add_argument("--force", choices=["voice-led-explainer", "demo-led-hybrid", "talking-head-pro"], default=None)
    parser.add_argument("--write", action="store_true", help="Write 03-制作/workflow.json")
    args = parser.parse_args()

    info = detect(args.episode_dir, force_workflow=args.force)
    if args.write:
        out = args.episode_dir / "03-制作" / "workflow.json"
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(info, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print(json.dumps(info, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
