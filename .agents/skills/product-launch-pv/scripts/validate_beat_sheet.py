#!/usr/bin/env python3
"""
Mechanical validation gate (v4) for Product Launch PV beat-sheet.json.
Enforces Wufan-aligned Story-Arc Cinema & Motivated Craft gates:
  1. Exact 0.5s beat boundaries (15-frame multiples @ 30fps) with zero gaps/overlaps
  2. Bright High-Key Rule: Scene 01 MUST NOT be dark; dark scenes <= 25%; max 1 dark-twist
  3. Story-Arc Opening Rule: Forbids > 2 consecutive metric-flash KPI scenes at the start
  4. Motivated Transition Contract: barcode-wipe / aperture-iris / themed-door-open / morph-element /
     legacy door-slide / shutter-iris MUST declare a non-empty `transitionAnchor` (prevents cargo-cult red doors!)
  5. Five-Step Grand Twist + Climax Payoff Gate: dark-twist >= 6.0s AND >= 2 payoff scenes after twist before closing
  6. Mini-Turn Rhythm Check: films >= 40s should include >= 1 miniTurn narrative hook
  7. Spoken Copy Guard: copyLine <= 18 chars (ideal <= 12)
  8. Real Logged-In Workspace Asset Check: warns if product-truth.json screens only contain login screenshots
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

VALID_ARCHETYPES = {
    "story-hook",
    "macro-hook",
    "metric-flash",
    "symbol-hook",
    "micro-pain",
    "workspace-macro",
    "camera-workspace",
    "tilted-workspace",
    "mini-turn",
    "multi-agent-relay",
    "odometer-training",
    "permission-badge",
    "proactive-alert",
    "macro-keyboard",
    "dark-twist",
    "prompt-burst",
    "cockpit-world",
    "visual-callback",
    "library-loop",
    "hero-3d-insert",
    "closing-brand",
}

GENERIC_TRANSITIONS = {
    "none",
    "whip-left",
    "whip-up",
    "zoom-through",
    "panel-wipe",
    "radial-punch",
    "card-fly-in",
    "dot-eyes-zoom",
    "slide-momentum",
    "cross-breathe",
}

MOTIVATED_TRANSITIONS = {
    "morph-element",
    "barcode-wipe",
    "aperture-iris",
    "themed-door-open",
    # Legacy names still accepted ONLY when explicitly motivated with transitionAnchor
    "door-slide",
    "shutter-iris",
}

VALID_TRANSITIONS = GENERIC_TRANSITIONS | MOTIVATED_TRANSITIONS

VALID_SFX = {
    "key",
    "click",
    "toggle",
    "pop",
    "tick",
    "highlight",
    "stamp",
    "shutter",
    "barcode",
    "riser",
    "chime",
    "whoosh",
    "fold",
    "thock",
}

DARK_TONES = {"dark", "cyber-dark", "cyber-cockpit"}


def is_half_sec(val: float) -> bool:
    return abs((val * 2.0) - round(val * 2.0)) < 1e-6


def main() -> None:
    parser = argparse.ArgumentParser(description="Validate beat-sheet.json (v4 Wufan-aligned cinema gate)")
    parser.add_argument("episode_dir", type=Path, help="Episode directory containing 03-制作/beat-sheet.json")
    args = parser.parse_args()

    ep_dir = args.episode_dir.resolve()
    sheet_path = ep_dir / "03-制作" / "beat-sheet.json"
    if not sheet_path.exists():
        print(f"[ERROR] Missing {sheet_path}")
        sys.exit(1)

    data = json.loads(sheet_path.read_text(encoding="utf-8"))
    meta = data.get("meta", {})
    scenes = data.get("scenes", [])

    errors: list[str] = []
    warnings: list[str] = []

    fps = int(meta.get("fps", 30))
    duration = float(meta.get("durationSec", 0))
    if duration <= 0 or not is_half_sec(duration):
        errors.append(f"meta.durationSec ({duration}) must be > 0 and aligned to 0.5s grid")
    if not scenes:
        errors.append("scenes array is empty")

    seen_ids: set[str] = set()
    prev_end = 0.0
    prev_tone = None
    same_tone_streak = 0
    dark_count = 0
    dark_twist_indices: list[int] = []
    closing_idx: int | None = None
    mini_turn_count = 0
    opening_metric_streak = 0
    opening_streak_open = True
    durations: list[float] = []

    for idx, sc in enumerate(scenes):
        sid = sc.get("id", f"scene_{idx}")
        if sid in seen_ids:
            errors.append(f"[{sid}] duplicate scene id")
        seen_ids.add(sid)

        s0 = float(sc.get("startSec", -1))
        s1 = float(sc.get("endSec", -1))
        dur = s1 - s0
        durations.append(dur)

        if not is_half_sec(s0) or not is_half_sec(s1):
            errors.append(f"[{sid}] startSec={s0} / endSec={s1} must be exact 0.5s multiples")
        if dur <= 0:
            errors.append(f"[{sid}] endSec ({s1}) must be > startSec ({s0})")
        if abs(s0 - prev_end) > 1e-6:
            errors.append(f"[{sid}] startSec ({s0}) != previous endSec ({prev_end})")
        prev_end = s1

        arch = sc.get("archetype", "")
        if arch not in VALID_ARCHETYPES:
            errors.append(f"[{sid}] invalid archetype '{arch}'")

        if opening_streak_open:
            if arch in ("metric-flash", "macro-hook", "micro-pain") and idx > 0 and arch == "metric-flash":
                opening_metric_streak += 1
            elif idx == 0 and arch == "metric-flash":
                opening_metric_streak += 1
            elif idx > 0:
                opening_streak_open = False

        if sc.get("miniTurn") or arch == "mini-turn":
            mini_turn_count += 1

        if arch == "dark-twist":
            dark_twist_indices.append(idx)
            if sc.get("energy") != "silence-break":
                errors.append(f"[{sid}] dark-twist must set energy='silence-break'")
            if dur < 6.0:
                errors.append(
                    f"[{sid}] dark-twist duration is {dur:.1f}s (< 6.0s) — v4 requires >= 6.0s for Two-Beat Silence (1.85s + qmark + 1.25s pause + riser + cursor flip)"
                )

        if arch == "closing-brand":
            closing_idx = idx

        if arch == "visual-callback":
            cb = sc.get("callbackScenes", [])
            if not cb or len(cb) < 3:
                warnings.append(f"[{sid}] visual-callback should list >= 3 prior scene IDs in callbackScenes to ensure real visual payoff")

        trans = sc.get("transition", "whip-left" if idx > 0 else "none")
        if trans not in VALID_TRANSITIONS:
            errors.append(f"[{sid}] invalid transition '{trans}'")
        if trans in MOTIVATED_TRANSITIONS:
            anchor = str(sc.get("transitionAnchor", "")).strip()
            if not anchor:
                errors.append(
                    f"[{sid}] motivated transition '{trans}' requires non-empty `transitionAnchor` proving the prior scene contains that physical prop (use generic 'panel-wipe'/'whip-left'/'zoom-through' otherwise)"
                )
            if trans in ("door-slide", "shutter-iris"):
                warnings.append(
                    f"[{sid}] legacy transition '{trans}' detected — prefer v4 'panel-wipe' / 'themed-door-open' / 'aperture-iris'"
                )

        tone = sc.get("tone", "ivory")
        if idx == 0 and tone in DARK_TONES:
            errors.append(f"[{sid}] Opening scene MUST NOT use dark tone '{tone}' (use ivory/light/peach/mint)")
        if tone in DARK_TONES:
            dark_count += 1

        if tone == prev_tone:
            same_tone_streak += 1
            if same_tone_streak >= 3:
                warnings.append(f"[{sid}] 3+ consecutive scenes share tone '{tone}' — alternate high-key tones or add contrast island")
        else:
            prev_tone = tone
            same_tone_streak = 1

        lines = sc.get("copyLines", [])
        if len(lines) > 4:
            warnings.append(f"[{sid}] {len(lines)} copyLines is dense; aim for <= 3 concise spoken lines per scene")
        for line in lines:
            if len(line) > 18:
                errors.append(f"[{sid}] copyLine too long ({len(line)} > 18 chars — rewrite as spoken short copy): '{line}'")
            elif len(line) > 12:
                warnings.append(f"[{sid}] copyLine slightly dense ({len(line)} chars, ideal <= 12): '{line}'")

        cam_moves = sc.get("cameraMoves", [])
        sfx_list = sc.get("sfx", [])
        if dur > 4.5 and len(cam_moves) < 2 and len(sfx_list) < 3 and arch != "closing-brand":
            warnings.append(f"[{sid}] scene is {dur:.1f}s without >=2 cameraMoves or >=3 SFX beats — avoid static hold")

        if not sc.get("chapter"):
            errors.append(f"[{sid}] missing chapter title")

        for ev in sfx_list:
            kind = ev.get("kind")
            at = float(ev.get("atSec", -1))
            if kind not in VALID_SFX:
                errors.append(f"[{sid}] invalid sfx kind '{kind}'")
            if at < max(0.0, s0 - 0.3) or at > s1 + 0.25:
                warnings.append(f"[{sid}] sfx '{kind}' at {at}s outside [{s0}, {s1}]")

    if scenes and abs(prev_end - duration) > 1e-6:
        errors.append(f"Last scene endSec ({prev_end}) != meta.durationSec ({duration})")

    # Anti-KPI-Deck Opening Gate
    if opening_metric_streak > 2:
        errors.append(
            f"Opening has {opening_metric_streak} consecutive metric-flash scenes (> 2) — violates Story-Arc Opening Rule; lead with human story & real workspace!"
        )

    # Dark Ratio & Single Twist Gate
    if scenes:
        dark_ratio = dark_count / len(scenes)
        if dark_ratio > 0.28:
            errors.append(f"Dark scenes ratio is {dark_ratio:.0%} ({dark_count}/{len(scenes)}) > 28% — violates High-Key Bright Rule")
        elif dark_ratio > 0.22:
            warnings.append(f"Dark scenes ratio is {dark_ratio:.0%} ({dark_count}/{len(scenes)}); keep <= 22% (1 twist + max 1 cockpit island)")

    if len(dark_twist_indices) > 1:
        errors.append(f"Found {len(dark_twist_indices)} dark-twist scenes — keep strictly ONE unique silence break per film")

    # Post-Twist Climax Payoff Gate (prevents weak 1-card climax after big build-up)
    if len(dark_twist_indices) == 1:
        ti = dark_twist_indices[0]
        end_bound = closing_idx if closing_idx is not None and closing_idx > ti else len(scenes)
        payoff_scenes = scenes[ti + 1 : end_bound]
        if len(payoff_scenes) < 2:
            errors.append(
                f"Only {len(payoff_scenes)} scene(s) between dark-twist and closing-brand — v4 requires >= 2 climax payoff scenes (multi-world burst + visual callback)!"
            )
        else:
            payoff_tones = {s.get("tone") for s in payoff_scenes}
            if len(payoff_tones) < 2:
                warnings.append("Climax payoff scenes after dark-twist all share the same tone — vary visual worlds for Wufan-style dopamine escalation")

        # Recommend pre-twist energy on the scene immediately preceding dark-twist
        if ti > 0 and scenes[ti - 1].get("energy") != "pre-twist":
            warnings.append(
                f"[{scenes[ti - 1].get('id')}] scene before dark-twist is not marked energy='pre-twist' (enables automatic 1.6s lowpass false-ending cool-down)"
            )

    if duration >= 40.0 and mini_turn_count == 0:
        warnings.append(f"Film is {duration:.0f}s with 0 miniTurn hooks — add 1–2 short mid-film turns/questions to prevent linear feature list")

    if len(durations) >= 6 and (max(durations) - min(durations)) < 1.5:
        warnings.append(f"Scene durations are overly uniform ({min(durations):.1f}s–{max(durations):.1f}s) — mix brisk 2–3s turns with 5–6s camera glides")

    if closing_idx is None:
        warnings.append("Missing 'closing-brand' scene")

    # Real Logged-In Workspace Asset Quality Check
    truth_path = ep_dir / "02-原始素材" / "product-truth.json"
    if truth_path.exists():
        try:
            truth = json.loads(truth_path.read_text(encoding="utf-8"))
            screens = truth.get("screens", [])
            non_login = [
                s for s in screens
                if s.get("kind") != "login"
                and "login" not in str(s.get("path", "")).lower()
                and "login" not in str(s.get("id", "")).lower()
                and "paper" not in str(s.get("id", "")).lower()
            ]
            if not screens:
                warnings.append("product-truth.json has 0 captured screenshots — capture real logged-in workspace screens via ego_extract_product.mjs")
            elif not non_login:
                warnings.append("product-truth.json ONLY has login/static screenshots — v4 requires >= 1 real logged-in workspace view (never use a login form as sole product proof!)")
        except Exception:
            pass

    print(
        f"[validate_beat_sheet v4] {sheet_path.name}: {len(scenes)} scenes, {duration:.1f}s "
        f"({int(round(duration * fps))} frames @ {fps}fps, dark={dark_count}/{len(scenes)}, miniTurns={mini_turn_count})"
    )
    for w in warnings:
        print(f"  [WARN]  {w}")
    for e in errors:
        print(f"  [ERROR] {e}")

    if errors:
        print(f"[FAIL] {len(errors)} error(s), {len(warnings)} warning(s)")
        sys.exit(1)
    print(f"[PASS] 0 errors, {len(warnings)} warning(s)")


if __name__ == "__main__":
    main()
