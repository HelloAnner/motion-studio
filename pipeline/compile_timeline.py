#!/usr/bin/env python3
"""Compile semantic anchors (03-制作/anchors.json) + alignment.json into exact frame timeline.json."""

from __future__ import annotations

import argparse
import json
from pathlib import Path


def find_word_time(line_obj: dict, query: str, occurrence: int = 1) -> tuple[float, float]:
    """Find exact startMs/endMs of a keyword substring inside aligned word spans."""
    words = line_obj.get("words", [])
    if not query or not words:
        return float(line_obj["startMs"]), float(line_obj["endMs"])

    q = "".join(query.lower().split())
    # Concatenate word tokens and track token index boundaries
    concat = ""
    spans: list[tuple[int, int, dict]] = []
    for w in words:
        tok = "".join(w["text"].lower().split())
        if not tok:
            continue
        s = len(concat)
        concat += tok
        e = len(concat)
        spans.append((s, e, w))

    pos = -1
    search_from = 0
    for _ in range(max(1, occurrence)):
        pos = concat.find(q, search_from)
        if pos == -1:
            break
        search_from = pos + 1

    if pos == -1:
        raise ValueError(f"Keyword '{query}' not found in line {line_obj['id']}: {line_obj['text']}")

    match_end = pos + len(q)
    hit_words = [w for s, e, w in spans if e > pos and s < match_end]
    return float(hit_words[0]["startMs"]), float(hit_words[-1]["endMs"])


def resolve_trigger(trigger: dict, lines_by_id: dict[str, dict]) -> dict:
    lid = trigger["line"]
    if lid not in lines_by_id:
        raise KeyError(f"Unknown line ID in anchor trigger: {lid}")
    line_obj = lines_by_id[lid]
    offset_ms = float(trigger.get("offsetMs", 0))
    at = trigger.get("at", "start")  # "start" or "end"
    word = trigger.get("word")

    if word:
        w_start, w_end = find_word_time(line_obj, word, int(trigger.get("occurrence", 1)))
        base_ms = w_end if at == "end" else w_start
        return {
            "timeMs": round(max(0.0, base_ms + offset_ms), 1),
            "wordStartMs": w_start,
            "wordEndMs": w_end,
            "matched": f"{lid}:{word}",
        }
    base_ms = float(line_obj["endMs"]) if at == "end" else float(line_obj["startMs"])
    return {
        "timeMs": round(max(0.0, base_ms + offset_ms), 1),
        "wordStartMs": float(line_obj["startMs"]),
        "wordEndMs": float(line_obj["endMs"]),
        "matched": f"{lid}:{at}",
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Compile semantic anchors into timeline.json")
    parser.add_argument("episode_dir", type=Path, help="Episode directory")
    args = parser.parse_args()

    align_path = args.episode_dir / "03-制作" / "alignment.json"
    anchors_path = args.episode_dir / "03-制作" / "anchors.json"
    out_path = args.episode_dir / "03-制作" / "timeline.json"

    alignment = json.loads(align_path.read_text(encoding="utf-8"))
    anchors = json.loads(anchors_path.read_text(encoding="utf-8"))

    fps = int(anchors.get("fps", 30))
    duration_ms = float(alignment["durationMs"])
    lines_by_id = {line["id"]: line for line in alignment["lines"]}

    compiled_scenes = []
    raw_scenes = anchors.get("scenes", [])
    for idx, sc in enumerate(raw_scenes):
        if idx == 0 and "start" not in sc:
            start_ms = 0.0
            start_match = "origin"
        else:
            res = resolve_trigger(sc["start"], lines_by_id)
            start_ms = res["timeMs"]
            start_match = res["matched"]

        compiled_events = []
        for ev in sc.get("events", []):
            ev_res = resolve_trigger(ev["trigger"], lines_by_id)
            compiled_events.append(
                {
                    **{k: v for k, v in ev.items() if k != "trigger"},
                    "timeMs": ev_res["timeMs"],
                    "timeSec": round(ev_res["timeMs"] / 1000.0, 4),
                    "frame": round(ev_res["timeMs"] * fps / 1000.0),
                    "wordDurationMs": round(ev_res["wordEndMs"] - ev_res["wordStartMs"], 1),
                    "matched": ev_res["matched"],
                }
            )

        compiled_scenes.append(
            {
                "id": sc["id"],
                "template": sc.get("template", sc["id"]),
                "archetype": sc.get("archetype", ""),
                "tone": sc.get("tone", "light"),
                "transition": sc.get("transition", "none" if idx == 0 else "match-slide-left"),
                "purpose": sc.get("purpose", ""),
                "chapter": sc.get("chapter", ""),
                "startMs": start_ms,
                "startSec": round(start_ms / 1000.0, 4),
                "startFrame": round(start_ms * fps / 1000.0),
                "startMatched": start_match,
                "props": sc.get("props", {}),
                "events": compiled_events,
            }
        )

    # Fill scene endMs from next scene startMs (or total duration)
    for i, sc in enumerate(compiled_scenes):
        end_ms = compiled_scenes[i + 1]["startMs"] if i + 1 < len(compiled_scenes) else duration_ms
        sc["endMs"] = round(end_ms, 1)
        sc["endSec"] = round(end_ms / 1000.0, 4)
        sc["endFrame"] = round(end_ms * fps / 1000.0)
        sc["durationSec"] = round((end_ms - sc["startMs"]) / 1000.0, 4)

    # Apply optional display-only subtitle replacements (keeps spoken audio natural, screen typography crisp)
    replacements = anchors.get("subtitleReplacements", {})
    subtitles = []
    for sub in alignment["subtitles"]:
        txt = sub["text"]
        for src, dst in replacements.items():
            txt = txt.replace(src, dst)
        subtitles.append({**sub, "text": txt})

    timeline = {
        "workflow": anchors.get("workflow", alignment.get("workflow", "voice-led-explainer")),
        "orientation": anchors.get("orientation", alignment.get("orientation", "landscape")),
        "faceAnchor": anchors.get("faceAnchor", alignment.get("faceAnchor", {})),
        "subtitleHighlights": anchors.get("subtitleHighlights", []),
        "fps": fps,
        "width": int(anchors.get("width", alignment.get("width", 1920))),
        "height": int(anchors.get("height", alignment.get("height", 1080))),
        "durationMs": duration_ms,
        "durationSec": round(duration_ms / 1000.0, 4),
        "totalFrames": round(duration_ms * fps / 1000.0),
        "meta": anchors.get("meta", {}),
        "scenes": compiled_scenes,
        "subtitles": subtitles,
    }

    out_path.write_text(json.dumps(timeline, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # Sync prettified subtitles back to 04-交付/正片.srt
    srt_path = args.episode_dir / "04-交付" / "正片.srt"
    if srt_path.parent.exists() and replacements:
        def fmt_srt(ms: float) -> str:
            total = max(0, int(round(ms)))
            h = total // 3600000
            m = (total % 3600000) // 60000
            s = (total % 60000) // 1000
            rem = total % 1000
            return f"{h:02d}:{m:02d}:{s:02d},{rem:03d}"

        srt_lines = []
        for i, sub in enumerate(subtitles, 1):
            srt_lines.append(str(i))
            srt_lines.append(f"{fmt_srt(sub['startMs'])} --> {fmt_srt(sub['endMs'])}")
            srt_lines.append(sub["text"])
            srt_lines.append("")
        srt_path.write_text("\n".join(srt_lines), encoding="utf-8")

    print(f"[compile_timeline] Compiled {len(compiled_scenes)} scenes ({timeline['durationSec']:.2f}s @ {fps}fps) -> {out_path}")


if __name__ == "__main__":
    main()
