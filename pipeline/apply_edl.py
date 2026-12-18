#!/usr/bin/env python3
"""Apply 03-制作/edl.json to raw screen recording + polished author audio:
- Produces frame-accurate 1080p@30fps edited-aroll.mp4 (dense keyframes for HyperFrames)
- Produces seamless click-free master-voice.wav (author real voice ONLY) + waveform.json
- Remaps word-level alignment.json, edited-screen-log.json, and 04-交付/正片.srt into the edited timeline.
"""

from __future__ import annotations

import argparse
import json
import subprocess
from pathlib import Path

import numpy as np
import soundfile as sf

from align import format_srt_time, split_subtitle_clauses


def compute_waveform_json(audio: np.ndarray, sr: int, hz: int = 10) -> dict:
    hop = max(1, int(sr / hz))
    bins: list[float] = []
    for i in range(0, len(audio), hop):
        chunk = audio[i : i + hop]
        rms = float(np.sqrt(np.mean(chunk * chunk))) if len(chunk) else 0.0
        bins.append(round(rms, 5))
    peak = max(bins) if bins else 1.0
    norm = [round(min(1.0, b / peak), 4) if peak > 1e-6 else 0.0 for b in bins]
    return {"hz": hz, "durationSec": round(len(audio) / sr, 4), "rms": norm}


def main() -> None:
    parser = argparse.ArgumentParser(description="Apply EDL rough cut to screencast & remap word timestamps")
    parser.add_argument("episode_dir", type=Path, help="Episode directory")
    parser.add_argument("--fps", type=int, default=30)
    args = parser.parse_args()

    ep = args.episode_dir.resolve()
    prod = ep / "03-制作"
    edl = json.loads((prod / "edl.json").read_text(encoding="utf-8"))
    raw_tr = json.loads((prod / "raw-transcript.json").read_text(encoding="utf-8"))
    screen_log = json.loads((prod / "screen-log.json").read_text(encoding="utf-8"))

    raw_video = ep / edl["rawVideo"]
    polished_wav = prod / "audio" / "raw-polished.wav"
    if not raw_video.exists():
        raise FileNotFoundError(f"Missing raw video: {raw_video}")
    if not polished_wav.exists():
        raise FileNotFoundError(f"Missing polished audio: {polished_wav}")

    active_segs = [s for s in edl.get("segments", []) if s.get("mode", "keep") in ("keep", "speed")]
    if not active_segs:
        raise ValueError("EDL contains no active keep/speed segments")

    workflow = edl.get("workflow", "demo-led-hybrid")
    orientation = edl.get("orientation", "landscape")
    target_w = int(edl.get("targetWidth", 1080 if orientation == "portrait" else 1920))
    target_h = int(edl.get("targetHeight", 1920 if orientation == "portrait" else 1080))
    face_anchor = edl.get("faceAnchor", raw_tr.get("faceAnchor", {}))

    fade_s = float(edl.get("crossfadeMs", 20)) / 1000.0
    fc_parts: list[str] = []
    v_labels: list[str] = []
    a_labels: list[str] = []

    out_cursor_sec = 0.0
    mapped_segments: list[dict] = []
    cut_seams_sec: list[float] = []

    for idx, seg in enumerate(active_segs):
        s0 = float(seg["srcStartSec"])
        s1 = float(seg["srcEndSec"])
        if s1 <= s0 + 0.04:
            continue
        mode = seg.get("mode", "keep")
        rate = float(seg.get("rate", 1.0)) if mode == "speed" else 1.0
        mute_audio = bool(seg.get("muteAudio", mode == "speed"))
        out_dur = (s1 - s0) / rate

        vl = f"[v{idx}]"
        al = f"[a{idx}]"
        if workflow == "talking-head-pro":
            # Full-bleed crop with subtle cinematic contrast/color polish (no black letterbox bars!)
            geom = (
                f"scale={target_w}:{target_h}:force_original_aspect_ratio=increase,"
                f"crop={target_w}:{target_h},"
                f"eq=contrast=1.04:saturation=1.05:brightness=0.01"
            )
        else:
            geom = (
                f"scale={target_w}:{target_h}:force_original_aspect_ratio=decrease,"
                f"pad={target_w}:{target_h}:(ow-iw)/2:(oh-ih)/2:color=#141416"
            )
        v_filter = (
            f"[0:v]trim=start={s0:.4f}:end={s1:.4f},setpts=(PTS-STARTPTS)/{rate:.4f},"
            f"{geom},fps={args.fps},format=yuv420p{vl}"
        )
        fc_parts.append(v_filter)

        if mute_audio:
            a_filter = f"anullsrc=r=48000:cl=mono,atrim=duration={out_dur:.4f},asetpts=PTS-STARTPTS{al}"
        else:
            f_in = min(fade_s, out_dur * 0.25)
            f_out_start = max(0.0, out_dur - f_in)
            atempo_chain = ""
            if abs(rate - 1.0) > 0.01:
                r_left = rate
                while r_left > 2.0:
                    atempo_chain += ",atempo=2.0"
                    r_left /= 2.0
                atempo_chain += f",atempo={r_left:.4f}"
            a_filter = (
                f"[1:a]atrim=start={s0:.4f}:end={s1:.4f},asetpts=PTS-STARTPTS"
                f"{atempo_chain},afade=t=in:st=0:d={f_in:.4f},afade=t=out:st={f_out_start:.4f}:d={f_in:.4f}{al}"
            )
        fc_parts.append(a_filter)
        v_labels.append(vl)
        a_labels.append(al)

        if idx > 0:
            cut_seams_sec.append(round(out_cursor_sec, 3))

        mapped_segments.append(
            {
                **seg,
                "outStartSec": round(out_cursor_sec, 4),
                "outEndSec": round(out_cursor_sec + out_dur, 4),
                "outDurationSec": round(out_dur, 4),
            }
        )
        out_cursor_sec += out_dur

    n = len(v_labels)
    fc_parts.append(f"{''.join(v_labels)}concat=n={n}:v=1:a=0[vout]")
    fc_parts.append(f"{''.join(a_labels)}concat=n={n}:v=0:a=1[aout]")
    filter_complex = ";".join(fc_parts)

    video_dir = prod / "video"
    video_dir.mkdir(parents=True, exist_ok=True)
    out_video = video_dir / "edited-aroll.mp4"
    out_voice = prod / "audio" / "master-voice.wav"

    print(f"[apply_edl] Rendering {n} segments ({out_cursor_sec:.2f}s @ {args.fps}fps) -> {out_video.name} + master-voice.wav ...")
    cmd = [
        "ffmpeg",
        "-y",
        "-v",
        "error",
        "-i",
        str(raw_video),
        "-i",
        str(polished_wav),
        "-filter_complex",
        filter_complex,
        "-map",
        "[vout]",
        "-c:v",
        "libx264",
        "-preset",
        "fast",
        "-crf",
        "18",
        "-g",
        "15",
        "-pix_fmt",
        "yuv420p",
        "-an",
        str(out_video),
        "-map",
        "[aout]",
        "-c:a",
        "pcm_s16le",
        "-ar",
        "48000",
        "-ac",
        "1",
        str(out_voice),
    ]
    subprocess.run(cmd, check=True)

    # Compute real output duration & waveform.json
    wav_data, sr = sf.read(str(out_voice), dtype="float32")
    total_ms = round(len(wav_data) * 1000.0 / sr, 1)
    wf = compute_waveform_json(wav_data, sr)
    (prod / "audio" / "waveform.json").write_text(json.dumps(wf, indent=2) + "\n", encoding="utf-8")

    # Remap every utterance & word timestamp from raw timeline -> edited timeline
    def map_time_ms(src_ms: float) -> float | None:
        src_s = src_ms / 1000.0
        for ms in mapped_segments:
            if ms["mode"] == "keep" and ms["srcStartSec"] - 0.05 <= src_s <= ms["srcEndSec"] + 0.05:
                clamped = max(ms["srcStartSec"], min(ms["srcEndSec"], src_s))
                return round((ms["outStartSec"] + (clamped - ms["srcStartSec"])) * 1000.0, 1)
        return None

    aligned_lines: list[dict] = []
    all_subtitles: list[dict] = []
    for u in raw_tr.get("utterances", []):
        mid = (u["startMs"] + u["endMs"]) / 2.0
        if map_time_ms(mid) is None:
            continue
        remapped_words = []
        for w in u.get("words", []):
            ws = map_time_ms(w["startMs"])
            we = map_time_ms(w["endMs"])
            if ws is not None and we is not None:
                remapped_words.append({"text": w["text"], "startMs": ws, "endMs": max(ws, we)})
        ls = remapped_words[0]["startMs"] if remapped_words else map_time_ms(u["startMs"])
        le = remapped_words[-1]["endMs"] if remapped_words else map_time_ms(u["endMs"])
        if ls is None or le is None:
            continue
        lid = f"L{len(aligned_lines)+1:03d}"
        line_obj = {
            "id": lid,
            "sourceUtterance": u["id"],
            "chapter": "",
            "text": u["text"],
            "startMs": ls,
            "endMs": max(ls + 120.0, le),
            "durationMs": round(max(120.0, le - ls), 1),
            "screenActivity": u.get("screenActivity", 0.0),
            "screenHint": u.get("screenHint", "active-ui"),
            "words": remapped_words,
        }
        aligned_lines.append(line_obj)
        all_subtitles.extend(split_subtitle_clauses(line_obj))

    alignment = {
        "workflow": workflow,
        "orientation": orientation,
        "width": target_w,
        "height": target_h,
        "faceAnchor": face_anchor,
        "voicePolicy": "author-original-only",
        "asrModel": raw_tr.get("asrModel"),
        "alignerModel": raw_tr.get("alignerModel"),
        "durationMs": total_ms,
        "sampleRate": sr,
        "lines": aligned_lines,
        "subtitles": all_subtitles,
    }
    (prod / "alignment.json").write_text(json.dumps(alignment, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # Export remapped screen-log with cut seams & speed ramps for Director AI
    edited_screen_log = {
        "workflow": workflow,
        "orientation": orientation,
        "targetWidth": target_w,
        "targetHeight": target_h,
        "faceAnchor": face_anchor,
        "durationSec": round(total_ms / 1000.0, 3),
        "cutSeamsSec": cut_seams_sec,
        "speedRamps": [m for m in mapped_segments if m["mode"] == "speed"],
        "segments": mapped_segments,
        "lines": [
            {
                "id": l["id"],
                "startSec": round(l["startMs"] / 1000.0, 2),
                "endSec": round(l["endMs"] / 1000.0, 2),
                "screenActivity": l["screenActivity"],
                "screenHint": l["screenHint"],
                "text": l["text"],
            }
            for l in aligned_lines
        ],
    }
    (prod / "edited-screen-log.json").write_text(json.dumps(edited_screen_log, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # Export SRT
    deliver = ep / "04-交付"
    deliver.mkdir(parents=True, exist_ok=True)
    srt_lines: list[str] = []
    for i, sub in enumerate(all_subtitles, 1):
        srt_lines.append(str(i))
        srt_lines.append(f"{format_srt_time(sub['startMs'])} --> {format_srt_time(sub['endMs'])}")
        srt_lines.append(sub["text"])
        srt_lines.append("")
    (deliver / "正片.srt").write_text("\n".join(srt_lines), encoding="utf-8")

    print(f"[apply_edl] Wrote {out_video}, master-voice.wav ({total_ms/1000:.2f}s), alignment.json ({len(aligned_lines)} lines), {len(cut_seams_sec)} cut seams")


if __name__ == "__main__":
    main()
