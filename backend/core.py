"""CUTWISE backend core: job store, pipeline, signal summary, validators.

Implements docs/ANALYSIS_CONTRACT.md v1. No component invents data:
neural stays unavailable until a genuine TRIBE import; rea-video failure
falls back to labelled ffmpeg scene detection.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import threading
import uuid
from pathlib import Path

import numpy as np

REPO_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = Path(os.environ.get("CUTWISE_DATA_DIR", REPO_ROOT / "data"))
REA_VIDEO_BIN = os.environ.get(
    "REA_VIDEO_BIN", str(Path.home() / "workspace" / "rea-venv" / "bin" / "rea-video")
)
ALLOWED_EXTS = {".mp4", ".mov", ".mkv", ".webm", ".avi", ".m4v"}
MAX_SIZE_BYTES = int(os.environ.get("CUTWISE_MAX_SIZE_MB", "200")) * 1024 * 1024
MAX_DURATION_S = float(os.environ.get("CUTWISE_MAX_DURATION_S", "300"))
VERTICES = 20484

LIMITATIONS = [
    "Predicted fMRI response from TRIBE v2 (facebook/tribev2, CC BY-NC 4.0); "
    "not a live brain scan and not a measure of emotion, attention, boredom or virality.",
    "Signal summary values are descriptive statistics of the predicted response.",
    "Production labels are rea-video's tools-only classification, cited as such.",
]

BANNED_PHRASES = [
    "emotion detected",
    "attention score",
    "boredom",
    "viral",
    "retention guarantee",
]

_lock = threading.Lock()


# ---------------------------------------------------------------- job store
def job_dir(job_id: str) -> Path:
    if not re.fullmatch(r"[A-Za-z0-9_-]+", job_id or ""):
        raise ValueError("invalid job id")
    return DATA_DIR / "jobs" / job_id


def _write_json(path: Path, obj) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(obj, indent=1))
    tmp.replace(path)


def load_analysis(job_id: str) -> dict | None:
    p = job_dir(job_id) / "analysis.json"
    if not p.exists():
        return None
    return json.loads(p.read_text())


def save_analysis(job_id: str, analysis: dict) -> None:
    with _lock:
        _write_json(job_dir(job_id) / "analysis.json", analysis)


def new_analysis(job_id: str) -> dict:
    return {
        "contract_version": 1,
        "job_id": job_id,
        "status": "queued",
        "stage_errors": [],
        "video": {
            "file": "source_video.mp4",
            "duration_s": 0.0,
            "fps": 0.0,
            "width": 0,
            "height": 0,
            "has_audio": False,
            "is_demo_precomputed": False,
        },
        "shots": [],
        "neural": {
            "status": "unavailable",
            "model": "facebook/tribev2",
            "licence": "CC BY-NC 4.0",
            "modalities": ["text", "audio", "video"],
            "mesh": "fsaverage5",
            "vertices": VERTICES,
            "predictions_file": None,
            "timesteps": [],
            "hemodynamic_offset_s": 5.0,
            "offset_applied_by": "none-verified",
            "signal_summary_file": None,
        },
        "recommendations_file": None,
        "limitations": list(LIMITATIONS),
    }


def set_status(job_id: str, status: str, error: tuple[str, str] | None = None) -> dict:
    analysis = load_analysis(job_id)
    analysis["status"] = status
    if error:
        analysis["stage_errors"].append({"stage": error[0], "error": error[1]})
    save_analysis(job_id, analysis)
    return analysis


# ---------------------------------------------------------------- validation
def probe_video(path: Path) -> dict:
    """ffprobe metadata; raises ValueError with a clear message if unreadable."""
    cmd = [
        "ffprobe", "-v", "error", "-show_format", "-show_streams",
        "-of", "json", str(path),
    ]
    out = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
    if out.returncode != 0:
        raise ValueError(f"ffprobe could not read file: {out.stderr.strip()[:300]}")
    info = json.loads(out.stdout)
    streams = info.get("streams", [])
    video = next((s for s in streams if s.get("codec_type") == "video"), None)
    if video is None:
        raise ValueError("no video stream found")
    duration = float(info.get("format", {}).get("duration") or video.get("duration") or 0)
    fps = 0.0
    rate = video.get("avg_frame_rate") or video.get("r_frame_rate") or "0/1"
    try:
        num, den = rate.split("/")
        fps = float(num) / float(den) if float(den) else 0.0
    except (ValueError, ZeroDivisionError):
        fps = 0.0
    return {
        "duration_s": round(duration, 3),
        "fps": round(fps, 3),
        "width": int(video.get("width") or 0),
        "height": int(video.get("height") or 0),
        "video_codec": video.get("codec_name"),
        "audio_codec": next(
            (s.get("codec_name") for s in streams if s.get("codec_type") == "audio"), None
        ),
        "has_audio": any(s.get("codec_type") == "audio" for s in streams),
        "format": info.get("format", {}).get("format_name"),
        "size_bytes": path.stat().st_size,
    }


def validate_upload(filename: str, size_bytes: int) -> None:
    ext = Path(filename or "").suffix.lower()
    if ext not in ALLOWED_EXTS:
        raise ValueError(f"unsupported extension '{ext}'; allowed: {sorted(ALLOWED_EXTS)}")
    if size_bytes <= 0:
        raise ValueError("empty file")
    if size_bytes > MAX_SIZE_BYTES:
        raise ValueError(f"file too large: {size_bytes} bytes > limit {MAX_SIZE_BYTES}")


# ---------------------------------------------------------------- shot parsing
def parse_breakdown(breakdown: dict, job_path: Path) -> list[dict]:
    """rea-video breakdown.json -> contract shots[]. Copies keyframes if present."""
    shots = []
    thumbs = job_path / "thumbnails"
    for s in breakdown.get("shots", []):
        shot_id = s.get("id") or f"shot_{int(s.get('index', len(shots) + 1)):03d}"
        idx = int(s.get("index", len(shots) + 1))
        keyframe = None
        # rea-video per-shot sheet; frames/scene_NN_mid.jpg covers only layer scenes
        assets = s.get("assets") or {}
        candidates = [
            job_path / "rea_video" / assets.get("first_frame", ""),
            job_path / "rea_video" / assets.get("sheet", ""),
            job_path / "rea_video" / "frames" / f"scene_{idx:02d}_mid.jpg",
        ]
        src = next((c for c in candidates if c.is_file()), None)
        if src is not None:
            thumbs.mkdir(parents=True, exist_ok=True)
            dst = thumbs / f"{shot_id}.jpg"
            shutil.copyfile(src, dst)
            keyframe = f"thumbnails/{shot_id}.jpg"
        base = s.get("base") or {}
        shots.append(
            {
                "id": shot_id,
                "index": idx,
                "start_s": float(s["start"]),
                "end_s": float(s["end"]),
                "keyframe": keyframe,
                "production_label": base.get("label"),
                "label_confidence": base.get("confidence"),
                "source": "rea-video",
            }
        )
    return shots


def ffmpeg_scene_shots(video: Path, duration_s: float, job_path: Path) -> list[dict]:
    """Fallback: ffmpeg scene-change detection. Labelled, never passed off as rea-video."""
    cmd = [
        "ffmpeg", "-i", str(video),
        "-filter:v", "select='gt(scene,0.4)',showinfo",
        "-f", "null", "-",
    ]
    out = subprocess.run(cmd, capture_output=True, text=True, timeout=300)
    cuts = [0.0]
    for m in re.finditer(r"pts_time:([0-9.]+)", out.stderr):
        t = float(m.group(1))
        if t > cuts[-1] + 0.1:
            cuts.append(t)
    bounds = cuts + [duration_s]
    shots = []
    thumbs = job_path / "thumbnails"
    for i in range(len(bounds) - 1):
        start, end = bounds[i], bounds[i + 1]
        shot_id = f"shot_{i + 1:03d}"
        keyframe = None
        thumbs.mkdir(parents=True, exist_ok=True)
        dst = thumbs / f"{shot_id}.jpg"
        mid = (start + end) / 2
        r = subprocess.run(
            ["ffmpeg", "-y", "-ss", str(mid), "-i", str(video),
             "-frames:v", "1", "-q:v", "3", str(dst)],
            capture_output=True, text=True, timeout=60,
        )
        if r.returncode == 0 and dst.exists():
            keyframe = f"thumbnails/{shot_id}.jpg"
        shots.append(
            {
                "id": shot_id,
                "index": i + 1,
                "start_s": round(start, 3),
                "end_s": round(end, 3),
                "keyframe": keyframe,
                "production_label": None,
                "label_confidence": None,
                "source": "ffmpeg-fallback",
            }
        )
    return shots


# ---------------------------------------------------------------- pipeline
def run_pipeline(job_id: str) -> None:
    """Background thread: validating -> preparing_video -> analysing_shots -> completed/failed.

    TRIBE import is a separate explicit step; neural stays unavailable until then.
    """
    job_path = job_dir(job_id)
    video = job_path / "source_video.mp4"
    try:
        set_status(job_id, "validating")
        meta = probe_video(video)
        if meta["duration_s"] > MAX_DURATION_S:
            raise ValueError(
                f"duration {meta['duration_s']}s exceeds limit {MAX_DURATION_S}s"
            )
        _write_json(job_path / "metadata.json", meta)

        set_status(job_id, "preparing_video")
        analysis = load_analysis(job_id)
        analysis["video"].update(
            duration_s=meta["duration_s"], fps=meta["fps"], width=meta["width"],
            height=meta["height"], has_audio=meta["has_audio"],
        )
        save_analysis(job_id, analysis)

        set_status(job_id, "analysing_shots")
        shots = None
        try:
            out_dir = job_path / "rea_video"
            cmd = [
                REA_VIDEO_BIN, "--lang", "en", "decompose", str(video),
                "-o", str(out_dir),
                "--no-stems", "--no-packaging", "--no-ocr", "--no-vlm",
            ]
            r = subprocess.run(cmd, capture_output=True, text=True, timeout=1800)
            breakdown_path = out_dir / "breakdown.json"
            if r.returncode != 0 or not breakdown_path.exists():
                raise RuntimeError(
                    f"rea-video exit {r.returncode}: {(r.stderr or r.stdout)[-500:]}"
                )
            breakdown = json.loads(breakdown_path.read_text())
            shots = parse_breakdown(breakdown, job_path)
            if not shots:
                raise RuntimeError("rea-video produced zero shots")
        except Exception as exc:  # explicit fallback, labelled
            analysis = load_analysis(job_id)
            analysis["stage_errors"].append(
                {"stage": "analysing_shots", "error": f"rea-video failed, ffmpeg fallback used: {exc}"}
            )
            save_analysis(job_id, analysis)
            shots = ffmpeg_scene_shots(video, meta["duration_s"], job_path)

        analysis = load_analysis(job_id)
        analysis["shots"] = shots
        analysis["status"] = "completed"
        save_analysis(job_id, analysis)
    except Exception as exc:
        try:
            set_status(job_id, "failed", error=("pipeline", str(exc)))
        except Exception:
            pass


def create_job(filename: str, data: bytes) -> str:
    validate_upload(filename, len(data))
    job_id = uuid.uuid4().hex[:12]
    job_path = job_dir(job_id)
    job_path.mkdir(parents=True, exist_ok=False)
    (job_path / "source_video.mp4").write_bytes(data)
    save_analysis(job_id, new_analysis(job_id))
    thread = threading.Thread(target=run_pipeline, args=(job_id,), daemon=True)
    thread.start()
    return job_id


# ---------------------------------------------------------------- TRIBE import
def compute_signal_summary(preds: np.ndarray, segments: list[dict]) -> dict:
    """Documented descriptive statistics per contract. preds: (T, 20484)."""
    preds = np.asarray(preds, dtype=np.float64)
    abs_preds = np.abs(preds)
    series = []
    for i in range(preds.shape[0]):
        seg = segments[i] if i < len(segments) else {}
        series.append(
            {
                "index": i,
                "start_s": float(seg.get("start", i)),
                "end_s": float(seg.get("end", i + 1)),
                "mean_response": float(preds[i].mean()),
                "mean_abs_response": float(abs_preds[i].mean()),
                "p90_abs_response": float(np.percentile(abs_preds[i], 90)),
                "vertex_std": float(preds[i].std()),
            }
        )
    return {
        "method": (
            "Per-timestep descriptive statistics over all 20484 fsaverage5 vertices "
            "of the raw TRIBE v2 predicted fMRI response: mean, mean absolute value, "
            "90th percentile of absolute value, standard deviation. "
            "No ROI/atlas mapping. Not attention/emotion/engagement."
        ),
        "parameters": {"vertices": int(preds.shape[1]), "timesteps": int(preds.shape[0])},
        "series": series,
    }


def import_tribe(job_id: str, npz_bytes: bytes, segments: list, metadata: dict) -> dict:
    job_path = job_dir(job_id)
    analysis = load_analysis(job_id)
    if analysis is None:
        raise KeyError(job_id)
    tribe_dir = job_path / "tribe"
    tribe_dir.mkdir(parents=True, exist_ok=True)
    npz_path = tribe_dir / "predictions.npz"
    npz_path.write_bytes(npz_bytes)
    try:
        with np.load(npz_path) as z:
            key = "preds" if "preds" in z.files else z.files[0]
            preds = z[key]
    except Exception as exc:
        raise ValueError(f"predictions.npz unreadable: {exc}") from exc
    if preds.ndim != 2 or preds.shape[1] != VERTICES:
        raise ValueError(
            f"predictions shape {preds.shape} invalid; expected (T, {VERTICES})"
        )
    if not isinstance(segments, list) or len(segments) != preds.shape[0]:
        raise ValueError(
            f"segments length must equal timesteps {preds.shape[0]}, got "
            f"{len(segments) if isinstance(segments, list) else type(segments).__name__}"
        )
    timesteps = []
    norm_segments = []
    for i, seg in enumerate(segments):
        start = float(seg["start"])
        end = float(seg["end"])
        norm_segments.append({"index": i, "start": start, "end": end})
        timesteps.append({"index": i, "start_s": start, "end_s": end})

    _write_json(tribe_dir / "segments.json", norm_segments)
    _write_json(tribe_dir / "inference_metadata.json", metadata or {})
    summary = compute_signal_summary(preds, norm_segments)
    _write_json(job_path / "signal_summary.json", summary)

    offset_by = (metadata or {}).get("offset_applied_by", "none-verified")
    if offset_by not in ("model", "cutwise", "none-verified"):
        offset_by = "none-verified"
    analysis["neural"].update(
        status="completed",
        predictions_file="tribe/predictions.npz",
        timesteps=timesteps,
        offset_applied_by=offset_by,
        signal_summary_file="signal_summary.json",
    )
    if isinstance(metadata, dict) and metadata.get("modalities"):
        analysis["neural"]["modalities"] = metadata["modalities"]
    save_analysis(job_id, analysis)
    return analysis


# ---------------------------------------------------------------- recommendations
REC_FIELDS = [
    "start_time", "end_time", "observation", "visual_evidence", "shot_evidence",
    "neural_signal_evidence", "possible_interpretation", "suggested_edit",
    "confidence", "limitations",
]


def validate_recommendations(recs, analysis: dict) -> list[str]:
    """Returns list of validation errors (empty = valid). Per contract + spec Stage 6."""
    errors: list[str] = []
    if not isinstance(recs, list):
        return ["recommendations must be a list"]
    if len(recs) > 5:
        errors.append(f"too many recommendations: {len(recs)} > 5 (few over many)")
    duration = float(analysis["video"]["duration_s"])
    shot_ids = {s["id"] for s in analysis.get("shots", [])}
    n_timesteps = len(analysis.get("neural", {}).get("timesteps", []))
    for i, rec in enumerate(recs):
        if not isinstance(rec, dict):
            errors.append(f"rec[{i}] not an object")
            continue
        for field in REC_FIELDS:
            if field not in rec:
                errors.append(f"rec[{i}] missing field '{field}'")
        start, end = rec.get("start_time"), rec.get("end_time")
        if not isinstance(start, (int, float)) or not isinstance(end, (int, float)):
            errors.append(f"rec[{i}] start_time/end_time must be numbers")
        elif not (0 <= start < end <= duration):
            errors.append(
                f"rec[{i}] times {start}-{end} outside duration 0-{duration}"
            )
        if rec.get("confidence") not in ("low", "moderate", "high"):
            errors.append(f"rec[{i}] confidence must be low|moderate|high")
        # evidence references: shot ids / timestep refs mentioned must exist
        for field in ("shot_evidence", "visual_evidence", "neural_signal_evidence"):
            for item in rec.get(field) or []:
                text = str(item)
                for sid in re.findall(r"shot_\d+", text):
                    if sid not in shot_ids:
                        errors.append(f"rec[{i}] {field} references nonexistent {sid}")
                for ts in re.findall(r"timestep[_ ]?(\d+)", text, re.IGNORECASE):
                    if int(ts) >= n_timesteps:
                        errors.append(
                            f"rec[{i}] {field} references nonexistent timestep {ts}"
                        )
        blob = json.dumps(rec).lower()
        for phrase in BANNED_PHRASES:
            if phrase in blob:
                errors.append(f"rec[{i}] banned claim phrase: '{phrase}'")
    return errors


# ---------------------------------------------------------------- read helpers for API
def list_jobs() -> list[dict]:
    """Summaries of jobs with a readable analysis.json, newest analysis first.

    Directories with an invalid id, a missing or unreadable analysis.json, or
    an analysis missing the fields used here are skipped.
    """
    root = DATA_DIR / "jobs"
    if not root.is_dir():
        return []
    rows = []
    for entry in root.iterdir():
        try:
            if not entry.is_dir():
                continue
            path = job_dir(entry.name) / "analysis.json"
            mtime = path.stat().st_mtime
            analysis = json.loads(path.read_text())
            summary = {
                "job_id": entry.name,
                "status": analysis["status"],
                "neural_status": analysis["neural"]["status"],
                "is_demo_precomputed": bool(
                    analysis["video"].get("is_demo_precomputed", False)
                ),
                "duration_s": analysis["video"]["duration_s"],
                "shots": len(analysis["shots"]),
            }
        except (OSError, ValueError, KeyError, TypeError, AttributeError):
            continue
        rows.append((mtime, entry.name, summary))
    rows.sort(key=lambda r: (r[0], r[1]), reverse=True)
    return [summary for _, _, summary in rows]


def load_predictions(job_id: str) -> np.ndarray:
    """Raw (T, VERTICES) array from tribe/predictions.npz, same key rule as import_tribe.

    Raises FileNotFoundError if the file is absent and ValueError if it is unreadable
    or has the wrong shape.
    """
    path = job_dir(job_id) / "tribe" / "predictions.npz"
    if not path.exists():
        raise FileNotFoundError(path.name)
    try:
        with np.load(path) as z:
            key = "preds" if "preds" in z.files else z.files[0]
            preds = z[key]
    except Exception as exc:
        raise ValueError(f"predictions.npz unreadable: {exc}") from exc
    if preds.ndim != 2 or preds.shape[1] != VERTICES:
        raise ValueError(
            f"predictions shape {preds.shape} invalid; expected (T, {VERTICES})"
        )
    return preds
