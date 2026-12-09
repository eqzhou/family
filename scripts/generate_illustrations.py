"""Batch-generate unified watercolor transparent WebP static illustrations via 4-key OpenAI slots."""

from __future__ import annotations

import argparse
import base64
import json
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import TypedDict

from openai import APIConnectionError, APIStatusError, APITimeoutError, OpenAI
from qinzi_hub.gateway.env_slots import KeySlot, load_key_slots

DEFAULT_PROMPTS_PATH = Path(__file__).resolve().parent / "illustration_prompts.json"


class PromptEntry(TypedDict):
    subject: str
    forbid_text: bool


class PromptCatalog(TypedDict):
    style_base: str
    no_text_guard: str
    items: dict[str, PromptEntry]


def load_prompt_catalog(path: Path = DEFAULT_PROMPTS_PATH) -> PromptCatalog:
    """Load illustration prompt catalog from JSON."""
    raw = json.loads(path.read_text(encoding="utf-8"))
    return PromptCatalog(
        style_base=str(raw["style_base"]),
        no_text_guard=str(raw["no_text_guard"]),
        items=raw["items"],
    )


def _build_full_prompt(catalog: PromptCatalog, entry: PromptEntry) -> str:
    guard = catalog["no_text_guard"] if entry["forbid_text"] else ", no extra words, no watermark"
    return f"{entry['subject']}, {catalog['style_base']}{guard}."


def _compress_to_target(raw_webp: bytes, dest_path: Path, target_px: int = 384) -> int:
    cwebp_bin = shutil.which("cwebp")
    if not cwebp_bin:
        dest_path.write_bytes(raw_webp)
        return len(raw_webp)
    with tempfile.NamedTemporaryFile(suffix=".webp", delete=False) as tmp:
        tmp.write(raw_webp)
        tmp_path = Path(tmp.name)
    try:
        subprocess.run(
            [
                cwebp_bin,
                "-quiet",
                "-q",
                "86",
                "-alpha_q",
                "95",
                "-resize",
                str(target_px),
                str(target_px),
                str(tmp_path),
                "-o",
                str(dest_path),
            ],
            check=True,
        )
    finally:
        tmp_path.unlink(missing_ok=True)
    return dest_path.stat().st_size


def _generate_one(
    key: str,
    prompt: str,
    ordered_slots: list[KeySlot],
    slot_offset: int,
    out_dir: Path,
    model_name: str,
    target_px: int,
) -> tuple[str, bool, str]:
    dest = out_dir / f"{key}.webp"
    total = len(ordered_slots)
    rotated = [ordered_slots[(slot_offset + i) % total] for i in range(total)]

    last_err = "unknown error"
    for slot in rotated:
        client = OpenAI(
            api_key=slot.api_key,
            base_url=slot.base_url,
            timeout=90.0,
            max_retries=1,
        )
        try:
            resp = client.images.generate(
                model=model_name,
                prompt=prompt,
                size="1024x1024",
                quality="medium",
                background="transparent",
                output_format="webp",
                output_compression=88,
            )
            first = resp.data[0] if resp.data else None
            b64_data = getattr(first, "b64_json", None)
            if not b64_data:
                last_err = "empty b64_json"
                continue
            final_size = _compress_to_target(
                base64.b64decode(b64_data), dest, target_px=target_px
            )
            return key, True, f"{final_size // 1024}KB ({slot.slot_label})"
        except (APITimeoutError, APIConnectionError, APIStatusError, ValueError) as exc:
            last_err = f"{type(exc).__name__}: {exc}"
            continue

    return key, False, last_err


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate static watercolor WebP illustrations.")
    parser.add_argument(
        "--out-dir",
        type=Path,
        default=Path("play-together-early-learning/web/public/illustrations"),
    )
    parser.add_argument("--keys", nargs="*", default=None, help="Optional subset of keys to render")
    parser.add_argument("--force", action="store_true", help="Overwrite existing files")
    parser.add_argument("--workers", type=int, default=8, help="Concurrent workers across 4 slots")
    parser.add_argument("--model", default="gpt-image-2.6-flare")
    parser.add_argument("--size", type=int, default=384)
    args = parser.parse_args()

    slots = load_key_slots()
    if not slots:
        print("ERROR: No OpenAI API key slots configured.", file=sys.stderr)
        return 1

    catalog = load_prompt_catalog()
    items = catalog["items"]
    args.out_dir.mkdir(parents=True, exist_ok=True)

    target_keys = args.keys if args.keys else list(items.keys())
    unknown = [k for k in target_keys if k not in items]
    if unknown:
        print(f"ERROR: Unknown icon keys: {unknown}", file=sys.stderr)
        return 1

    todo: list[tuple[int, str, str]] = []
    for idx, key in enumerate(target_keys):
        if (args.out_dir / f"{key}.webp").exists() and not args.force:
            continue
        todo.append((idx, key, _build_full_prompt(catalog, items[key])))

    print(
        f"Rendering {len(todo)}/{len(target_keys)} illustrations into {args.out_dir} "
        f"using {len(slots)} key slots (workers={args.workers})..."
    )
    if not todo:
        print("All requested illustrations already exist.")
        return 0

    failures: list[tuple[str, str]] = []
    done_count = 0
    with ThreadPoolExecutor(max_workers=max(1, min(args.workers, len(todo)))) as pool:
        futures = {
            pool.submit(
                _generate_one, key, prompt, slots, idx, args.out_dir, args.model, args.size
            ): key
            for idx, key, prompt in todo
        }
        for fut in as_completed(futures):
            key, ok, info = fut.result()
            done_count += 1
            status = "OK" if ok else "FAIL"
            print(f"[{done_count:02d}/{len(todo):02d}] {status:4s} {key:14s} -> {info}", flush=True)
            if not ok:
                failures.append((key, info))

    if failures:
        print(f"FAILED {len(failures)} items: {failures}", file=sys.stderr)
        return 2
    print("ALL ILLUSTRATIONS GENERATED SUCCESSFULLY.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
