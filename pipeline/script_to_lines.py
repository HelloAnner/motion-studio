#!/usr/bin/env python3
"""Convert 01-内容/read.txt into stable-ID 01-内容/lines.json."""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path


def parse_read_txt(read_path: Path) -> list[dict]:
    raw_lines = read_path.read_text(encoding="utf-8").splitlines()
    entries: list[dict] = []
    chapter = ""
    pending_para_break = False

    for raw in raw_lines:
        stripped = raw.strip()
        if not stripped:
            if entries:
                pending_para_break = True
            continue
        if stripped.startswith("#"):
            chapter = stripped.lstrip("#").strip()
            if entries:
                pending_para_break = True
            continue
        entries.append(
            {
                "text": stripped,
                "chapter": chapter,
                "pause_before_ms": 520 if pending_para_break else 260,
            }
        )
        pending_para_break = False

    if entries:
        entries[0]["pause_before_ms"] = 250
    return entries


def build_lines_json(read_path: Path, out_path: Path) -> dict:
    parsed = parse_read_txt(read_path)
    existing_by_text: dict[str, str] = {}
    max_id = 0

    if out_path.exists():
        old = json.loads(out_path.read_text(encoding="utf-8"))
        for item in old.get("lines", []):
            lid = item["id"]
            existing_by_text[item["text"]] = lid
            if lid.startswith("L") and lid[1:].isdigit():
                max_id = max(max_id, int(lid[1:]))

    lines = []
    used_ids: set[str] = set()
    for entry in parsed:
        text = entry["text"]
        if text in existing_by_text and existing_by_text[text] not in used_ids:
            lid = existing_by_text[text]
        else:
            max_id += 1
            lid = f"L{max_id:03d}"
        used_ids.add(lid)
        lines.append(
            {
                "id": lid,
                "chapter": entry["chapter"],
                "text": text,
                "pause_before_ms": entry["pause_before_ms"],
                "sha1": hashlib.sha1(text.encode("utf-8")).hexdigest()[:12],
            }
        )

    payload = {
        "source": str(read_path.name),
        "count": len(lines),
        "lines": lines,
    }
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return payload


def main() -> None:
    parser = argparse.ArgumentParser(description="Build lines.json from read.txt")
    parser.add_argument("episode_dir", type=Path, help="Episode directory (e.g. videos/gpt-6.3-astra)")
    args = parser.parse_args()

    read_path = args.episode_dir / "01-内容" / "read.txt"
    out_path = args.episode_dir / "01-内容" / "lines.json"
    payload = build_lines_json(read_path, out_path)
    print(f"[script_to_lines] Wrote {payload['count']} lines -> {out_path}")


if __name__ == "__main__":
    main()
