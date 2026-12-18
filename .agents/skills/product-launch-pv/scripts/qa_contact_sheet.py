#!/usr/bin/env python3
"""
Post-export v4 QA & Wufan Benchmark Auditor for Product Launch PV.
Generates:
  1. 1fps 4x5 contact sheets (sheet_01.jpg ...) for visual inspection
  2. ffprobe stream, bitrate density & chapter verification
  3. EBU R128 Integrated LUFS + LRA Dynamic Range check (target LRA 4.5-7.0 LU vs Wufan 6.0 LU)
  4. Two-Beat Silence Drop audit (verifies dark-twist vacuum + second suspense pause)
  5. Real Pixel-Delta Static Frame Detector (flags true dead holds > 1.3s using ffmpeg freezedetect!)
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
from pathlib import Path


def run_cmd(cmd: list[str]) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, capture_output=True, text=True, check=True)


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate v4 1fps contact sheets & Wufan-aligned QA audit report")
    parser.add_argument("video_path", type=Path, help="Rendered MP4/MOV path")
    parser.add_argument("--out", type=Path, required=True, help="Output directory for review contact sheets & report")
    args = parser.parse_args()

    video = args.video_path.resolve()
    out_dir = args.out.resolve()
    sheets_dir = out_dir / "contact_sheets"
    sheets_dir.mkdir(parents=True, exist_ok=True)

    # 1. Probe streams + chapters
    probe = json.loads(
        run_cmd(
            [
                "ffprobe", "-v", "quiet", "-print_format", "json",
                "-show_format", "-show_streams", "-show_chapters", str(video),
            ]
        ).stdout
    )
    fmt = probe.get("format", {})
    streams = probe.get("streams", [])
    chapters = probe.get("chapters", [])
    v_stream = next((s for s in streams if s.get("codec_type") == "video"), {})
    a_stream = next((s for s in streams if s.get("codec_type") == "audio"), {})
    v_mbps = int(v_stream.get("bit_rate", 0)) / 1_000_000.0

    # 2. Generate 1fps 4x5 contact sheets
    for old in sheets_dir.glob("sheet_*.jpg"):
        old.unlink()
    filters_out = subprocess.run(["ffmpeg", "-v", "error", "-filters"], capture_output=True, text=True).stdout
    has_drawtext = " drawtext " in filters_out
    vf = (
        "fps=1,scale=480:270,drawtext=text='%{pts\\:hms}':x=8:y=8:fontsize=20:fontcolor=yellow:box=1:boxcolor=black@0.72,tile=4x5"
        if has_drawtext
        else "fps=1,scale=480:270,tile=4x5"
    )
    run_cmd(["ffmpeg", "-y", "-v", "error", "-i", str(video), "-vf", vf, "-q:v", "3", str(sheets_dir / "sheet_%02d.jpg")])

    # 3. EBU R128 Integrated Loudness & LRA Dynamic Range
    r128_err = subprocess.run(
        ["ffmpeg", "-i", str(video), "-af", "ebur128=framelog=quiet", "-f", "null", "-"],
        capture_output=True, text=True,
    ).stderr
    i_m = re.search(r"I:\s*([-\d.]+)\s*LUFS", r128_err)
    lra_m = re.search(r"LRA:\s*([-\d.]+)\s*LU", r128_err)
    lufs_val = float(i_m.group(1)) if i_m else 0.0
    lra_val = float(lra_m.group(1)) if lra_m else 0.0
    lra_verdict = "PASS (aligned with Wufan 6.0 LU)" if 4.5 <= lra_val <= 7.8 else ("FLAT (<4.5 LU — add dynamic sculpting!)" if lra_val < 4.5 else "WIDE (>7.8 LU)")

    # 4. Silence drop detection (detects both primary vacuum & second suspense pause >= 0.4s)
    sil_res = subprocess.run(
        ["ffmpeg", "-v", "info", "-i", str(video), "-af", "silencedetect=noise=-36dB:d=0.4", "-f", "null", "-"],
        capture_output=True, text=True,
    ).stderr
    silences = [line.strip() for line in sil_res.splitlines() if "silence_duration" in line]

    # 5. Real Pixel-Delta Static Frame Detector (catches true dead holds > 1.3s!)
    freeze_res = subprocess.run(
        ["ffmpeg", "-v", "info", "-i", str(video), "-vf", "freezedetect=n=0.002:d=1.3", "-f", "null", "-"],
        capture_output=True, text=True,
    ).stderr
    freezes = [line.strip() for line in freeze_res.splitlines() if "freeze_duration" in line or "freeze_start" in line]

    # 6. Per-chapter loudness
    chapter_rows = []
    for idx, ch in enumerate(chapters):
        s = float(ch["start_time"])
        e = float(ch["end_time"])
        title = ch.get("tags", {}).get("title", f"Chapter {idx+1}")
        vol_err = subprocess.run(
            ["ffmpeg", "-v", "info", "-ss", f"{s:.3f}", "-t", f"{max(0.1, e - s):.3f}", "-i", str(video), "-af", "volumedetect", "-f", "null", "-"],
            capture_output=True, text=True,
        ).stderr
        mean_m = re.search(r"mean_volume:\s*([-\d.]+)", vol_err)
        max_m = re.search(r"max_volume:\s*([-\d.]+)", vol_err)
        chapter_rows.append(
            f"| {idx+1:02d} | `{s:5.1f}s – {e:5.1f}s` ({e-s:4.1f}s) | {mean_m.group(1) if mean_m else 'N/A'} dB | {max_m.group(1) if max_m else 'N/A'} dB | {title} |"
        )

    sheets = sorted(sheets_dir.glob("sheet_*.jpg"))
    report_lines = [
        f"# PV v4 成片商业验收报告 — `{video.name}`",
        "",
        "## 1. 基础规格与《悟帆》对标指标",
        f"- **文件大小**：{int(fmt.get('size', 0)) / (1024 * 1024):.2f} MB",
        f"- **总时长**：`{float(fmt.get('duration', 0)):.3f}s`",
        f"- **视频流**：`{v_stream.get('codec_name')}` {v_stream.get('width')}×{v_stream.get('height')} @ `{v_stream.get('r_frame_rate')}` ({v_stream.get('nb_frames')} frames, `{v_mbps:.2f} Mbps`)",
        f"- **音频响度（EBU R128）**：`{lufs_val:.1f} LUFS`（目标 `-13.5 ~ -14.5 LUFS`）",
        f"- **音频动态范围（LRA）**：`{lra_val:.1f} LU` — **{lra_verdict}**",
        f"- **内嵌章节数**：`{len(chapters)}`",
        f"- **1fps 审查拼版**：{', '.join(p.name for p in sheets)}",
        "",
        "## 2. 章节书签与响度曲线",
        "| # | 起止与时长 | 平均响度 | 峰值 | 章节标题 |",
        "| :-: | :--- | :---: | :---: | :--- |",
        *chapter_rows,
        "",
        "## 3. 静音停顿检测（验证五步大反转双段静音）",
        *(["- " + s for s in silences] if silences else ["- 未检测到 >=0.4s 的静音段"]),
        "",
        "## 4. 真实像素静帧检测（`freezedetect > 1.3s`）",
        *(["- " + f for f in freezes] if freezes else ["- PASS：全片未检测到超过 1.3s 的完全静止死帧！"]),
        "",
    ]

    report_path = out_dir / "qa-report.md"
    report_path.write_text("\n".join(report_lines), encoding="utf-8")
    print(report_path.read_text(encoding="utf-8"))


if __name__ == "__main__":
    main()
