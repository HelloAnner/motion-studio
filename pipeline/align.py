#!/usr/bin/env python3
"""Run local MLX Qwen3-ForcedAligner-0.6B per line to build word/character-level alignment.json and SRT."""

from __future__ import annotations

import argparse
import json
from pathlib import Path


DEFAULT_ALIGNER_MODEL = "mlx-community/Qwen3-ForcedAligner-0.6B-8bit"


def format_srt_time(ms: float) -> str:
    total = max(0, int(round(ms)))
    h = total // 3600000
    m = (total % 3600000) // 60000
    s = (total % 60000) // 1000
    rem = total % 1000
    return f"{h:02d}:{m:02d}:{s:02d},{rem:03d}"


def split_subtitle_clauses(line_entry: dict, max_chars: int = 20) -> list[dict]:
    """Split a long line into readable subtitle chunks using punctuation & word timestamps."""
    text = line_entry["text"]
    words = line_entry.get("words", [])
    start_ms = line_entry["startMs"]
    end_ms = line_entry["endMs"]

    # Split display text on Chinese punctuation cleanly
    seps = set("，。！？；：、")
    raw_clauses: list[str] = []
    buf = ""
    for ch in text:
        if ch in seps:
            if buf.strip():
                raw_clauses.append(buf.strip())
            buf = ""
        else:
            buf += ch
    if buf.strip():
        raw_clauses.append(buf.strip())

    # Merge very short adjacent clauses (<6 chars) if combined <= max_chars
    clauses: list[str] = []
    for c in raw_clauses:
        if clauses and (len(c) <= 5 or len(clauses[-1]) <= 5) and len(clauses[-1]) + 1 + len(c) <= max_chars:
            clauses[-1] = f"{clauses[-1]}  {c}"
        else:
            clauses.append(c)

    if len(clauses) <= 1 or not words:
        clean = "  ".join(raw_clauses) if raw_clauses else text
        return [{"lineId": line_entry["id"], "text": clean, "startMs": start_ms, "endMs": end_ms}]

    # Map each clause to aligned word spans proportionally / by matching tokens
    out: list[dict] = []
    w_idx = 0
    n_words = len(words)
    for ci, clause in enumerate(clauses):
        # Count non-space tokens expected in clause
        clause_compact = "".join(ch for ch in clause if not ch.isspace()).lower()
        c_start = words[min(w_idx, n_words - 1)]["startMs"] if ci > 0 else start_ms
        matched = 0
        target_len = max(1, len(clause_compact))
        end_w = w_idx
        while w_idx < n_words and matched < target_len:
            tok = words[w_idx]["text"].strip().lower()
            matched += max(1, len(tok))
            end_w = w_idx
            w_idx += 1
        c_end = end_ms if ci == len(clauses) - 1 else words[min(end_w, n_words - 1)]["endMs"]
        if c_end <= c_start:
            c_end = min(end_ms, c_start + 300)
        out.append(
            {
                "lineId": line_entry["id"],
                "text": clause,
                "startMs": round(c_start, 1),
                "endMs": round(c_end, 1),
            }
        )
    return out


def main() -> None:
    parser = argparse.ArgumentParser(description="Force-align stitched voiceover using Qwen3-ForcedAligner-0.6B (MLX)")
    parser.add_argument("episode_dir", type=Path, help="Episode directory")
    parser.add_argument("--model", default=DEFAULT_ALIGNER_MODEL, help="HuggingFace MLX aligner model repo")
    parser.add_argument("--language", default="Chinese", help="Primary language for aligner")
    args = parser.parse_args()

    manifest_path = args.episode_dir / "03-制作" / "audio" / "stitch-manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))

    from mlx_audio.stt import load as load_stt

    print(f"[align] Loading {args.model} ...")
    aligner = load_stt(args.model)

    aligned_lines: list[dict] = []
    all_subtitles: list[dict] = []

    for idx, item in enumerate(manifest["lines"], 1):
        lid = item["id"]
        wav_path = args.episode_dir / item["wav"]
        offset_ms = float(item["startMs"])
        duration_ms = float(item["durationMs"])
        text = item["text"]

        res = aligner.generate(audio=str(wav_path), text=text, language=args.language)
        words = []
        for seg in res.items:
            w_start = round(offset_ms + float(seg.start_time) * 1000.0, 1)
            w_end = round(offset_ms + float(seg.end_time) * 1000.0, 1)
            # Clamp safely inside line span
            w_start = max(offset_ms, min(offset_ms + duration_ms, w_start))
            w_end = max(w_start, min(offset_ms + duration_ms, w_end))
            words.append({"text": seg.text, "startMs": w_start, "endMs": w_end})

        line_obj = {
            "id": lid,
            "chapter": item.get("chapter", ""),
            "text": text,
            "startMs": item["startMs"],
            "endMs": item["endMs"],
            "durationMs": item["durationMs"],
            "words": words,
        }
        aligned_lines.append(line_obj)
        all_subtitles.extend(split_subtitle_clauses(line_obj))
        print(f"[align] ({idx}/{len(manifest['lines'])}) {lid}: {len(words)} units [{item['startMs']:.0f}ms - {item['endMs']:.0f}ms]")

    alignment = {
        "alignerModel": args.model,
        "durationMs": manifest["durationMs"],
        "sampleRate": manifest["sample_rate"],
        "lines": aligned_lines,
        "subtitles": all_subtitles,
    }

    out_align = args.episode_dir / "03-制作" / "alignment.json"
    out_align.write_text(json.dumps(alignment, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # Export standalone SRT to 04-交付/正片.srt
    deliver_dir = args.episode_dir / "04-交付"
    deliver_dir.mkdir(parents=True, exist_ok=True)
    srt_lines: list[str] = []
    for i, sub in enumerate(all_subtitles, 1):
        srt_lines.append(str(i))
        srt_lines.append(f"{format_srt_time(sub['startMs'])} --> {format_srt_time(sub['endMs'])}")
        srt_lines.append(sub["text"])
        srt_lines.append("")
    srt_path = deliver_dir / "正片.srt"
    srt_path.write_text("\n".join(srt_lines), encoding="utf-8")

    # Export chapter timestamps
    chapters: list[tuple[str, float]] = []
    seen_ch: set[str] = set()
    for line in aligned_lines:
        ch = line.get("chapter") or ""
        if ch and ch not in seen_ch:
            seen_ch.add(ch)
            chapters.append((ch, line["startMs"]))
    if chapters:
        ch_lines = []
        for ch, ms in chapters:
            sec = int(ms // 1000)
            ch_lines.append(f"{sec // 60:02d}:{sec % 60:02d} {ch}")
        (deliver_dir / "章节时间码.txt").write_text("\n".join(ch_lines) + "\n", encoding="utf-8")

    print(f"[align] Wrote {out_align} and {srt_path} ({len(all_subtitles)} subtitle cues)")


if __name__ == "__main__":
    main()
