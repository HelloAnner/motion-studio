#!/usr/bin/env python3
"""Automated Director's Gate: validate visual variety, anti-fatigue rules, transitions, and beat cadence.
Supports all 3 creator workflows:
- Workflow A (voice-led-explainer): 8 animation archetypes
- Workflow B (demo-led-hybrid): 4 screencast archetypes + 8 animation B-roll archetypes
- Workflow C (talking-head-pro): 4 on-camera talking-head archetypes + 8 animation B-roll archetypes
"""

from __future__ import annotations

import argparse
import json
import sys
from collections import Counter
from pathlib import Path

ANIMATION_ARCHETYPES = {
    "kinetic-type",
    "desk-collage",
    "web-spotlight",
    "scale-metaphor",
    "split-compare",
    "live-ui",
    "data-story",
    "breathing-beat",
}

SCREENCAST_ARCHETYPES = {
    "screencast-clean",
    "screencast-zoom",
    "screencast-pip",
    "speed-ramp",
}

TALKING_ARCHETYPES = {
    "talking-wide",
    "talking-punch",
    "talking-overlay",
    "talking-split",
}

VALID_TRANSITIONS = {
    "none",
    "match-slide-left",
    "match-slide-up",
    "match-scale-in",
    "curtain-wipe",
    "cross-breathe",
}


def validate(timeline: dict, cut_seams: list[float] | None = None) -> tuple[list[str], list[str]]:
    errors: list[str] = []
    warnings: list[str] = []

    workflow = timeline.get("workflow", "voice-led-explainer")
    if workflow == "demo-led-hybrid":
        allowed = ANIMATION_ARCHETYPES | SCREENCAST_ARCHETYPES
    elif workflow == "talking-head-pro":
        allowed = ANIMATION_ARCHETYPES | TALKING_ARCHETYPES
    else:
        allowed = ANIMATION_ARCHETYPES

    scenes = timeline.get("scenes", [])
    total_sec = float(timeline.get("durationSec", 0))
    if not scenes:
        return ["No scenes found in timeline.json"], warnings

    archetypes: list[str] = []
    tones: list[str] = []

    for i, sc in enumerate(scenes):
        sid = sc.get("id", f"scene-{i}")
        arch = sc.get("archetype")
        tone = sc.get("tone", "light")
        trans = sc.get("transition", "none" if i == 0 else "")
        dur = float(sc.get("durationSec", 0))

        if arch not in allowed:
            errors.append(f"[{sid}] Missing or invalid archetype '{arch}' for {workflow} (allowed: {sorted(allowed)})")
        else:
            archetypes.append(arch)

        if i > 0 and trans not in VALID_TRANSITIONS:
            errors.append(f"[{sid}] Missing or invalid transition '{trans}' (allowed: {sorted(VALID_TRANSITIONS)})")

        # Rule 1: No two consecutive shots may share the same archetype
        if i > 0 and arch and arch == scenes[i - 1].get("archetype"):
            errors.append(f"[{sid}] Consecutive duplicate archetype '{arch}' right after '{scenes[i - 1].get('id')}'")

        # Workflow B cap: unzoomed screencast <= 12.5s
        if workflow == "demo-led-hybrid" and arch == "screencast-clean" and dur > 12.5:
            errors.append(f"[{sid}] Unzoomed 'screencast-clean' lasts {dur:.1f}s (> 12.5s cap); add zoom, PiP, or B-roll")

        # Workflow C cap: bare static talking-wide <= 10.5s
        if workflow == "talking-head-pro" and arch == "talking-wide" and dur > 10.5:
            errors.append(f"[{sid}] Bare 'talking-wide' lasts {dur:.1f}s (> 10.5s cap); add punch-in, overlay card, or B-roll cutaway")

        # Rule 5: Luminance alternation warning (Workflow A/B; talking-head keeps natural camera lighting)
        tones.append(tone)
        if workflow != "talking-head-pro" and i >= 2 and tone in ("light", "dark") and tones[i] == tones[i - 1] == tones[i - 2]:
            warnings.append(f"[{sid}] 3 consecutive '{tone}' scenes ({scenes[i-2]['id']} -> {scenes[i-1]['id']} -> {sid}); consider luminance contrast")

        # Rule 4: Visual beat cadence
        if arch not in ("breathing-beat", "speed-ramp") and dur > 7.5:
            times = sorted([float(sc["startSec"])] + [float(e["timeSec"]) for e in sc.get("events", [])] + [float(sc["endSec"])])
            max_gap = max(times[j + 1] - times[j] for j in range(len(times) - 1))
            if max_gap > 8.5:
                warnings.append(f"[{sid}] Max gap between visual beats is {max_gap:.1f}s (> 8.5s); add micro-beat, overlay, or camera push")

    n = len(scenes)
    counts = Counter(archetypes)

    if workflow == "demo-led-hybrid":
        broll_cnt = sum(1 for a in archetypes if a in ANIMATION_ARCHETYPES)
        sc_cnt = sum(1 for a in archetypes if a in SCREENCAST_ARCHETYPES)
        if n >= 3 and sc_cnt == 0:
            errors.append("demo-led-hybrid workflow has 0 screencast scenes; use live recording as A-roll backbone")
        if total_sec >= 45 and n >= 5 and (broll_cnt / n) < 0.20:
            errors.append(f"Insufficient B-roll animation cutaways: {broll_cnt}/{n} ({broll_cnt*100/n:.0f}% < 20% minimum)")
        elif n >= 3 and broll_cnt == 0:
            errors.append("demo-led-hybrid must intercut at least 1 B-roll animation/typography/illustration shot")
    elif workflow == "talking-head-pro":
        th_cnt = sum(1 for a in archetypes if a in TALKING_ARCHETYPES)
        dynamic_cnt = sum(1 for a in archetypes if a != "talking-wide")
        broll_or_overlay_cnt = sum(1 for a in archetypes if a in ANIMATION_ARCHETYPES or a in ("talking-overlay", "talking-split"))
        if n >= 2 and th_cnt == 0:
            errors.append("talking-head-pro workflow has 0 on-camera scenes; keep the speaker as the primary backbone")
        if n >= 3 and broll_or_overlay_cnt == 0:
            errors.append("talking-head-pro must include at least 1 overlay card, split proof, or B-roll cutaway")
        if total_sec >= 45 and n >= 5 and (dynamic_cnt / n) < 0.45:
            errors.append(f"Too many bare talking-wide scenes: dynamic share is only {dynamic_cnt}/{n} (< 45%)")
        # Advisory check on jump-cut seams: warn if a seam isn't masked by a scene switch or event within 0.45s
        if cut_seams:
            all_beats = [float(sc["startSec"]) for sc in scenes] + [
                float(ev["timeSec"]) for sc in scenes for ev in sc.get("events", [])
            ]
            for seam in cut_seams:
                if not any(abs(b - seam) <= 0.45 for b in all_beats):
                    warnings.append(f"Jump-cut seam at {seam:.2f}s has no nearby punch-in or B-roll cutaway; consider masking it")
    else:
        if n >= 5:
            for arch, cnt in counts.items():
                share = cnt / n
                if arch == "web-spotlight" and share > 0.301:
                    errors.append(f"Overuse of 'web-spotlight': {cnt}/{n} ({share*100:.0f}% > 30% cap)")
                elif share > 0.351:
                    errors.append(f"Overuse of '{arch}': {cnt}/{n} ({share*100:.0f}% > 35% cap)")

        unique_count = len(set(archetypes))
        if total_sec >= 60 and unique_count < 5:
            errors.append(f"Insufficient visual variety: only {unique_count} distinct archetypes in {total_sec:.0f}s video (minimum 5)")

    return errors, warnings


def main() -> None:
    parser = argparse.ArgumentParser(description="Validate Director's Storyboard rules on timeline.json")
    parser.add_argument("episode_dir", type=Path, help="Episode directory")
    args = parser.parse_args()

    tl_path = args.episode_dir / "03-制作" / "timeline.json"
    timeline = json.loads(tl_path.read_text(encoding="utf-8"))

    cut_seams: list[float] | None = None
    elog = args.episode_dir / "03-制作" / "edited-screen-log.json"
    if elog.exists():
        cut_seams = json.loads(elog.read_text(encoding="utf-8")).get("cutSeamsSec", [])

    errors, warnings = validate(timeline, cut_seams=cut_seams)

    scenes = timeline.get("scenes", [])
    workflow = timeline.get("workflow", "voice-led-explainer")
    counts = Counter(sc.get("archetype", "?") for sc in scenes)
    print(f"[validate_storyboard:{workflow}] {len(scenes)} scenes · {timeline['durationSec']:.1f}s · {len(counts)} distinct archetypes:")
    for k, v in counts.most_common():
        print(f"   - {k:18s}: {v}/{len(scenes)} ({v*100/len(scenes):.0f}%)")

    for w in warnings:
        print(f"  WARN: {w}")
    for e in errors:
        print(f"  FAIL: {e}")

    if errors:
        print(f"[validate_storyboard] FAILED with {len(errors)} error(s). Fix anchors.json before rendering.")
        sys.exit(1)
    print("[validate_storyboard] PASSED — multi-grammar variety & rhythm verified!")


if __name__ == "__main__":
    main()
