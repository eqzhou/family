#!/usr/bin/env python3
"""Batch-generate warm natural Chinese narrations & fixed prompts via local MLX Qwen3-TTS 1.7B.

Uses Qwen3-TTS-12Hz-1.7B-VoiceDesign-8bit once to craft a warm children's picture-book
storyteller reference anchor (~6s), then clones that exact consistent timbre across all
fixed Chinese clips + saved storybook Chinese pages via Qwen3-TTS-12Hz-1.7B-Base-8bit
batched GPU inference, writing loudness-normalized MP3s named by CachedTTSService v2 keys.
"""

from __future__ import annotations

import argparse
import gc
import json
import os
import subprocess
import tempfile
import time
from pathlib import Path
from typing import Any

import numpy as np
import soundfile as sf

DEFAULT_DESIGN_MODEL = Path(
    "/Users/eqzhou/Documents/ChatGPT/short-drama-production/models/Qwen3-TTS-12Hz-1.7B-VoiceDesign-8bit"
)
DEFAULT_BASE_MODEL = Path(
    "/Users/eqzhou/Documents/ChatGPT/short-drama-production/models/Qwen3-TTS-12Hz-1.7B-Base-8bit"
)

ANCHOR_TEXT = "欢迎来到彩色森林绘本屋！今天的故事特别好玩，让我们笑着一起出发吧！"
ANCHOR_INSTRUCT = (
    "温柔亲切的年轻女性中文儿童绘本主播声线，音色清澈甜暖、自然带着微笑，"
    "像哄五岁孩子听睡前绘本的姐姐一样生动有画面感，吐字清晰圆润、语速舒缓自然、轻重起伏生动，毫无播音腔或机械感。"
)


def _trim_silence(audio: np.ndarray, sr: int, threshold: float = 0.008) -> np.ndarray:
    if audio.size == 0:
        return audio
    mask = np.abs(audio) > threshold
    if not np.any(mask):
        return audio
    idx = np.flatnonzero(mask)
    pad = int(0.08 * sr)
    start = max(0, int(idx[0]) - pad)
    end = min(audio.size, int(idx[-1]) + pad)
    return audio[start:end]


def _encode_normalized_mp3(audio: np.ndarray, sr: int, out_mp3: Path) -> None:
    out_mp3.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
        wav_path = Path(tf.name)
    tmp_mp3 = out_mp3.with_suffix(".tmp.mp3")
    try:
        sf.write(str(wav_path), audio.astype(np.float32), sr)
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-loglevel",
                "error",
                "-i",
                str(wav_path),
                "-af",
                "loudnorm=I=-16:TP=-1.5:LRA=11",
                "-ar",
                "24000",
                "-ac",
                "1",
                "-c:a",
                "libmp3lame",
                "-b:a",
                "96k",
                str(tmp_mp3),
            ],
            check=True,
        )
        os.replace(tmp_mp3, out_mp3)
    finally:
        wav_path.unlink(missing_ok=True)
        tmp_mp3.unlink(missing_ok=True)


def _is_duration_sane(text: str, dur: float, rms: float) -> bool:
    if rms < 0.012 or dur < 0.55:
        return False
    char_count = max(4, len(text))
    max_dur = max(6.5, char_count * 0.42 + 2.5)
    min_dur = max(0.55, char_count * 0.10)
    return min_dur <= dur <= max_dur


def _ensure_anchor(anchor_wav: Path, design_model_dir: Path) -> Path:
    if anchor_wav.is_file() and anchor_wav.stat().st_size > 20_000:
        print(f"Reusing existing storyteller anchor: {anchor_wav}")
        return anchor_wav

    import mlx.core as mx
    from mlx_audio.tts.utils import load_model

    print(f"Designing warm children's storyteller anchor with {design_model_dir.name}...")
    model = load_model(str(design_model_dir))
    best_audio: np.ndarray | None = None
    best_sr = 24000
    for attempt in range(1, 4):
        chunks = []
        for res in model.generate_voice_design(
            text=ANCHOR_TEXT,
            instruct=ANCHOR_INSTRUCT,
            language="chinese",
            temperature=0.60,
        ):
            chunks.append(np.asarray(res.audio, dtype=np.float32))
            best_sr = res.sample_rate
        audio = _trim_silence(np.concatenate(chunks), best_sr)
        dur = len(audio) / best_sr
        rms = float(np.sqrt(np.mean(audio**2))) if audio.size else 0.0
        print(f"  anchor attempt {attempt}: dur={dur:.2f}s rms={rms:.4f}")
        if 4.5 <= dur <= 10.5 and rms > 0.02:
            best_audio = audio
            break
        best_audio = audio

    assert best_audio is not None
    anchor_wav.parent.mkdir(parents=True, exist_ok=True)
    sf.write(str(anchor_wav), best_audio, best_sr)
    del model
    gc.collect()
    mx.clear_cache()
    return anchor_wav


def _synthesize_single(
    model: Any,
    text: str,
    ref_wav: Path,
    temperature: float = 0.45,
) -> tuple[np.ndarray, int]:
    max_tokens = min(900, max(120, len(text) * 8 + 90))
    chunks = []
    sr = 24000
    for res in model.generate(
        text=text,
        ref_audio=str(ref_wav),
        ref_text=ANCHOR_TEXT,
        lang_code="chinese",
        temperature=temperature,
        max_tokens=max_tokens,
    ):
        chunks.append(np.asarray(res.audio, dtype=np.float32))
        sr = res.sample_rate
    audio = _trim_silence(np.concatenate(chunks) if chunks else np.zeros(0, dtype=np.float32), sr)
    return audio, sr


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate local MLX Qwen3-TTS Chinese cache MP3s")
    parser.add_argument(
        "--clips-json", type=Path, required=True, help="JSON list of {digest,text,style}"
    )
    parser.add_argument(
        "--out-dir",
        type=Path,
        default=Path(__file__).resolve().parents[1] / "data" / "tts_cache" / "_shared",
        help="Output directory (default: data/tts_cache/_shared; explicit paths preserved)",
    )
    parser.add_argument(
        "--anchor-wav", type=Path, required=True, help="Storyteller reference anchor WAV"
    )
    parser.add_argument("--batch-size", type=int, default=6)
    parser.add_argument("--overwrite", action="store_true")
    args = parser.parse_args()

    raw_clips: list[dict[str, Any]] = json.loads(args.clips_json.read_text(encoding="utf-8"))
    pending: list[tuple[dict[str, Any], str, Path]] = []
    for item in raw_clips:
        digest = str(item["digest"])
        out_mp3 = args.out_dir / f"{digest}.mp3"
        if args.overwrite or not out_mp3.is_file() or out_mp3.stat().st_size < 1000:
            pending.append((item, digest, out_mp3))

    print(f"Total Chinese clips: {len(raw_clips)} | Pending to synthesize: {len(pending)}")
    if not pending:
        return 0

    anchor_wav = _ensure_anchor(args.anchor_wav, DEFAULT_DESIGN_MODEL)

    import mlx.core as mx
    from mlx_audio.tts.utils import load_model

    t0 = time.time()
    print(f"Loading Base cloning model: {DEFAULT_BASE_MODEL.name}...")
    model = load_model(str(DEFAULT_BASE_MODEL))
    print(f"Loaded Base model in {time.time() - t0:.1f}s")

    # Sort by text length so each GPU batch has tightly matched durations
    pending.sort(key=lambda item: len(str(item[0]["text"])))
    manifest: list[dict[str, Any]] = []
    done = 0
    retries = 0
    batch_size = max(1, args.batch_size)

    for start in range(0, len(pending), batch_size):
        batch = pending[start : start + batch_size]
        texts = [str(item[0]["text"]) for item in batch]
        max_len = max(len(t) for t in texts)
        max_tokens = min(900, max(120, max_len * 7 + 80))

        t_b = time.time()
        by_idx: dict[int, list[np.ndarray]] = {i: [] for i in range(len(batch))}
        sr = 24000
        for res in model.batch_generate(
            texts=texts,
            ref_audio=str(anchor_wav),
            ref_text=ANCHOR_TEXT,
            lang_code="chinese",
            temperature=0.52,
            max_tokens=max_tokens,
        ):
            by_idx[res.sequence_idx].append(np.asarray(res.audio, dtype=np.float32))
            sr = res.sample_rate

        for idx, (clip, digest, out_mp3) in enumerate(batch):
            text = str(clip["text"])
            parts = by_idx.get(idx) or []
            audio = _trim_silence(
                np.concatenate(parts) if parts else np.zeros(0, dtype=np.float32), sr
            )
            dur = len(audio) / sr if audio.size else 0.0
            rms = float(np.sqrt(np.mean(audio**2))) if audio.size else 0.0

            if not _is_duration_sane(text, dur, rms):
                retries += 1
                print(f"  [retry] '{text[:24]}' (bad dur={dur:.2f}s rms={rms:.4f})")
                audio, sr = _synthesize_single(model, text, anchor_wav, temperature=0.42)
                dur = len(audio) / sr if audio.size else 0.0
                rms = float(np.sqrt(np.mean(audio**2))) if audio.size else 0.0

            _encode_normalized_mp3(audio, sr, out_mp3)
            done += 1
            manifest.append(
                {
                    "digest": digest,
                    "text": text,
                    "style": str(clip.get("style", "story_zh")),
                    "duration_s": round(dur, 2),
                    "bytes": out_mp3.stat().st_size,
                }
            )

        elapsed = time.time() - t_b
        print(
            f"Batch {start // batch_size + 1}/{(len(pending) + batch_size - 1) // batch_size}: "
            f"{done}/{len(pending)} clips ({elapsed:.1f}s, {elapsed / len(batch):.2f}s/clip)",
            flush=True,
        )
        mx.clear_cache()

    manifest_path = args.out_dir / "_local_zh_manifest.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(
        f"Completed {done} Chinese clips (retries={retries}) in {time.time() - t0:.1f}s -> {args.out_dir}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
