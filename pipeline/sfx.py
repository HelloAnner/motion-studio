#!/usr/bin/env python3
"""Generate layered procedural UI & transition SFX synced to timeline.json (with J-Cut pre-roll) and mix with master-voice.wav."""

from __future__ import annotations

import argparse
import json
import subprocess
from pathlib import Path

import numpy as np
import soundfile as sf


def synth_click(sr: int) -> np.ndarray:
    """Crisp tactile mechanical switch click (40ms)."""
    n = int(sr * 0.04)
    t = np.linspace(0, 0.04, n, dtype=np.float32)
    env = np.exp(-t * 110.0)
    tone = 0.55 * np.sin(2 * np.pi * 760 * t) + 0.45 * np.sin(2 * np.pi * 1680 * t)
    return (tone * env * 0.30).astype(np.float32)


def synth_tick(sr: int) -> np.ndarray:
    """Short wooden/chip counter tick (28ms)."""
    n = int(sr * 0.028)
    t = np.linspace(0, 0.028, n, dtype=np.float32)
    env = np.exp(-t * 140.0)
    tone = 0.7 * np.sin(2 * np.pi * 1120 * t) + 0.3 * np.sin(2 * np.pi * 2240 * t)
    return (tone * env * 0.24).astype(np.float32)


def synth_bass(sr: int) -> np.ndarray:
    """Controlled warm low-end impact for kinetic typography punch (190ms)."""
    n = int(sr * 0.19)
    t = np.linspace(0, 0.19, n, dtype=np.float32)
    freq = 115.0 * np.exp(-t * 7.5) + 48.0
    phase = 2.0 * np.pi * np.cumsum(freq) / sr
    env = np.exp(-t * 18.0) * np.minimum(1.0, t / 0.006)
    return (np.sin(phase) * env * 0.34).astype(np.float32)


def synth_paper(sr: int) -> np.ndarray:
    """Soft tactile paper slide/flip for desk collage clippings (150ms)."""
    rng = np.random.default_rng(19)
    n = int(sr * 0.15)
    t = np.linspace(0, 0.15, n, dtype=np.float32)
    noise = rng.normal(0, 1, n).astype(np.float32)
    mid = np.convolve(noise, np.ones(9, dtype=np.float32) / 9.0, mode="same")
    bp = mid - np.convolve(mid, np.ones(35, dtype=np.float32) / 35.0, mode="same")
    env = np.maximum(0.0, np.sin(np.pi * t / 0.15)) ** 1.3
    return (bp * env * 0.26).astype(np.float32)


def synth_highlight(sr: int) -> np.ndarray:
    """Gentle paper highlighter brush sweep (240ms)."""
    rng = np.random.default_rng(42)
    n = int(sr * 0.24)
    t = np.linspace(0, 0.24, n, dtype=np.float32)
    noise = rng.normal(0, 1, n).astype(np.float32)
    smooth = np.convolve(noise, np.ones(11, dtype=np.float32) / 11.0, mode="same")
    hp = smooth - np.convolve(smooth, np.ones(45, dtype=np.float32) / 45.0, mode="same")
    env = np.maximum(0.0, np.sin(np.pi * t / 0.24)) ** 1.4
    return (hp * env * 0.22).astype(np.float32)


def synth_whoosh(sr: int) -> np.ndarray:
    """Airy transition swell for J-Cut pre-roll (210ms)."""
    rng = np.random.default_rng(7)
    n = int(sr * 0.21)
    t = np.linspace(0, 0.21, n, dtype=np.float32)
    noise = rng.normal(0, 1, n).astype(np.float32)
    lp = np.convolve(noise, np.ones(55, dtype=np.float32) / 55.0, mode="same")
    env = np.maximum(0.0, np.sin(np.pi * t / 0.21)) ** 1.8
    return (lp * env * 0.28).astype(np.float32)


def synth_pop(sr: int) -> np.ndarray:
    """Warm soft focus chime (130ms)."""
    n = int(sr * 0.13)
    t = np.linspace(0, 0.13, n, dtype=np.float32)
    env = np.exp(-t * 28.0) * np.minimum(1.0, t / 0.008)
    tone = 0.7 * np.sin(2 * np.pi * 520 * t) + 0.3 * np.sin(2 * np.pi * 780 * t)
    return (tone * env * 0.20).astype(np.float32)


def main() -> None:
    parser = argparse.ArgumentParser(description="Build layered J-Cut SFX track and mix with master-voice.wav")
    parser.add_argument("episode_dir", type=Path, help="Episode directory")
    args = parser.parse_args()

    audio_dir = args.episode_dir / "03-制作" / "audio"
    voice_path = audio_dir / "master-voice.wav"
    timeline_path = args.episode_dir / "03-制作" / "timeline.json"

    voice, sr = sf.read(str(voice_path), dtype="float32")
    if voice.ndim > 1:
        voice = voice.mean(axis=1)
    timeline = json.loads(timeline_path.read_text(encoding="utf-8"))

    sfx_bank = {
        "click": synth_click(sr),
        "tick": synth_tick(sr),
        "bass": synth_bass(sr),
        "paper": synth_paper(sr),
        "highlight": synth_highlight(sr),
        "whoosh": synth_whoosh(sr),
        "pop": synth_pop(sr),
    }

    sfx_track = np.zeros_like(voice, dtype=np.float32)

    def place(kind: str, time_ms: float, gain: float = 1.0) -> None:
        clip = sfx_bank.get(kind)
        if clip is None:
            return
        idx = max(0, int(round(time_ms * sr / 1000.0)))
        end = min(len(sfx_track), idx + len(clip))
        if end > idx:
            sfx_track[idx:end] += clip[: end - idx] * gain

    for i, sc in enumerate(timeline.get("scenes", [])):
        if i > 0 and sc.get("archetype") != "breathing-beat":
            # J-Cut: lead the visual transition by 120ms so cuts feel natural and fluid
            trans = sc.get("transition", "match-slide-left")
            j_time = max(0.0, float(sc["startMs"]) - 120.0)
            if trans == "match-scale-in":
                place("whoosh", j_time, gain=0.72)
            elif trans == "curtain-wipe":
                place("whoosh", j_time, gain=0.82)
            elif trans in ("match-slide-left", "match-slide-up"):
                place("whoosh", j_time, gain=0.68)

        for ev in sc.get("events", []):
            sfx_kind = ev.get("sfx")
            if sfx_kind:
                repeat = int(ev.get("sfxRepeat", 1))
                step_ms = float(ev.get("sfxStepMs", 85.0))
                gain = float(ev.get("sfxGain", 0.85))
                for r in range(repeat):
                    place(sfx_kind, float(ev["timeMs"]) + r * step_ms, gain=gain)

    sfx_path = audio_dir / "sfx-track.wav"
    sf.write(str(sfx_path), sfx_track, sr, subtype="PCM_16")

    mix_path = audio_dir / "master-mix.wav"
    cmd = [
        "ffmpeg",
        "-y",
        "-i",
        str(voice_path),
        "-i",
        str(sfx_path),
        "-filter_complex",
        "[0:a]loudnorm=I=-16:TP=-1.5:LRA=9[v];[1:a]volume=0.58[s];[v][s]amix=inputs=2:duration=first:dropout_transition=0,alimiter=limit=0.95[out]",
        "-map",
        "[out]",
        "-ar",
        "48000",
        "-ac",
        "2",
        str(mix_path),
    ]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print(f"[sfx] Mixed voice + layered J-Cut SFX -> {mix_path}")


if __name__ == "__main__":
    main()
