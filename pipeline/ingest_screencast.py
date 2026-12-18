#!/usr/bin/env python3
"""Ingest a narrated screen recording (Workflow B):
1. Extract & studio-polish author voice via ffmpeg (no TTS replacement).
2. Detect silences & screen motion activity per 0.5s bucket.
3. Transcribe with local MLX Qwen3-ASR-1.7B-8bit + align word timestamps via Qwen3-ForcedAligner-0.6B-8bit.
4. Export raw-transcript.json, screen-log.json, per-utterance preview frames, and an initial auto-trimmed edl.json.
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
from pathlib import Path

import numpy as np
import soundfile as sf

from detect_workflow import detect_face_in_video, probe_video_info

DEFAULT_ASR_MODEL = "mlx-community/Qwen3-ASR-1.7B-8bit"
DEFAULT_ALIGNER_MODEL = "mlx-community/Qwen3-ForcedAligner-0.6B-8bit"
VIDEO_EXTS = {".mov", ".mp4", ".mkv", ".webm", ".m4v"}


def find_primary_video(episode_dir: Path, explicit: Path | None) -> tuple[Path, str]:
    if explicit:
        return explicit.resolve(), "explicit"
    for sub_name, hint in [("02-原始素材/talking", "talking"), ("02-原始素材/raw", "raw"), ("02-原始素材", "raw")]:
        sub = episode_dir / sub_name
        if sub.exists():
            for p in sorted(sub.iterdir()):
                if p.is_file() and p.suffix.lower() in VIDEO_EXTS:
                    return p, hint
    raise FileNotFoundError(f"No raw video found under {episode_dir}/02-原始素材/(raw|talking)/")


def probe_video(video_path: Path) -> dict:
    cmd = [
        "ffprobe",
        "-v",
        "error",
        "-show_entries",
        "stream=codec_type,width,height,r_frame_rate,sample_rate,channels",
        "-show_entries",
        "format=duration",
        "-of",
        "json",
        str(video_path),
    ]
    out = subprocess.check_output(cmd, text=True)
    data = json.loads(out)
    v_stream = next((s for s in data.get("streams", []) if s.get("codec_type") == "video"), {})
    a_stream = next((s for s in data.get("streams", []) if s.get("codec_type") == "audio"), None)
    if not a_stream:
        raise RuntimeError(f"Video has no audio track: {video_path}")
    fps_str = v_stream.get("r_frame_rate", "30/1")
    num, den = (fps_str.split("/") + ["1"])[:2]
    fps = round(float(num) / max(1.0, float(den)), 3)
    return {
        "width": int(v_stream.get("width", 1920)),
        "height": int(v_stream.get("height", 1080)),
        "fps": fps,
        "durationSec": float(data["format"]["duration"]),
        "audioSampleRate": int(a_stream.get("sample_rate", 48000)),
    }


def extract_and_polish_audio(video_path: Path, polished_wav: Path, asr_wav: Path, workflow: str = "demo-led-hybrid") -> None:
    polished_wav.parent.mkdir(parents=True, exist_ok=True)
    # Studio voice polish: strip rumble, gentle denoise, vocal presence EQ for talking-head, compressor, -16 LUFS
    if workflow == "talking-head-pro":
        af = (
            "highpass=f=85,"
            "afftdn=nf=-24,"
            "equalizer=f=3000:width_type=o:width=1.2:g=2.4,"
            "acompressor=threshold=-20dB:ratio=2.5:attack=10:release=120:makeup=2,"
            "loudnorm=I=-16:TP=-1.5:LRA=11"
        )
    else:
        af = (
            "highpass=f=80,"
            "afftdn=nf=-25,"
            "acompressor=threshold=-20dB:ratio=2.4:attack=10:release=120:makeup=2,"
            "loudnorm=I=-16:TP=-1.5:LRA=11"
        )
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", str(video_path), "-vn", "-af", af, "-ar", "48000", "-ac", "1", str(polished_wav)],
        check=True,
    )
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", str(polished_wav), "-ar", "16000", "-ac", "1", str(asr_wav)],
        check=True,
    )


def detect_silences(wav_path: Path, noise_db: float = -34.0, min_dur: float = 0.65) -> list[dict]:
    cmd = [
        "ffmpeg",
        "-hide_banner",
        "-i",
        str(wav_path),
        "-af",
        f"silencedetect=noise={noise_db}dB:d={min_dur}",
        "-f",
        "null",
        "-",
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    silences: list[dict] = []
    cur_start: float | None = None
    for line in (res.stderr or "").splitlines():
        m_start = re.search(r"silence_start:\s*([0-9.]+)", line)
        if m_start:
            cur_start = float(m_start.group(1))
        m_end = re.search(r"silence_end:\s*([0-9.]+)\s*\|\s*silence_duration:\s*([0-9.]+)", line)
        if m_end and cur_start is not None:
            silences.append(
                {
                    "startSec": round(cur_start, 3),
                    "endSec": round(float(m_end.group(1)), 3),
                    "durationSec": round(float(m_end.group(2)), 3),
                }
            )
            cur_start = None
    return silences


def analyze_screen_activity(video_path: Path, duration_sec: float, sample_fps: float = 2.0) -> list[dict]:
    """Compute lightweight grayscale frame-diff activity score per 0.5s bucket."""
    w, h = 160, 90
    cmd = [
        "ffmpeg",
        "-v",
        "error",
        "-i",
        str(video_path),
        "-vf",
        f"fps={sample_fps},scale={w}:{h},format=gray",
        "-f",
        "rawvideo",
        "-",
    ]
    raw = subprocess.check_output(cmd)
    frame_bytes = w * h
    n_frames = len(raw) // frame_bytes
    if n_frames == 0:
        return []
    frames = np.frombuffer(raw[: n_frames * frame_bytes], dtype=np.uint8).reshape(n_frames, h, w).astype(np.float32)

    buckets: list[dict] = []
    step = 1.0 / sample_fps
    for i in range(n_frames):
        diff = float(np.mean(np.abs(frames[i] - frames[i - 1]))) / 255.0 if i > 0 else 0.0
        # Normalize visually: typical cursor/typing ~0.004-0.02, page switch >0.05
        score = round(min(1.0, diff * 18.0), 4)
        state = "active-ui" if score >= 0.045 else "static"
        buckets.append(
            {
                "tSec": round(i * step, 2),
                "endSec": round(min(duration_sec, (i + 1) * step), 2),
                "activity": score,
                "state": state,
            }
        )
    return buckets


def build_speech_chunks(duration_sec: float, silences: list[dict], max_chunk_sec: float = 24.0) -> list[tuple[float, float]]:
    """Convert silence spans into speech chunks suitable for Qwen3-ASR + ForcedAligner."""
    voiced: list[tuple[float, float]] = []
    cursor = 0.0
    for s in silences:
        s0, s1 = s["startSec"], s["endSec"]
        if s0 - cursor >= 0.25:
            voiced.append((max(0.0, cursor - 0.08), min(duration_sec, s0 + 0.08)))
        cursor = max(cursor, s1)
    if duration_sec - cursor >= 0.25:
        voiced.append((max(0.0, cursor - 0.08), duration_sec))
    if not voiced:
        voiced = [(0.0, duration_sec)]

    # Split any overly long continuous monologue chunk into <= max_chunk_sec slices
    final_chunks: list[tuple[float, float]] = []
    for a, b in voiced:
        cur = a
        while b - cur > max_chunk_sec:
            final_chunks.append((round(cur, 3), round(cur + max_chunk_sec, 3)))
            cur += max_chunk_sec
        if b - cur >= 0.2:
            final_chunks.append((round(cur, 3), round(b, 3)))
    return final_chunks


def split_chunk_into_sentences(text: str, words: list[dict], chunk_start_ms: float, chunk_end_ms: float) -> list[dict]:
    """Split a transcribed chunk into sentence utterances using punctuation & aligned word timestamps."""
    parts = [p.strip() for p in re.split(r"(?<=[。！？!?])", text.strip()) if p.strip()]
    if len(parts) <= 1 or not words:
        return [{"text": text.strip(), "startMs": round(chunk_start_ms, 1), "endMs": round(chunk_end_ms, 1), "words": words}]

    out: list[dict] = []
    w_idx = 0
    n_w = len(words)
    for pi, part in enumerate(parts):
        compact = "".join(ch for ch in part if ch not in "，。！？；：、,.!?;: \t\n").lower()
        target = max(1, len(compact))
        s_words: list[dict] = []
        matched = 0
        while w_idx < n_w and (matched < target or pi == len(parts) - 1):
            w = words[w_idx]
            s_words.append(w)
            matched += max(1, len(w["text"].strip()))
            w_idx += 1
            if pi < len(parts) - 1 and matched >= target:
                break
        if s_words:
            out.append(
                {
                    "text": part,
                    "startMs": s_words[0]["startMs"],
                    "endMs": s_words[-1]["endMs"],
                    "words": s_words,
                }
            )
    return out or [{"text": text.strip(), "startMs": round(chunk_start_ms, 1), "endMs": round(chunk_end_ms, 1), "words": words}]


def load_hotwords(episode_dir: Path, cli_hotwords: str) -> list[str]:
    hw: list[str] = []
    if cli_hotwords:
        hw.extend([x.strip() for x in cli_hotwords.split(",") if x.strip()])
    gfile = episode_dir / "01-内容" / "glossary.txt"
    if gfile.exists():
        for line in gfile.read_text(encoding="utf-8").splitlines():
            w = line.strip()
            if w and not w.startswith("#"):
                hw.append(w)
    return list(dict.fromkeys(hw))


def avg_activity(buckets: list[dict], start_sec: float, end_sec: float) -> float:
    vals = [b["activity"] for b in buckets if b["endSec"] > start_sec and b["tSec"] < end_sec]
    return round(float(np.mean(vals)), 4) if vals else 0.0


def build_auto_edl(
    duration_sec: float,
    utterances: list[dict],
    buckets: list[dict],
    raw_rel: str,
    workflow: str,
    orientation: str,
    target_w: int,
    target_h: int,
    face_anchor: dict,
) -> dict:
    """Build an automatic tight-paced EDL:
    - demo-led-hybrid: trim long dead-air (>0.65s) & 3x speed-ramp silent UI waits
    - talking-head-pro: tighten breaths (>0.55s -> 0.20s) without ever fast-forwarding the speaker
    """
    segments: list[dict] = []
    pad_s = 0.10 if workflow == "talking-head-pro" else 0.11
    merge_gap = 0.55 if workflow == "talking-head-pro" else 0.65

    raw_spans: list[list[float]] = []
    for u in utterances:
        u0 = max(0.0, u["startMs"] / 1000.0 - pad_s)
        u1 = min(duration_sec, u["endMs"] / 1000.0 + pad_s)
        if raw_spans and u0 - raw_spans[-1][1] <= merge_gap:
            raw_spans[-1][1] = max(raw_spans[-1][1], u1)
        else:
            raw_spans.append([u0, u1])

    if not raw_spans:
        raw_spans = [[0.0, duration_sec]]

    prev_end = 0.0
    for idx, (s0, s1) in enumerate(raw_spans):
        gap = s0 - prev_end
        if workflow == "demo-led-hybrid" and idx > 0 and gap >= 1.8:
            act = avg_activity(buckets, prev_end, s0)
            if act >= 0.04:
                segments.append(
                    {
                        "id": f"SEG-{len(segments)+1:03d}",
                        "mode": "speed",
                        "rate": 3.0,
                        "muteAudio": True,
                        "srcStartSec": round(prev_end, 3),
                        "srcEndSec": round(s0, 3),
                        "reason": f"Silent UI progress/loading ({gap:.1f}s, activity={act}) -> 3x fast-forward",
                    }
                )
        segments.append(
            {
                "id": f"SEG-{len(segments)+1:03d}",
                "mode": "keep",
                "rate": 1.0,
                "srcStartSec": round(s0, 3),
                "srcEndSec": round(s1, 3),
                "reason": "Spoken narration segment",
            }
        )
        prev_end = s1

    return {
        "workflow": workflow,
        "voicePolicy": "author-original-only",
        "orientation": orientation,
        "targetWidth": target_w,
        "targetHeight": target_h,
        "faceAnchor": face_anchor,
        "rawVideo": raw_rel,
        "crossfadeMs": 20,
        "segments": segments,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Ingest narrated screencast or talking-head video with Qwen3-ASR + ForcedAligner")
    parser.add_argument("episode_dir", type=Path, help="Episode directory")
    parser.add_argument("--input", type=Path, default=None, help="Explicit raw video path")
    parser.add_argument("--workflow", choices=["auto", "demo-led-hybrid", "talking-head-pro"], default="auto")
    parser.add_argument("--asr-model", default=DEFAULT_ASR_MODEL)
    parser.add_argument("--aligner-model", default=DEFAULT_ALIGNER_MODEL)
    parser.add_argument("--language", default="Chinese")
    parser.add_argument("--hotwords", default="", help="Comma-separated technical terms/product names")
    parser.add_argument("--skip-frames", action="store_true", help="Skip extracting per-utterance preview frames")
    args = parser.parse_args()

    ep = args.episode_dir.resolve()
    raw_video, folder_hint = find_primary_video(ep, args.input)
    raw_rel = str(raw_video.relative_to(ep)) if raw_video.is_relative_to(ep) else str(raw_video)

    prod = ep / "03-制作"
    audio_dir = prod / "audio"
    chunks_dir = audio_dir / "asr-chunks"
    chunks_dir.mkdir(parents=True, exist_ok=True)
    polished_wav = audio_dir / "raw-polished.wav"
    asr_wav = audio_dir / "raw-16k.wav"

    print(f"[ingest] Probing {raw_video.name} ...")
    meta = probe_video(raw_video)
    orient_info = probe_video_info(raw_video) or {
        "orientation": "landscape",
        "targetWidth": 1920,
        "targetHeight": 1080,
        "width": meta["width"],
        "height": meta["height"],
    }
    meta["width"] = orient_info["width"]
    meta["height"] = orient_info["height"]
    meta["orientation"] = orient_info["orientation"]
    meta["targetWidth"] = orient_info["targetWidth"]
    meta["targetHeight"] = orient_info["targetHeight"]

    face_anchor = detect_face_in_video(raw_video, meta["durationSec"], samples=5)
    if args.workflow == "auto":
        workflow = "talking-head-pro" if (folder_hint == "talking" or face_anchor["detected"]) else "demo-led-hybrid"
    else:
        workflow = args.workflow
    print(f"[ingest] Workflow={workflow} · {meta['width']}x{meta['height']} ({meta['orientation']} -> {meta['targetWidth']}x{meta['targetHeight']}) @ {meta['fps']}fps · {meta['durationSec']:.2f}s · face={face_anchor['detected']} eye={face_anchor.get('eyeCenter')}")

    print(f"[ingest] Polishing author audio ({workflow}) ...")
    extract_and_polish_audio(raw_video, polished_wav, asr_wav, workflow=workflow)

    print("[ingest] Detecting silences & analyzing visual activity ...")
    min_sil = 0.55 if workflow == "talking-head-pro" else 0.65
    silences = detect_silences(polished_wav, min_dur=min_sil)
    buckets = analyze_screen_activity(raw_video, meta["durationSec"])
    speech_chunks = build_speech_chunks(meta["durationSec"], silences)
    print(f"[ingest] Found {len(silences)} silence spans, {len(speech_chunks)} speech chunks")

    wav_16k, sr16 = sf.read(str(asr_wav), dtype="float32")
    hotwords = load_hotwords(ep, args.hotwords)

    from mlx_audio.stt import load as load_stt

    print(f"[ingest] Loading ASR {args.asr_model} ...")
    asr_model = load_stt(args.asr_model)
    print(f"[ingest] Loading Aligner {args.aligner_model} ...")
    aligner = load_stt(args.aligner_model)

    utterances: list[dict] = []
    for ci, (c0, c1) in enumerate(speech_chunks, 1):
        c_path = chunks_dir / f"chunk-{ci:03d}.wav"
        s_idx = int(round(c0 * sr16))
        e_idx = int(round(c1 * sr16))
        seg_audio = wav_16k[s_idx:e_idx]
        if len(seg_audio) < int(0.18 * sr16):
            continue
        sf.write(str(c_path), seg_audio, sr16, subtype="PCM_16")

        gen_kwargs = {"language": args.language}
        if hotwords:
            gen_kwargs["hotwords"] = hotwords
        asr_out = asr_model.generate(str(c_path), **gen_kwargs)
        text = (asr_out.text or "").strip()
        if not text:
            continue

        # Refine exact word/char timestamps using Qwen3-ForcedAligner-0.6B
        al_out = aligner.generate(audio=str(c_path), text=text, language=args.language)
        c0_ms = c0 * 1000.0
        c1_ms = c1 * 1000.0
        words = []
        for item in al_out.items:
            ws = max(c0_ms, min(c1_ms, round(c0_ms + float(item.start_time) * 1000.0, 1)))
            we = max(ws, min(c1_ms, round(c0_ms + float(item.end_time) * 1000.0, 1)))
            words.append({"text": item.text, "startMs": ws, "endMs": we})

        for sent in split_chunk_into_sentences(text, words, c0_ms, c1_ms):
            uid = f"U{len(utterances)+1:03d}"
            act = avg_activity(buckets, sent["startMs"] / 1000.0, sent["endMs"] / 1000.0)
            sent_obj = {
                "id": uid,
                "text": sent["text"],
                "startMs": sent["startMs"],
                "endMs": sent["endMs"],
                "durationMs": round(sent["endMs"] - sent["startMs"], 1),
                "screenActivity": act,
                "screenHint": "active-ui" if act >= 0.045 else "static-broll-window",
                "words": sent["words"],
            }
            utterances.append(sent_obj)
            print(f"[ingest] {uid} [{sent['startMs']/1000:.2f}s-{sent['endMs']/1000:.2f}s | {sent_obj['screenHint']}]: {sent['text']}")

    # Extract 1 preview frame per utterance for visual directing
    if not args.skip_frames and utterances:
        fdir = prod / "screen-frames"
        fdir.mkdir(parents=True, exist_ok=True)
        for u in utterances:
            mid = (u["startMs"] + u["endMs"]) / 2000.0
            out_jpg = fdir / f"{u['id']}.jpg"
            subprocess.run(
                ["ffmpeg", "-y", "-v", "error", "-ss", f"{mid:.3f}", "-i", str(raw_video), "-frames:v", "1", "-vf", "scale=960:-2", "-q:v", "4", str(out_jpg)],
                check=False,
            )

    raw_transcript = {
        "workflow": workflow,
        "orientation": meta["orientation"],
        "targetWidth": meta["targetWidth"],
        "targetHeight": meta["targetHeight"],
        "faceAnchor": face_anchor,
        "asrModel": args.asr_model,
        "alignerModel": args.aligner_model,
        "rawVideo": raw_rel,
        "videoMeta": meta,
        "hotwords": hotwords,
        "utterances": utterances,
    }
    (prod / "raw-transcript.json").write_text(json.dumps(raw_transcript, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # Readable raw transcript in 01-内容/
    content_dir = ep / "01-内容"
    content_dir.mkdir(parents=True, exist_ok=True)
    txt_lines = [
        f"[{u['id']} {u['startMs']/1000:06.2f}s->{u['endMs']/1000:06.2f}s | {u['screenHint']}] {u['text']}"
        for u in utterances
    ]
    (content_dir / "raw-transcript.txt").write_text("\n".join(txt_lines) + "\n", encoding="utf-8")

    screen_log = {
        "workflow": workflow,
        "orientation": meta["orientation"],
        "faceAnchor": face_anchor,
        "rawVideo": raw_rel,
        "videoMeta": meta,
        "silences": silences,
        "buckets": buckets,
    }
    (prod / "screen-log.json").write_text(json.dumps(screen_log, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    edl = build_auto_edl(
        meta["durationSec"],
        utterances,
        buckets,
        raw_rel,
        workflow=workflow,
        orientation=meta["orientation"],
        target_w=meta["targetWidth"],
        target_h=meta["targetHeight"],
        face_anchor=face_anchor,
    )
    edl_path = prod / "edl.json"
    edl_path.write_text(json.dumps(edl, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[ingest] Done ({workflow}) -> raw-transcript.json ({len(utterances)} utterances), screen-log.json, edl.json ({len(edl['segments'])} segments)")


if __name__ == "__main__":
    main()
