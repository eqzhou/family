#!/usr/bin/env python3
"""Incremental bilingual TTS prewarm & coverage audit CLI (OpenAI + local MLX Qwen3-TTS).

Usage examples:
  # Audit remote production coverage without modifying anything:
  uv run python scripts/sync_tts_prewarm.py --mode remote --host ty2fly --dry-run

  # Incrementally fill missing clips locally:
  uv run python scripts/sync_tts_prewarm.py --mode local

  # Incrementally fill missing clips on production (local Qwen3-TTS for ZH + OpenAI for EN):
  uv run python scripts/sync_tts_prewarm.py --mode remote --host ty2fly
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from early_learning.english_engine.tts_sync_plan import (
    PlannedAudioClip,
    collect_shared_curriculum_plan,
    collect_user_content_plan,
    compute_missing_clips,
    scan_local_cache_digests,
    summarize_cache_coverage,
)
from qinzi_hub.gateway.llm_gateway import OpenAIAdapter
from qinzi_hub.gateway.tts_cache import CachedTTSService, tts_cache_key

REPO_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_ANCHOR_WAV = REPO_ROOT / "data" / "tts_cache" / "_storyteller_anchor_zh.wav"


def _ssh_opts() -> list[str]:
    return ["-o", "BatchMode=yes", "-o", "ConnectTimeout=12"]


def _fetch_remote_state(
    host: str,
    remote_dir: str,
    work_dir: Path,
    *,
    local_zh_digests: set[str] | None = None,
) -> tuple[Path, dict[str, set[str]]]:
    """Snapshot remote DB read-only and list remote tts_cache bucket digests."""
    local_db = work_dir / "remote_family_learning.db"
    check_set = sorted(local_zh_digests) if local_zh_digests else []
    inv_script = (
        "import json, sys\n"
        "from pathlib import Path\n"
        f"zh_digests = set({check_set!r})\n"
        "root = Path(sys.argv[1]) / 'data' / 'tts_cache'\n"
        "inv = {}\n"
        "if root.is_dir():\n"
        "    for sub in root.iterdir():\n"
        "        if sub.is_dir():\n"
        "            stems = []\n"
        "            for p in sub.glob('*.mp3'):\n"
        "                if not p.is_file() or p.stat().st_size < 512:\n"
        "                    continue\n"
        "                if sub.name == '_shared' and zh_digests and p.stem in zh_digests:\n"
        "                    with p.open('rb') as fh:\n"
        "                        if b'Lavf' not in fh.read(512):\n"
        "                            continue\n"
        "                stems.append(p.stem)\n"
        "            inv[sub.name] = stems\n"
        "print(json.dumps(inv))\n"
    )
    inv_out = subprocess.check_output(
        ["ssh", *_ssh_opts(), host, "python3", "-", remote_dir],
        input=inv_script,
        text=True,
    )
    raw_inv: dict[str, list[str]] = json.loads(inv_out)
    existing = {k: set(v) for k, v in raw_inv.items()}

    dump_script = (
        "import os, sqlite3, sys, tempfile\n"
        "from pathlib import Path\n"
        "src_db = Path(sys.argv[1]) / 'data' / 'family_learning.db'\n"
        "fd, tmp = tempfile.mkstemp(prefix='tts_snap_', suffix='.db')\n"
        "os.close(fd)\n"
        "try:\n"
        "    src = sqlite3.connect(str(src_db), timeout=15.0)\n"
        "    dst = sqlite3.connect(tmp, timeout=15.0)\n"
        "    try:\n"
        "        src.backup(dst)\n"
        "        dst.execute('PRAGMA journal_mode=DELETE')\n"
        "        dst.commit()\n"
        "    finally:\n"
        "        dst.close()\n"
        "        src.close()\n"
        "    sys.stdout.buffer.write(Path(tmp).read_bytes())\n"
        "finally:\n"
        "    for p in (tmp, tmp + '-wal', tmp + '-shm'):\n"
        "        Path(p).unlink(missing_ok=True)\n"
    )
    db_bytes = subprocess.check_output(
        ["ssh", *_ssh_opts(), host, "python3", "-", remote_dir],
        input=dump_script.encode("utf-8"),
    )
    local_db.write_bytes(db_bytes)
    return local_db, existing


def _print_coverage_report(
    plan: list[PlannedAudioClip], existing: dict[str, set[str]], *, heading: str
) -> list[PlannedAudioClip]:
    summaries = summarize_cache_coverage(plan, existing_by_bucket=existing)
    missing = compute_missing_clips(plan, existing_by_bucket=existing)
    print(f"=== {heading} ===")
    for s in summaries:
        print(
            f"  [{s.bucket}] {s.present}/{s.total} ({s.hit_ratio * 100:.1f}%) "
            f"| missing openai={s.missing_openai}, local_zh={s.missing_local_zh}"
        )
    print(f"  TOTAL missing: {len(missing)} / {len(plan)}")
    return missing


def _derive_relaxed_mp3(src_1x: Path, dst_relaxed: Path, speed: float) -> None:
    dst_relaxed.parent.mkdir(parents=True, exist_ok=True)
    tmp = dst_relaxed.with_suffix(".tmp.mp3")
    try:
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-loglevel",
                "error",
                "-i",
                str(src_1x),
                "-af",
                f"atempo={speed:.2f},loudnorm=I=-16:TP=-1.5:LRA=11",
                "-ar",
                "24000",
                "-ac",
                "1",
                "-c:a",
                "libmp3lame",
                "-b:a",
                "96k",
                str(tmp),
            ],
            check=True,
        )
        os.replace(tmp, dst_relaxed)
    finally:
        tmp.unlink(missing_ok=True)


def _synthesize_openai_clips(
    clips: list[PlannedAudioClip], staging_root: Path, *, max_workers: int
) -> int:
    if not clips:
        return 0
    gateway = OpenAIAdapter()

    def _run_one(clip: PlannedAudioClip) -> bool:
        service = CachedTTSService(gateway=gateway, cache_dir=staging_root / clip.bucket_key)
        audio = service.speak(clip.text, voice=clip.voice, speed=clip.speed, style=clip.style)
        return bool(audio)

    with ThreadPoolExecutor(max_workers=max(1, max_workers)) as pool:
        results = list(pool.map(_run_one, clips))
    return sum(results)


def _synthesize_local_zh_clips(
    clips: list[PlannedAudioClip],
    staging_root: Path,
    *,
    anchor_wav: Path,
    existing_root: Path | None,
) -> int:
    if not clips:
        return 0
    clips_1x = [c for c in clips if abs(c.speed - 1.0) < 0.01]
    clips_relaxed = [c for c in clips if abs(c.speed - 1.0) >= 0.01]

    by_bucket: dict[str, list[PlannedAudioClip]] = {}
    for clip in clips_1x:
        by_bucket.setdefault(clip.bucket_key, []).append(clip)

    generated = 0
    with tempfile.TemporaryDirectory(prefix="zh_tts_sync_") as tmp_dir:
        for bucket, items in by_bucket.items():
            payload = [{"digest": c.digest, "text": c.text, "style": c.style} for c in items]
            clips_json = Path(tmp_dir) / f"{bucket}.json"
            clips_json.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
            out_dir = staging_root / bucket
            out_dir.mkdir(parents=True, exist_ok=True)
            _qwen_venv = Path(os.environ.get("QWEN_TTS_PYTHON") or "/Users/eqzhou/Documents/ChatGPT/short-drama-production/.venv-qwen-tts/bin/python")
            subprocess.run(
                [
                    str(_qwen_venv) if _qwen_venv.is_file() else sys.executable,
                    str(REPO_ROOT / "scripts" / "prewarm_local_zh_tts.py"),
                    "--clips-json",
                    str(clips_json),
                    "--out-dir",
                    str(out_dir),
                    "--anchor-wav",
                    str(anchor_wav),
                ],
                check=True,
            )
            generated += sum(1 for c in items if (out_dir / f"{c.digest}.mp3").is_file())

    for clip in clips_relaxed:
        base_digest = tts_cache_key(clip.text, voice=clip.voice, speed=1.0, style=clip.style)
        candidates = [
            staging_root / clip.bucket_key / f"{base_digest}.mp3",
            staging_root / "_shared" / f"{base_digest}.mp3",
        ]
        if existing_root is not None:
            candidates.extend(
                [
                    existing_root / clip.bucket_key / f"{base_digest}.mp3",
                    existing_root / "_shared" / f"{base_digest}.mp3",
                ]
            )
        src_1x = next((p for p in candidates if p.is_file()), None)
        if src_1x is not None:
            _derive_relaxed_mp3(src_1x, staging_root / clip.bucket_key / f"{clip.digest}.mp3", clip.speed)
            generated += 1
    return generated


def _upload_staged_mp3s(host: str, remote_dir: str, staging_root: Path) -> int:
    mp3s = list(staging_root.rglob("*.mp3"))
    if not mp3s:
        return 0
    cmd_tar = ["tar", "-C", str(staging_root), "-czf", "-", *[str(p.relative_to(staging_root)) for p in mp3s]]
    tar_proc = subprocess.Popen(cmd_tar, stdout=subprocess.PIPE)
    assert tar_proc.stdout is not None
    subprocess.run(
        [
            "ssh",
            *_ssh_opts(),
            host,
            f"mkdir -p '{remote_dir}/data/tts_cache' && tar -C '{remote_dir}/data/tts_cache' -xzf -",
        ],
        stdin=tar_proc.stdout,
        check=True,
    )
    tar_proc.wait()
    if tar_proc.returncode != 0:
        raise RuntimeError(f"tar exited with {tar_proc.returncode}")
    return len(mp3s)


def _prune_shadowed_user_cache(host: str | None, remote_dir: str, digests: set[str], local_root: Path | None) -> None:
    if not digests:
        return
    if host is None and local_root is not None:
        for sub in local_root.iterdir():
            if sub.is_dir() and sub.name != "_shared":
                for d in digests:
                    (sub / f"{d}.mp3").unlink(missing_ok=True)
        return
    if host is not None:
        script = (
            f"import sys; from pathlib import Path; digests = set({sorted(digests)!r}); "
            "root = Path(sys.argv[1]) / 'data' / 'tts_cache'; "
            "[p.unlink() for sub in root.iterdir() if sub.is_dir() and sub.name != '_shared' for d in digests if (p := sub / f'{d}.mp3').is_file()]"
        )
        subprocess.run(["ssh", *_ssh_opts(), host, "python3", "-", remote_dir], input=script, text=True, check=True)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Incremental bilingual TTS prewarm & audit CLI")
    parser.add_argument("--mode", choices=("local", "remote"), default="local")
    parser.add_argument("--host", default="ty2fly", help="SSH host for remote mode")
    parser.add_argument("--remote-dir", default="/opt/family-ai-learning")
    parser.add_argument("--local-data-dir", type=Path, default=REPO_ROOT / "data")
    parser.add_argument("--anchor-wav", type=Path, default=DEFAULT_ANCHOR_WAV)
    parser.add_argument("--max-workers", type=int, default=6)
    parser.add_argument("--skip-local-zh", action="store_true")
    parser.add_argument(
        "--refresh-non-local-zh",
        action="store_true",
        help="Re-synthesize shared local_zh clips lacking Lavf headers and clear shadowed user cache copies",
    )
    parser.add_argument("--dry-run", action="store_true", help="Audit coverage only without synthesizing")
    args = parser.parse_args(argv)

    shared_plan = collect_shared_curriculum_plan(include_counting_digits=True)
    zh_shared_digests = (
        {c.digest for c in shared_plan if c.engine == "local_zh"} if args.refresh_non_local_zh else None
    )

    with tempfile.TemporaryDirectory(prefix="family_tts_sync_") as tmp:
        work_dir = Path(tmp)
        if args.mode == "remote":
            db_path, existing = _fetch_remote_state(
                args.host, args.remote_dir, work_dir, local_zh_digests=zh_shared_digests
            )
            staging_root = work_dir / "staged"
            existing_root: Path | None = None
        else:
            db_path = args.local_data_dir / "family_learning.db"
            staging_root = args.local_data_dir / "tts_cache"
            existing = scan_local_cache_digests(staging_root)
            if zh_shared_digests:
                existing["_shared"] = {
                    d
                    for d in existing.get("_shared", set())
                    if d not in zh_shared_digests
                    or b"Lavf" in (staging_root / "_shared" / f"{d}.mp3").read_bytes()[:512]
                }
            existing_root = staging_root

        plan = [
            *shared_plan,
            *collect_user_content_plan(db_path),
        ]
        missing = _print_coverage_report(plan, existing, heading=f"TTS Coverage Audit ({args.mode})")
        if args.dry_run or not missing:
            return 0

        missing_openai = [c for c in missing if c.engine == "openai"]
        missing_zh = [] if args.skip_local_zh else [c for c in missing if c.engine == "local_zh"]

        ok_en = _synthesize_openai_clips(missing_openai, staging_root, max_workers=args.max_workers)
        ok_zh = _synthesize_local_zh_clips(
            missing_zh, staging_root, anchor_wav=args.anchor_wav, existing_root=existing_root
        )
        print(f"Synthesized: openai={ok_en}/{len(missing_openai)}, local_zh={ok_zh}/{len(missing_zh)}")

        if args.mode == "remote":
            uploaded = _upload_staged_mp3s(args.host, args.remote_dir, staging_root)
            print(f"Uploaded {uploaded} delta MP3 files to {args.host}:{args.remote_dir}/data/tts_cache")
            _prune_shadowed_user_cache(args.host, args.remote_dir, zh_shared_digests or set(), None)
            _, after = _fetch_remote_state(args.host, args.remote_dir, work_dir, local_zh_digests=zh_shared_digests)
            _print_coverage_report(plan, after, heading="Post-Sync Remote Coverage")
        else:
            _prune_shadowed_user_cache(None, args.remote_dir, zh_shared_digests or set(), staging_root)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
