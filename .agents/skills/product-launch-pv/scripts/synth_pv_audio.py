#!/usr/bin/env python3
"""
Audio-First PV Dynamic Arrangement Sculptor v4 (Commercial -13.5 LUFS, Target LRA 5.0-6.5 LU).

Major v4 upgrades aligned directly with Wufan (203s, LRA 6.0 LU, 8.6 dB active spread):
  1. Pre-Twist Lowpass Cool-Down: Scenes with energy='pre-twist' (or the last 1.6s before any
     'silence-break' scene) smoothly sweep a cascaded lowpass filter from 18kHz down to 650Hz
     while gently dipping -6 dB — reproducing Wufan's 125-127s false-ending illusion!
  2. Exact Two-Beat Silence Architecture on `silence-break` scenes:
     - Beat 1: Absolute digital vacuum silence (`silence1Sec`, default 1.85s)
     - Beat 2: Crisp question pop + second suspense hold (`silence2Sec`, default 1.25s)
     - Beat 3: Smooth lowpass opening + riser build (`riserSec`, default 1.20s)
     - Beat 4: Full-punch Drop straight into high-energy climax BGM!
  3. Climax Gear-Shift (Dual-Stem / Peak-Offset Switching):
     Supports `meta.peakBgmPreset` / `meta.peakBgmOffsetSec` so after the Grand Twist, the music
     visibly shifts into a brighter, punchier arrangement (solving Moot v4's flat 3.1 LU LRA!).
  4. Per-Act Spectral Sculpting: `calm` scenes get warm focus lowpass (~3400Hz) + -4 dB dip;
     `peak` scenes get high-shelf sparkle boost (+2.5 dB > 3kHz) + +3.5 dB punch.
  5. Expanded Foley Bank: Loads real Apple CoreAudio WAVs + enhanced procedural `thock` (deep
     mechanical keycap), `fold` (origami paper swish), `stamp`, `riser`, `highlight`.
"""

from __future__ import annotations

import argparse
import json
import subprocess
import tempfile
from pathlib import Path

import numpy as np
import soundfile as sf

SR = 48000
SKILL_DIR = Path(__file__).resolve().parent.parent
SKILL_SFX_DIR = SKILL_DIR / "assets" / "sfx"
SKILL_BGM_DIR = SKILL_DIR / "assets" / "bgm"


def load_real_sfx_wav(wav_path: Path, sr: int, target_peak: float = 0.62) -> np.ndarray | None:
    if not wav_path.exists():
        return None
    try:
        data, file_sr = sf.read(str(wav_path), dtype="float32")
        if data.ndim > 1:
            data = data.mean(axis=1)
        if file_sr != sr and len(data) > 1:
            n_out = max(1, int(round(len(data) * sr / file_sr)))
            x_old = np.linspace(0.0, 1.0, len(data), dtype=np.float32)
            x_new = np.linspace(0.0, 1.0, n_out, dtype=np.float32)
            data = np.interp(x_new, x_old, data).astype(np.float32)
        peak = float(np.max(np.abs(data))) if len(data) else 0.0
        if peak > 1e-6:
            data = data * (target_peak / peak)
        return data.astype(np.float32)
    except Exception:
        return None


def lowpass(sig: np.ndarray, taps: int = 19) -> np.ndarray:
    if taps <= 1:
        return sig
    w = np.hanning(taps).astype(np.float32)
    w /= w.sum()
    return np.convolve(sig, w, mode="same").astype(np.float32)


def fft_filter_stereo(audio: np.ndarray, sr: int, cutoff_hz: float, mode: str = "lowpass", boost_db: float = 0.0) -> np.ndarray:
    """Clean zero-phase FFT spectral filter for smooth dynamic arrangement sculpting."""
    n = len(audio)
    if n < 64:
        return audio
    freqs = np.fft.rfftfreq(n, 1.0 / sr).astype(np.float32)
    if mode == "lowpass":
        # Smooth 4th-order Butterworth magnitude curve
        ratio = freqs / max(80.0, cutoff_hz)
        gain = 1.0 / np.sqrt(1.0 + ratio ** 8)
    elif mode == "highshelf":
        # Gentle high-frequency air/sparkle shelf above cutoff_hz
        lin = 10.0 ** (boost_db / 20.0)
        trans = 1.0 / (1.0 + np.exp(-(freqs - cutoff_hz) / 800.0))
        gain = 1.0 + (lin - 1.0) * trans
    else:
        return audio
    out = np.empty_like(audio)
    for ch in range(audio.shape[1]):
        spec = np.fft.rfft(audio[:, ch])
        out[:, ch] = np.fft.irfft(spec * gain, n=n).astype(np.float32)
    return out


def synth_key(sr: int) -> np.ndarray:
    n = int(sr * 0.032)
    t = np.linspace(0, 0.032, n, dtype=np.float32)
    env = np.exp(-t * 170.0)
    rng = np.random.default_rng(11)
    click = lowpass(rng.normal(0, 0.45, n).astype(np.float32), 7)
    tone = 0.55 * np.sin(2 * np.pi * 1280 * t) + 0.45 * np.sin(2 * np.pi * 2650 * t)
    return ((0.6 * tone + 0.4 * click) * env * 0.34).astype(np.float32)


def synth_thock(sr: int) -> np.ndarray:
    """Deep tactile mechanical keycap press (Wufan 01:24 Enter key)."""
    n = int(sr * 0.14)
    t = np.linspace(0, 0.14, n, dtype=np.float32)
    rng = np.random.default_rng(29)
    body_f = 195.0 * np.exp(-t * 28.0) + 64.0
    body = np.tanh(np.sin(2 * np.pi * np.cumsum(body_f) / sr) * 1.5) * np.exp(-t * 24.0)
    snap = lowpass(rng.normal(0, 1.0, n).astype(np.float32), 9) * np.exp(-t * 145.0)
    return ((0.68 * body + 0.32 * snap) * np.minimum(1.0, t / 0.002) * 0.58).astype(np.float32)


def synth_fold(sr: int) -> np.ndarray:
    """Crisp origami paper fold / card shatter swish."""
    rng = np.random.default_rng(53)
    n = int(sr * 0.22)
    t = np.linspace(0, 0.22, n, dtype=np.float32)
    noise = rng.normal(0, 1.0, n).astype(np.float32)
    crisp = lowpass(noise, 7) - lowpass(noise, 39)
    env = (np.maximum(0.0, np.sin(np.pi * t / 0.22)) ** 1.2) * (0.7 + 0.3 * np.sin(2 * np.pi * 18 * t))
    return (crisp * env * 0.42).astype(np.float32)


def synth_click(sr: int) -> np.ndarray:
    n = int(sr * 0.042)
    t = np.linspace(0, 0.042, n, dtype=np.float32)
    env = np.exp(-t * 120.0)
    tone = 0.6 * np.sin(2 * np.pi * 780 * t) + 0.4 * np.sin(2 * np.pi * 1840 * t)
    return (tone * env * 0.40).astype(np.float32)


def synth_toggle(sr: int) -> np.ndarray:
    n = int(sr * 0.08)
    t = np.linspace(0, 0.08, n, dtype=np.float32)
    f = 520.0 + 740.0 * (t / 0.08)
    phase = 2 * np.pi * np.cumsum(f) / sr
    env = np.exp(-t * 44.0) * np.minimum(1.0, t / 0.004)
    return (np.sin(phase) * env * 0.42).astype(np.float32)


def synth_pop(sr: int) -> np.ndarray:
    n = int(sr * 0.10)
    t = np.linspace(0, 0.10, n, dtype=np.float32)
    f = 300.0 + 480.0 * np.exp(-t * 32.0)
    phase = 2 * np.pi * np.cumsum(f) / sr
    env = np.exp(-t * 34.0) * np.minimum(1.0, t / 0.004)
    return (np.sin(phase) * env * 0.40).astype(np.float32)


def synth_tick(sr: int) -> np.ndarray:
    n = int(sr * 0.025)
    t = np.linspace(0, 0.025, n, dtype=np.float32)
    env = np.exp(-t * 165.0)
    tone = 0.72 * np.sin(2 * np.pi * 1180 * t) + 0.28 * np.sin(2 * np.pi * 2360 * t)
    return (tone * env * 0.30).astype(np.float32)


def synth_highlight(sr: int) -> np.ndarray:
    rng = np.random.default_rng(42)
    n = int(sr * 0.28)
    t = np.linspace(0, 0.28, n, dtype=np.float32)
    noise = rng.normal(0, 1, n).astype(np.float32)
    bp = lowpass(noise, 11) - lowpass(noise, 49)
    env = np.maximum(0.0, np.sin(np.pi * t / 0.28)) ** 1.2
    return (bp * env * 0.36).astype(np.float32)


def synth_stamp(sr: int) -> np.ndarray:
    n = int(sr * 0.22)
    t = np.linspace(0, 0.22, n, dtype=np.float32)
    f = 155.0 * np.exp(-t * 18.0) + 46.0
    phase = 2 * np.pi * np.cumsum(f) / sr
    env = np.exp(-t * 16.0) * np.minimum(1.0, t / 0.003)
    return (np.tanh(np.sin(phase) * 1.45) * env * 0.56).astype(np.float32)


def synth_shutter(sr: int) -> np.ndarray:
    rng = np.random.default_rng(99)
    n = int(sr * 0.15)
    t = np.linspace(0, 0.15, n, dtype=np.float32)
    out = np.zeros(n, dtype=np.float32)
    for offset in (0.0, 0.052):
        mask = (t >= offset) & (t < offset + 0.042)
        lt = t[mask] - offset
        noise = rng.normal(0, 1, lt.shape).astype(np.float32)
        snap = np.sin(2 * np.pi * 2300 * lt) * 0.35 + noise * 0.65
        out[mask] += snap * np.exp(-lt * 135.0) * 0.50
    return out


def synth_barcode(sr: int) -> np.ndarray:
    n = int(sr * 0.24)
    t = np.linspace(0, 0.24, n, dtype=np.float32)
    f = 840.0 + 1600.0 * (t / 0.24)
    phase = 2 * np.pi * np.cumsum(f) / sr
    mod = 0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 34 * t))
    env = np.maximum(0.0, np.sin(np.pi * t / 0.24))
    return (np.sin(phase) * (0.45 + 0.55 * mod) * env * 0.26).astype(np.float32)


def synth_riser(sr: int) -> np.ndarray:
    """Lush harmonic cinema riser + air sweep for the Grand Twist build-up."""
    rng = np.random.default_rng(77)
    n = int(sr * 1.25)
    t = np.linspace(0, 1.25, n, dtype=np.float32)
    u = t / 1.25
    f1 = 72.0 + 290.0 * (u ** 2.1)
    f2 = 144.0 + 580.0 * (u ** 2.1)
    ph1 = 2 * np.pi * np.cumsum(f1) / sr
    ph2 = 2 * np.pi * np.cumsum(f2) / sr
    noise = lowpass(rng.normal(0, 1, n).astype(np.float32), 17)
    env = (u ** 1.75) * np.minimum(1.0, (1.25 - t) / 0.03)
    sig = 0.55 * np.tanh(np.sin(ph1) * 1.3) + 0.25 * np.sin(ph2) + 0.22 * noise
    return (sig * env * 0.54).astype(np.float32)


def synth_chime(sr: int) -> np.ndarray:
    n = int(sr * 0.44)
    t = np.linspace(0, 0.44, n, dtype=np.float32)
    env = np.exp(-t * 8.0) * np.minimum(1.0, t / 0.008)
    tone = (
        0.44 * np.sin(2 * np.pi * 523.25 * t)
        + 0.30 * np.sin(2 * np.pi * 659.25 * t)
        + 0.26 * np.sin(2 * np.pi * 783.99 * t)
        + 0.18 * np.sin(2 * np.pi * 1174.66 * t)
    )
    return (tone * env * 0.38).astype(np.float32)


def synth_whoosh(sr: int) -> np.ndarray:
    rng = np.random.default_rng(7)
    n = int(sr * 0.21)
    t = np.linspace(0, 0.21, n, dtype=np.float32)
    noise = rng.normal(0, 1, n).astype(np.float32)
    bp = lowpass(noise, 33) - lowpass(noise, 121)
    env = np.maximum(0.0, np.sin(np.pi * t / 0.21)) ** 1.6
    return (bp * env * 0.42).astype(np.float32)


def synth_warm_preview_groove(duration_sec: float, bpm: float, sr: int, scenes: list[dict]) -> np.ndarray:
    total = int(round(duration_sec * sr))
    beat_sec = 60.0 / max(90.0, bpm)
    left = np.zeros(total, dtype=np.float32)
    right = np.zeros(total, dtype=np.float32)

    is_peak = np.zeros(total, dtype=bool)
    for sc in scenes:
        if sc.get("energy") == "peak":
            s0 = int(round(float(sc["startSec"]) * sr))
            s1 = min(total, int(round(float(sc["endSec"]) * sr)))
            is_peak[s0:s1] = True

    chords = [
        [174.61, 220.00, 261.63, 329.63, 392.00],
        [196.00, 246.94, 293.66, 329.63, 440.00],
        [164.81, 196.00, 246.94, 293.66, 369.99],
        [220.00, 261.63, 329.63, 392.00, 493.88],
    ]
    bass_roots = [87.31, 98.00, 82.41, 110.00]
    marimba_notes = [523.25, 659.25, 783.99, 880.00, 783.99, 659.25, 587.33, 659.25]
    rng = np.random.default_rng(2026)

    num_beats = int(np.ceil(duration_sec / beat_sec))
    for b in range(num_beats):
        bs = int(round(b * beat_sec * sr))
        if bs >= total:
            break
        c_idx = (b // 4) % len(chords)

        kn = min(int(sr * 0.13), total - bs)
        kt = np.arange(kn, dtype=np.float32) / sr
        kf = 118.0 * np.exp(-kt * 28.0) + 46.0
        k_sig = np.tanh(np.sin(2 * np.pi * np.cumsum(kf) / sr) * 1.45) * np.exp(-kt * 18.0) * 0.34
        left[bs : bs + kn] += k_sig
        right[bs : bs + kn] += k_sig

        if b % 2 == 1:
            sn = min(int(sr * 0.085), total - bs)
            st = np.arange(sn, dtype=np.float32) / sr
            rim = np.sin(2 * np.pi * 680 * st) * np.exp(-st * 80.0) * 0.16
            clap = rng.normal(0, 1, sn).astype(np.float32)
            clap = (lowpass(clap, 5) - lowpass(clap, 25)) * np.exp(-st * 34.0) * 0.15
            left[bs : bs + sn] += rim + clap * 0.95
            right[bs : bs + sn] += rim + clap * 1.05

        root = bass_roots[c_idx]
        for sub, mult, amp in ((0.0, 1.0, 0.20), (0.54, 1.5, 0.14), (0.78, 2.0, 0.12)):
            ps = int(round((b + sub) * beat_sec * sr))
            if ps >= total:
                continue
            pn = min(int(sr * beat_sec * 0.25), total - ps)
            pt = np.arange(pn, dtype=np.float32) / sr
            bf = root * mult
            bw = 0.72 * np.sin(2 * np.pi * bf * pt) + 0.22 * np.sin(2 * np.pi * bf * 2 * pt)
            bw = np.tanh(bw * 1.25) * np.exp(-pt * 9.5) * np.minimum(1.0, pt / 0.005) * amp
            left[ps : ps + pn] += bw
            right[ps : ps + pn] += bw

        for sub_idx, sub in enumerate((0.0, 0.54)):
            ms = int(round((b + sub) * beat_sec * sr))
            if ms >= total:
                continue
            boost = 1.65 if is_peak[ms] else 0.65
            if (b + sub_idx) % 2 == 0 or is_peak[ms]:
                mn = min(int(sr * 0.16), total - ms)
                mt = np.arange(mn, dtype=np.float32) / sr
                mf = marimba_notes[(b * 2 + sub_idx) % len(marimba_notes)]
                m_sig = np.sin(2 * np.pi * mf * mt) * np.exp(-mt * 19.0) * np.minimum(1.0, mt / 0.003) * 0.095 * boost
                left[ms : ms + mn] += m_sig
                right[ms : ms + mn] += m_sig

    left = np.tanh(lowpass(left, 3) * 1.15) * 0.88
    right = np.tanh(lowpass(right, 3) * 1.15) * 0.88
    return np.stack([left, right], axis=1).astype(np.float32)


def load_external_bgm(
    bgm_path: Path,
    duration_sec: float,
    sr: int,
    offset_sec: float = 0.0,
    tempo_ratio: float = 1.0,
) -> np.ndarray:
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
        tmp_wav = Path(tf.name)
    try:
        cmd = ["ffmpeg", "-y", "-v", "error", "-stream_loop", "-1"]
        if offset_sec > 0.005:
            cmd += ["-ss", f"{offset_sec:.3f}"]
        cmd += ["-i", str(bgm_path)]
        if abs(tempo_ratio - 1.0) > 0.005:
            ratio = max(0.85, min(1.18, tempo_ratio))
            cmd += ["-af", f"atempo={ratio:.5f}"]
        cmd += ["-t", f"{duration_sec:.3f}", "-ar", str(sr), "-ac", "2", str(tmp_wav)]
        subprocess.run(cmd, check=True)
        audio, _ = sf.read(str(tmp_wav), dtype="float32")
        if audio.ndim == 1:
            audio = np.stack([audio, audio], axis=1)
        target_n = int(round(duration_sec * sr))
        if len(audio) < target_n:
            audio = np.vstack([audio, np.zeros((target_n - len(audio), 2), dtype=np.float32)])
        rms = float(np.sqrt(np.mean(audio ** 2))) if len(audio) else 0.0
        if rms > 1e-5:
            audio = np.clip(audio * (0.18 / rms), -0.95, 0.95)
        return audio[:target_n].astype(np.float32)
    finally:
        tmp_wav.unlink(missing_ok=True)


def resolve_preset_path(preset: str | None) -> Path | None:
    if not preset or not SKILL_BGM_DIR.exists():
        return None
    for cand in (SKILL_BGM_DIR / preset, SKILL_BGM_DIR / f"{preset}.mp3"):
        if cand.exists():
            return cand
    return None


def find_bgm_file(ep_dir: Path, meta: dict, explicit_cli: Path | None = None, synth_only: bool = False) -> Path | None:
    if synth_only:
        return None
    if explicit_cli and explicit_cli.exists():
        return explicit_cli.resolve()
    explicit = meta.get("bgmFile")
    if explicit:
        for cand in ((ep_dir / "03-制作" / explicit).resolve(), Path(explicit).expanduser().resolve()):
            if cand.exists():
                return cand
    bgm_dir = ep_dir / "02-原始素材" / "bgm"
    if bgm_dir.exists():
        for ext in ("*.mp3", "*.wav", "*.m4a", "*.flac"):
            found = sorted(bgm_dir.glob(ext))
            if found:
                return found[0]
    p = resolve_preset_path(meta.get("bgmPreset"))
    if p:
        return p
    if SKILL_BGM_DIR.exists():
        for pref in ("funky-chunk.mp3", "hyperfun.mp3", "c-funk.mp3"):
            cand = SKILL_BGM_DIR / pref
            if cand.exists():
                return cand
    return None


def sculpt_dynamic_bgm(
    base_bgm: np.ndarray,
    peak_bgm: np.ndarray | None,
    scenes: list[dict],
    sr: int,
) -> np.ndarray:
    """
    Wufan-aligned Dynamic Arrangement Sculptor:
      - Pre-computes 4 spectral stems: warm_calm (3.2kHz LP), deep_cool (650Hz LP), normal, bright_peak (+3dB air)
      - Crossfades stems smoothly across acts & applies exact Two-Beat Silence + Pre-Twist Cool-Down
      - Yields authentic commercial dynamic contrast (LRA 5.0-6.5 LU instead of flat 3.1 LU!)
    """
    total_n = len(base_bgm)
    stem_normal = base_bgm
    stem_calm = fft_filter_stereo(base_bgm, sr, cutoff_hz=3200.0, mode="lowpass")
    stem_cool = fft_filter_stereo(base_bgm, sr, cutoff_hz=680.0, mode="lowpass")
    peak_src = peak_bgm if peak_bgm is not None else base_bgm
    stem_peak = fft_filter_stereo(peak_src, sr, cutoff_hz=2800.0, mode="highshelf", boost_db=2.8)

    w_norm = np.ones(total_n, dtype=np.float32)
    w_calm = np.zeros(total_n, dtype=np.float32)
    w_cool = np.zeros(total_n, dtype=np.float32)
    w_peak = np.zeros(total_n, dtype=np.float32)
    gain_env = np.ones(total_n, dtype=np.float32)

    for idx, sc in enumerate(scenes):
        s0 = int(round(float(sc["startSec"]) * sr))
        s1 = min(total_n, int(round(float(sc["endSec"]) * sr)))
        if s1 <= s0:
            continue
        energy = sc.get("energy", "normal")
        next_is_silence = idx + 1 < len(scenes) and scenes[idx + 1].get("energy") == "silence-break"

        if energy == "calm":
            w_norm[s0:s1] = 0.0
            w_calm[s0:s1] = 1.0
            gain_env[s0:s1] = 0.56  # -5 dB focused intimacy (like Wufan training arena)
        elif energy == "peak":
            w_norm[s0:s1] = 0.0
            w_peak[s0:s1] = 1.0
            gain_env[s0:s1] = 1.38  # +2.8 dB peak lift
        elif energy == "closing":
            w_norm[s0:s1] = 0.0
            w_calm[s0:s1] = 1.0
            gain_env[s0:s1] = np.linspace(0.85, 0.35, s1 - s0, dtype=np.float32)
        elif energy == "silence-break":
            # Exact Five-Step Two-Beat Silence Architecture!
            spec = sc.get("twistSpec") or {}
            sil1 = float(spec.get("silence1Sec", 1.85))
            sil2 = float(spec.get("silence2Sec", 1.25))
            riser = float(spec.get("riserSec", 1.20))

            t_rise = min(s1, s0 + int(round((sil1 + sil2) * sr)))
            t_drop = min(s1, s0 + int(round((sil1 + sil2 + riser) * sr)))

            w_norm[s0:s1] = 0.0
            w_calm[s0:s1] = 0.0
            w_cool[s0:s1] = 0.0
            w_peak[s0:s1] = 0.0
            gain_env[s0:s1] = 0.0

            # During riser build: smoothly open from deep lowpass cool -> bright peak!
            if t_drop > t_rise:
                u = np.linspace(0.0, 1.0, t_drop - t_rise, dtype=np.float32)
                w_cool[t_rise:t_drop] = 1.0 - u
                w_peak[t_rise:t_drop] = u
                gain_env[t_rise:t_drop] = 0.08 + 0.55 * (u ** 1.6)

            # At Drop: full-punch climax BGM takes over!
            if s1 > t_drop:
                w_peak[t_drop:s1] = 1.0
                gain_env[t_drop:s1] = 1.42
        else:
            # normal
            gain_env[s0:s1] = 0.92

        # Pre-Twist False-Ending Lowpass Cool-Down (on energy='pre-twist' OR last 1.6s before silence-break!)
        if energy == "pre-twist" or next_is_silence:
            cool_sec = float((scenes[idx + 1].get("twistSpec") or {}).get("preCoolSec", 1.6)) if next_is_silence else 1.6
            c0 = max(s0, s1 - int(round(cool_sec * sr)))
            if s1 > c0:
                u = np.linspace(0.0, 1.0, s1 - c0, dtype=np.float32)
                w_norm[c0:s1] = (1.0 - u) * 0.9
                w_calm[c0:s1] = 0.0
                w_cool[c0:s1] = u
                gain_env[c0:s1] = gain_env[c0:s1] * (1.0 - 0.58 * u)

    # Smooth transitions gently (35ms moving average) without blurring hard silence cuts
    def smooth_vec(v: np.ndarray, ms: float = 32.0) -> np.ndarray:
        win = max(1, int(round(sr * ms / 1000.0)))
        if win <= 1:
            return v
        return np.convolve(v, np.ones(win, dtype=np.float32) / win, mode="same")

    w_norm = smooth_vec(w_norm, 35.0)
    w_calm = smooth_vec(w_calm, 35.0)
    w_cool = smooth_vec(w_cool, 35.0)
    w_peak = smooth_vec(w_peak, 35.0)
    gain_env = smooth_vec(gain_env, 24.0)

    # Enforce razor-clean true digital silence during the two vacuum beats!
    for sc in scenes:
        if sc.get("energy") == "silence-break":
            spec = sc.get("twistSpec") or {}
            sil1 = float(spec.get("silence1Sec", 1.85))
            sil2 = float(spec.get("silence2Sec", 1.25))
            s0 = int(round(float(sc["startSec"]) * sr))
            t_rise = min(total_n, s0 + int(round((sil1 + sil2) * sr)))
            # 18ms fast fade into vacuum so zero clicks
            fade = min(int(0.018 * sr), max(1, t_rise - s0))
            gain_env[s0 : s0 + fade] *= np.linspace(1.0, 0.0, fade, dtype=np.float32)
            gain_env[s0 + fade : t_rise] = 0.0

    # Gentle tail fade-out at end of film
    tail_n = min(total_n, int(1.1 * sr))
    gain_env[total_n - tail_n :] *= np.linspace(1.0, 0.0, tail_n, dtype=np.float32)

    mixed = (
        stem_normal * w_norm[:, None]
        + stem_calm * w_calm[:, None]
        + stem_cool * w_cool[:, None]
        + stem_peak * w_peak[:, None]
    ) * gain_env[:, None]
    return mixed.astype(np.float32)


def main() -> None:
    parser = argparse.ArgumentParser(description="Synthesize commercial -13.5 LUFS PV audio master (v4 Dynamic Sculptor)")
    parser.add_argument("episode_dir", type=Path, help="Episode directory")
    parser.add_argument("--sfx-only", action="store_true", help="Export only UI micro-SFX without BGM")
    parser.add_argument("--synth-bgm", action="store_true", help="Force procedural Rhodes+Marimba groove")
    parser.add_argument("--bgm", type=Path, default=None, help="Override BGM audio file path")
    args = parser.parse_args()

    ep_dir = args.episode_dir.resolve()
    sheet = json.loads((ep_dir / "03-制作" / "beat-sheet.json").read_text(encoding="utf-8"))
    meta = sheet["meta"]
    scenes = sheet["scenes"]
    duration = float(meta["durationSec"])
    bpm = float(meta.get("bpm", 120))
    bgm_offset = float(meta.get("bgmOffsetSec", 0.0))
    bgm_src_bpm = float(meta.get("bgmSourceBpm", 0.0))
    tempo_ratio = (bpm / bgm_src_bpm) if bgm_src_bpm > 40.0 else 1.0
    total_n = int(round(duration * SR))

    if args.sfx_only:
        bgm = np.zeros((total_n, 2), dtype=np.float32)
    else:
        bgm_path = find_bgm_file(ep_dir, meta, explicit_cli=args.bgm, synth_only=args.synth_bgm)
        peak_bgm = None
        if bgm_path:
            print(f"[synth_pv_audio v4] Primary BGM: {bgm_path.name} (offset={bgm_offset:.3f}s, tempo={tempo_ratio:.4f}x -> {bpm:.0f} BPM)")
            base_bgm = load_external_bgm(bgm_path, duration, SR, offset_sec=bgm_offset, tempo_ratio=tempo_ratio)

            # Optional Climax Gear-Shift BGM (different preset OR punchy chorus offset)
            peak_preset = resolve_preset_path(meta.get("peakBgmPreset"))
            peak_offset = float(meta.get("peakBgmOffsetSec", -1.0))
            if peak_preset and peak_preset != bgm_path:
                p_src_bpm = float(meta.get("peakBgmSourceBpm", bpm))
                p_ratio = (bpm / p_src_bpm) if p_src_bpm > 40.0 else 1.0
                p_off = max(0.0, peak_offset if peak_offset >= 0 else 0.0)
                print(f"[synth_pv_audio v4] Climax Gear-Shift BGM: {peak_preset.name} (offset={p_off:.2f}s, tempo={p_ratio:.4f}x)")
                peak_bgm = load_external_bgm(peak_preset, duration, SR, offset_sec=p_off, tempo_ratio=p_ratio)
            elif peak_offset >= 0.0:
                print(f"[synth_pv_audio v4] Climax Chorus Offset: {bgm_path.name} @ {peak_offset:.2f}s")
                peak_bgm = load_external_bgm(bgm_path, duration, SR, offset_sec=peak_offset, tempo_ratio=tempo_ratio)
        else:
            print(f"[synth_pv_audio v4] Synthesizing warm {bpm:.0f} BPM preview groove")
            base_bgm = synth_warm_preview_groove(duration, bpm, SR, scenes)

        bgm = sculpt_dynamic_bgm(base_bgm, peak_bgm, scenes, SR)

    sfx_synth = {
        "key": synth_key(SR),
        "thock": synth_thock(SR),
        "fold": synth_fold(SR),
        "click": synth_click(SR),
        "toggle": synth_toggle(SR),
        "pop": synth_pop(SR),
        "tick": synth_tick(SR),
        "highlight": synth_highlight(SR),
        "stamp": synth_stamp(SR),
        "shutter": synth_shutter(SR),
        "barcode": synth_barcode(SR),
        "riser": synth_riser(SR),
        "chime": synth_chime(SR),
        "whoosh": synth_whoosh(SR),
    }
    sfx_bank: dict[str, np.ndarray] = {}
    loaded_real: list[str] = []
    sfx_peaks = {"key": 0.42, "click": 0.50, "toggle": 0.55, "pop": 0.54, "shutter": 0.62, "chime": 0.58, "whoosh": 0.48}
    for kind, fallback in sfx_synth.items():
        real = load_real_sfx_wav(SKILL_SFX_DIR / f"{kind}.wav", SR, target_peak=sfx_peaks.get(kind, 0.55))
        if real is not None:
            sfx_bank[kind] = real
            loaded_real.append(kind)
        else:
            sfx_bank[kind] = fallback
    print(f"[synth_pv_audio v4] Real studio foley ({len(loaded_real)}): {', '.join(loaded_real)} + enhanced procedural (thock, fold, riser, stamp)")

    sfx_mono = np.zeros(total_n, dtype=np.float32)

    def place(kind: str, at_sec: float, gain: float = 1.0) -> None:
        clip = sfx_bank.get(kind)
        if clip is None:
            return
        idx = max(0, int(round(at_sec * SR)))
        end = min(total_n, idx + len(clip))
        if end > idx:
            sfx_mono[idx:end] += clip[: end - idx] * gain

    for i, sc in enumerate(scenes):
        if i > 0:
            trans = sc.get("transition", "whip-left")
            if trans not in ("none", "cross-breathe") and sc.get("energy") != "silence-break":
                place("whoosh", max(0.0, float(sc["startSec"]) - 0.10), gain=0.68)
        for ev in sc.get("sfx", []):
            kind = ev.get("kind")
            at_sec = float(ev.get("atSec", sc["startSec"]))
            repeat = int(ev.get("repeat", 1))
            step_ms = float(ev.get("stepMs", 85.0))
            gain = float(ev.get("gain", 0.85))
            for r in range(repeat):
                place(kind, at_sec + (r * step_ms / 1000.0), gain=gain)

    sfx_stereo = np.stack([sfx_mono, sfx_mono], axis=1)

    audio_dir = ep_dir / "03-制作" / "audio"
    audio_dir.mkdir(parents=True, exist_ok=True)
    raw_mix = bgm * 0.86 + sfx_stereo * 0.80
    raw_path = audio_dir / "raw-mix.wav"
    sf.write(str(raw_path), np.clip(raw_mix, -0.99, 0.99), SR, subtype="PCM_16")

    master_path = audio_dir / "master-audio.wav"
    # Two-pass LINEAR loudnorm preserves our sculpted 5.0-6.5 LU dynamic range (instead of crushing LRA to 3 LU!)
    pass1 = subprocess.run(
        [
            "ffmpeg", "-y", "-i", str(raw_path),
            "-af", "loudnorm=I=-13.8:TP=-1.0:LRA=7.0:print_format=json",
            "-f", "null", "-",
        ],
        capture_output=True, text=True, check=True,
    ).stderr
    jb = pass1[pass1.rfind("{") : pass1.rfind("}") + 1]
    meas = json.loads(jb)
    af_pass2 = (
        f"loudnorm=I=-13.8:TP=-1.0:LRA=7.0:linear=true:"
        f"measured_I={meas['input_i']}:measured_TP={meas['input_tp']}:"
        f"measured_LRA={meas['input_lra']}:measured_thresh={meas['input_thresh']}:"
        f"offset={meas['target_offset']},alimiter=limit=0.95"
    )
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", str(raw_path), "-af", af_pass2, "-ar", "48000", "-ac", "2", str(master_path)],
        check=True,
    )
    raw_path.unlink(missing_ok=True)
    print(f"[synth_pv_audio v4] Linear-normalized -13.8 LUFS dynamic master (input LRA={meas['input_lra']} LU) -> {master_path}")


if __name__ == "__main__":
    main()
