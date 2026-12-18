#!/usr/bin/env python3
"""Generate per-line Chinese voiceover via local MLX Qwen3-TTS, stitch master WAV, and compute waveform envelope."""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import subprocess
from pathlib import Path

import numpy as np
import soundfile as sf


DEFAULT_CONFIG = {
    "engine": "qwen3-tts-mlx",
    "model": "mlx-community/Qwen3-TTS-12Hz-1.7B-CustomVoice-8bit",
    "mode": "custom_voice",
    "speaker": "Dylan",
    "language": "Chinese",
    "instruct": "语速偏快、干脆利落的中文科技博主口播，吐字清晰，有聊天感、不拖沓、不播音腔。",
    "temperature": 0.6,
    "top_p": 0.9,
    "repetition_penalty": 1.05,
    "tempo": 1.22,
    "pause_scale": 0.55,
    "tail_pad_ms": 320,
    "trim_threshold_db": -40.0,
    "trim_margin_ms": 30,
}


def normalize_tts_text(text: str) -> str:
    """Apply optional pronunciation hints cleanly without changing visible script."""
    # Keep natural punctuation; replace uncommon symbols that TTS might skip
    s = text.replace("—", "，").replace("——", "，")
    s = re.sub(r"\s+", " ", s).strip()
    return s


def trim_silence(audio: np.ndarray, sr: int, threshold_db: float = -42.0, margin_ms: int = 45) -> np.ndarray:
    if audio.size == 0:
        return audio
    amp = np.abs(audio)
    peak = float(np.max(amp))
    if peak < 1e-6:
        return audio
    thresh = peak * (10.0 ** (threshold_db / 20.0))
    idx = np.where(amp > thresh)[0]
    if idx.size == 0:
        return audio
    margin = int(sr * margin_ms / 1000.0)
    start = max(0, int(idx[0]) - margin)
    end = min(audio.size, int(idx[-1]) + margin)
    out = audio[start:end].copy()
    # Apply 8ms anti-click fade in/out
    fade = min(int(sr * 0.008), out.size // 4)
    if fade > 1:
        ramp = np.linspace(0.0, 1.0, fade, dtype=np.float32)
        out[:fade] *= ramp
        out[-fade:] *= ramp[::-1]
    return out


def compute_waveform_peaks(audio: np.ndarray, sr: int, bin_ms: int = 40) -> dict:
    step = max(1, int(sr * bin_ms / 1000.0))
    peaks: list[float] = []
    for i in range(0, len(audio), step):
        chunk = audio[i : i + step]
        rms = float(np.sqrt(np.mean(chunk * chunk))) if chunk.size else 0.0
        peaks.append(rms)
    max_p = max(peaks) if peaks else 1.0
    if max_p < 1e-6:
        max_p = 1.0
    norm = [round(min(1.0, p / max_p), 4) for p in peaks]
    return {
        "sample_rate": sr,
        "duration_ms": round(len(audio) * 1000.0 / sr, 1),
        "bin_ms": bin_ms,
        "peaks": norm,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Synthesize per-line TTS with local Qwen3-TTS (MLX)")
    parser.add_argument("episode_dir", type=Path, help="Episode directory")
    parser.add_argument("--force", action="store_true", help="Regenerate all lines even if cached")
    parser.add_argument("--only", nargs="*", help="Only regenerate specific line IDs (e.g. L003 L007)")
    args = parser.parse_args()

    lines_path = args.episode_dir / "01-内容" / "lines.json"
    audio_dir = args.episode_dir / "03-制作" / "audio"
    line_wav_dir = audio_dir / "lines"
    line_wav_dir.mkdir(parents=True, exist_ok=True)

    config_path = audio_dir / "voice-config.json"
    if config_path.exists():
        cfg = {**DEFAULT_CONFIG, **json.loads(config_path.read_text(encoding="utf-8"))}
    else:
        cfg = DEFAULT_CONFIG.copy()
        config_path.write_text(json.dumps(cfg, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    lines_data = json.loads(lines_path.read_text(encoding="utf-8"))
    lines = lines_data["lines"]
    only_set = set(args.only) if args.only else None

    config_sig = hashlib.sha1(
        json.dumps(
            {
                k: cfg.get(k)
                for k in ("model", "mode", "speaker", "language", "instruct", "temperature", "top_p", "tempo")
            },
            sort_keys=True,
            ensure_ascii=False,
        ).encode("utf-8")
    ).hexdigest()[:10]

    # Determine which lines actually need synthesis
    need_gen: list[dict] = []
    for item in lines:
        lid = item["id"]
        wav_path = line_wav_dir / f"{lid}.wav"
        meta_path = line_wav_dir / f"{lid}.json"
        tts_text = item.get("tts_text") or normalize_tts_text(item["text"])
        key = hashlib.sha1(f"{config_sig}:{tts_text}".encode("utf-8")).hexdigest()[:16]
        cached_ok = False
        if not args.force and wav_path.exists() and meta_path.exists():
            if only_set is None or lid not in only_set:
                old_meta = json.loads(meta_path.read_text(encoding="utf-8"))
                if old_meta.get("cache_key") == key:
                    cached_ok = True
        if not cached_ok and (only_set is None or lid in only_set):
            need_gen.append({**item, "_tts_text": tts_text, "_cache_key": key})

    if need_gen:
        from mlx_audio.tts.utils import load_model

        print(f"[tts] Loading {cfg['model']} ...")
        model = load_model(cfg["model"])
        for idx, item in enumerate(need_gen, 1):
            lid = item["id"]
            tts_text = item["_tts_text"]
            print(f"[tts] ({idx}/{len(need_gen)}) {lid}: {tts_text}")
            if cfg["mode"] == "voice_design":
                results = list(
                    model.generate_voice_design(
                        text=tts_text,
                        instruct=cfg["instruct"],
                        language=cfg["language"],
                        temperature=cfg.get("temperature", 0.6),
                        top_p=cfg.get("top_p", 0.9),
                        repetition_penalty=cfg.get("repetition_penalty", 1.05),
                    )
                )
            elif cfg["mode"] == "custom_voice":
                results = list(
                    model.generate_custom_voice(
                        text=tts_text,
                        speaker=cfg["speaker"],
                        language=cfg["language"],
                        instruct=cfg.get("instruct"),
                        temperature=cfg.get("temperature", 0.6),
                        top_p=cfg.get("top_p", 0.9),
                        repetition_penalty=cfg.get("repetition_penalty", 1.05),
                    )
                )
            else:
                results = list(
                    model.generate(
                        text=tts_text,
                        lang_code=cfg.get("language", "Chinese"),
                        ref_audio=cfg.get("ref_audio"),
                        ref_text=cfg.get("ref_text"),
                        temperature=cfg.get("temperature", 0.6),
                    )
                )

            chunks = [np.asarray(r.audio, dtype=np.float32).reshape(-1) for r in results]
            sr = int(results[0].sample_rate)
            raw_audio = np.concatenate(chunks) if len(chunks) > 1 else chunks[0]
            trimmed = trim_silence(
                raw_audio,
                sr,
                threshold_db=float(cfg.get("trim_threshold_db", -42.0)),
                margin_ms=int(cfg.get("trim_margin_ms", 45)),
            )
            # Peak normalize each line gently to -3 dBFS before stitching for consistent level
            peak = float(np.max(np.abs(trimmed)))
            if peak > 1e-5:
                trimmed = trimmed * (0.7079 / peak)

            wav_path = line_wav_dir / f"{lid}.wav"
            sf.write(str(wav_path), trimmed, sr, subtype="PCM_16")

            tempo = float(cfg.get("tempo", 1.0))
            if abs(tempo - 1.0) > 0.01:
                tmp_wav = line_wav_dir / f"{lid}.tmp.wav"
                subprocess.run(
                    [
                        "ffmpeg",
                        "-y",
                        "-i",
                        str(wav_path),
                        "-filter:a",
                        f"atempo={tempo:.3f}",
                        "-ar",
                        str(sr),
                        "-ac",
                        "1",
                        str(tmp_wav),
                    ],
                    check=True,
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                )
                tmp_wav.replace(wav_path)
                trimmed, sr = sf.read(str(wav_path), dtype="float32")
                if trimmed.ndim > 1:
                    trimmed = trimmed.mean(axis=1)

            meta_path = line_wav_dir / f"{lid}.json"
            meta_path.write_text(
                json.dumps(
                    {
                        "id": lid,
                        "text": item["text"],
                        "tts_text": tts_text,
                        "sample_rate": sr,
                        "duration_ms": round(len(trimmed) * 1000.0 / sr, 1),
                        "cache_key": item["_cache_key"],
                    },
                    ensure_ascii=False,
                    indent=2,
                )
                + "\n",
                encoding="utf-8",
            )
    else:
        print("[tts] All line WAVs cached and up-to-date; stitching master audio...")

    # Stitch all lines into master-voice.wav
    segments: list[np.ndarray] = []
    manifest_lines: list[dict] = []
    master_sr: int | None = None
    cursor_samples = 0

    for item in lines:
        lid = item["id"]
        wav_path = line_wav_dir / f"{lid}.wav"
        data, sr = sf.read(str(wav_path), dtype="float32")
        if data.ndim > 1:
            data = data.mean(axis=1)
        if master_sr is None:
            master_sr = sr
        elif sr != master_sr:
            raise ValueError(f"Sample rate mismatch on {lid}: {sr} != {master_sr}")

        pause_scale = float(cfg.get("pause_scale", 1.0))
        pause_ms = int(round(int(item.get("pause_before_ms", 260)) * pause_scale))
        if pause_ms > 0:
            sil = np.zeros(int(master_sr * pause_ms / 1000.0), dtype=np.float32)
            segments.append(sil)
            cursor_samples += len(sil)

        start_ms = round(cursor_samples * 1000.0 / master_sr, 1)
        segments.append(data)
        cursor_samples += len(data)
        end_ms = round(cursor_samples * 1000.0 / master_sr, 1)

        manifest_lines.append(
            {
                "id": lid,
                "chapter": item.get("chapter", ""),
                "text": item["text"],
                "wav": str(wav_path.relative_to(args.episode_dir)),
                "startMs": start_ms,
                "endMs": end_ms,
                "durationMs": round(end_ms - start_ms, 1),
            }
        )

    assert master_sr is not None
    tail_pad_ms = int(cfg.get("tail_pad_ms", 450))
    if tail_pad_ms > 0:
        segments.append(np.zeros(int(master_sr * tail_pad_ms / 1000.0), dtype=np.float32))

    master = np.concatenate(segments)
    master_path = audio_dir / "master-voice.wav"
    sf.write(str(master_path), master, master_sr, subtype="PCM_16")

    total_ms = round(len(master) * 1000.0 / master_sr, 1)
    manifest = {
        "sample_rate": master_sr,
        "durationMs": total_ms,
        "config": cfg,
        "lines": manifest_lines,
    }
    (audio_dir / "stitch-manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    waveform = compute_waveform_peaks(master, master_sr, bin_ms=40)
    (audio_dir / "waveform.json").write_text(
        json.dumps(waveform, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    print(f"[tts] Stitched {len(lines)} lines -> {master_path} ({total_ms/1000.0:.2f}s, {master_sr}Hz)")


if __name__ == "__main__":
    main()
