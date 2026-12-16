"""NeuroScene AI backend core: job store, pipeline, signal summary, validators.

Implements docs/ANALYSIS_CONTRACT.md v1. No component invents data:
neural stays unavailable until a genuine TRIBE import; rea-video failure
falls back to labelled ffmpeg scene detection.
"""
from __future__ import annotations

import base64
import json
import os
import re
import shutil
import subprocess
import threading
import uuid
from pathlib import Path

import httpx
import numpy as np

REPO_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = Path(os.environ.get("CUTWISE_DATA_DIR", REPO_ROOT / "data"))
REA_VIDEO_BIN = os.environ.get(
    "REA_VIDEO_BIN", str(Path.home() / "workspace" / "rea-venv" / "bin" / "rea-video")
)
VIDEO_EXTS = {".mp4", ".mov", ".mkv", ".webm", ".avi", ".m4v"}
IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp"}
AUDIO_EXTS = {".mp3", ".wav", ".m4a", ".aac", ".ogg", ".flac"}
ALLOWED_EXTS = VIDEO_EXTS | IMAGE_EXTS | AUDIO_EXTS
MAX_SIZE_BYTES = int(os.environ.get("CUTWISE_MAX_SIZE_MB", "200")) * 1024 * 1024
MAX_DURATION_S = float(os.environ.get("CUTWISE_MAX_DURATION_S", "300"))
VERTICES = 20484
GEMINI_MODEL = "gemini-2.5-flash"
GEMINI_API_URL = (
    f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent"
)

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


def classify_stimulus(filename: str) -> str:
    ext = Path(filename or "").suffix.lower()
    if ext in IMAGE_EXTS:
        return "image"
    if ext in AUDIO_EXTS:
        return "audio"
    return "video"


def new_analysis(
    job_id: str,
    stimulus_kind: str = "video",
    source_filename: str | None = None,
) -> dict:
    modalities = (
        ["audio"]
        if stimulus_kind == "audio"
        else ["video"]
        if stimulus_kind == "image"
        else ["text", "audio", "video"]
    )
    return {
        "contract_version": 1,
        "job_id": job_id,
        "status": "queued",
        "stage_errors": [],
        "stimulus": {
            "kind": stimulus_kind,
            "source_filename": source_filename,
            "converted_still": stimulus_kind == "image",
        },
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
            "modalities": modalities,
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
def probe_audio(path: Path) -> dict:
    """ffprobe audio-only metadata; raises ValueError if no audio stream."""
    cmd = [
        "ffprobe", "-v", "error", "-show_format", "-show_streams",
        "-of", "json", str(path),
    ]
    out = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
    if out.returncode != 0:
        raise ValueError(f"ffprobe could not read audio file: {out.stderr.strip()[:300]}")
    info = json.loads(out.stdout)
    streams = info.get("streams", [])
    audio = next((s for s in streams if s.get("codec_type") == "audio"), None)
    if audio is None:
        raise ValueError("no audio stream found")
    duration = float(info.get("format", {}).get("duration") or audio.get("duration") or 0)
    return {
        "duration_s": round(duration, 3),
        "fps": 0.0,
        "width": 0,
        "height": 0,
        "video_codec": None,
        "audio_codec": audio.get("codec_name"),
        "has_audio": True,
        "format": info.get("format", {}).get("format_name"),
        "size_bytes": path.stat().st_size,
    }


def convert_image_to_video(src_image: Path, dst_video: Path, duration_s: float = 2.0) -> None:
    """Convert an uploaded still image into a short silent mp4 video stimulus."""
    cmd = [
        "ffmpeg", "-y", "-loop", "1", "-i", str(src_image),
        "-t", str(duration_s), "-r", "24",
        "-vf", "scale=trunc((iw+1)/2)*2:trunc((ih+1)/2)*2,format=yuv420p",
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        str(dst_video),
    ]
    out = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
    if out.returncode != 0 or not dst_video.exists():
        raise ValueError(f"ffmpeg could not convert still image: {out.stderr.strip()[:300]}")


def find_source_upload(job_path: Path, prefix: str) -> Path | None:
    for p in sorted(job_path.glob(f"{prefix}.*")):
        if p.is_file():
            return p
    return None


def run_pipeline(job_id: str) -> None:
    """Background thread: validating -> preparing_video -> analysing_shots -> completed/failed.

    TRIBE import is a separate explicit step; neural stays unavailable until then.
    """
    job_path = job_dir(job_id)
    video = job_path / "source_video.mp4"
    try:
        analysis = load_analysis(job_id)
        stimulus_kind = (analysis.get("stimulus") or {}).get("kind", "video")

        if stimulus_kind == "audio":
            audio_path = find_source_upload(job_path, "source_audio")
            if audio_path is None:
                raise ValueError("source audio file missing")
            set_status(job_id, "validating")
            meta = probe_audio(audio_path)
            if meta["duration_s"] > MAX_DURATION_S:
                raise ValueError(
                    f"duration {meta['duration_s']}s exceeds limit {MAX_DURATION_S}s"
                )
            _write_json(job_path / "metadata.json", meta)

            set_status(job_id, "preparing_video")
            analysis = load_analysis(job_id)
            analysis["video"].update(
                file=audio_path.name,
                duration_s=meta["duration_s"],
                fps=0.0,
                width=0,
                height=0,
                has_audio=True,
            )
            analysis["neural"]["modalities"] = ["audio"]
            analysis["shots"] = []
            analysis["stage_errors"].append(
                {
                    "stage": "running_tribe",
                    "error": "Neural predictions are unavailable for audio-only stimuli until paired with video.",
                }
            )
            analysis["status"] = "completed"
            save_analysis(job_id, analysis)
            return

        if stimulus_kind == "image":
            src_image = find_source_upload(job_path, "source_image")
            if src_image is None:
                raise ValueError("source image file missing")
            set_status(job_id, "validating")
            convert_image_to_video(src_image, video, duration_s=2.0)
        else:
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
        save_analysis(job_id, analysis)

        run_tribe_inference(job_id, video)

        analysis = load_analysis(job_id)
        analysis["status"] = "completed"
        save_analysis(job_id, analysis)
    except Exception as exc:
        try:
            set_status(job_id, "failed", error=("pipeline", str(exc)))
        except Exception:
            pass


def create_job(filename: str, data: bytes) -> str:
    validate_upload(filename, len(data))
    kind = classify_stimulus(filename)
    ext = Path(filename or "").suffix.lower() or ".mp4"
    job_id = uuid.uuid4().hex[:12]
    job_path = job_dir(job_id)
    try:
        job_path.mkdir(parents=True, exist_ok=False)
        if kind == "image":
            (job_path / f"source_image{ext}").write_bytes(data)
        elif kind == "audio":
            (job_path / f"source_audio{ext}").write_bytes(data)
        else:
            (job_path / "source_video.mp4").write_bytes(data)
        source_name = Path(filename).name if filename else None
        save_analysis(
            job_id,
            new_analysis(job_id, stimulus_kind=kind, source_filename=source_name),
        )
    except Exception:
        shutil.rmtree(job_path, ignore_errors=True)
        raise
    thread = threading.Thread(target=run_pipeline, args=(job_id,), daemon=True)
    thread.start()
    return job_id


# ---------------------------------------------------------------- TRIBE import
def _tribe_providers() -> list[tuple[str, str, str, float]]:
    """Return configured TRIBE inference endpoints in failover order."""
    default_timeout = float(os.environ.get("TRIBE_API_TIMEOUT_S", "120"))
    candidates = [
        (
            "primary",
            os.environ.get("TRIBE_API_URL", "").strip(),
            os.environ.get("TRIBE_API_TOKEN", "").strip(),
            default_timeout,
        ),
        (
            "secondary",
            os.environ.get("TRIBE_API_URL_2", "").strip(),
            os.environ.get("TRIBE_API_TOKEN_2", "").strip(),
            float(os.environ.get("TRIBE_API_TIMEOUT_S_2", str(default_timeout))),
        ),
    ]
    return [c for c in candidates if c[1]]


def run_tribe_inference(job_id: str, video_path: Path) -> None:
    """Optional TRIBE provider chain: primary TRIBE_API_URL -> secondary TRIBE_API_URL_2.

    Tries primary, and on failure/timeout/invalid artifact tries secondary once.
    When unset or all providers fail, neural stays honestly unavailable and the
    job continues cleanly (never substitutes sample data).
    """
    providers = _tribe_providers()
    if not providers:
        return
    set_status(job_id, "running_tribe")
    failures: list[str] = []
    for name, url, token, timeout_s in providers:
        try:
            headers = {"X-Tribe-Token": token} if token else {}
            with video_path.open("rb") as fh:
                resp = httpx.post(
                    url,
                    data={"job_id": job_id},
                    files={"video": (video_path.name, fh, "video/mp4")},
                    headers=headers,
                    timeout=timeout_s,
                )
            if resp.status_code >= 400:
                raise RuntimeError(f"HTTP {resp.status_code}")
            payload = resp.json()
            npz_b64 = payload.get("predictions_npz_b64")
            if not isinstance(npz_b64, str) or not npz_b64:
                raise ValueError("response missing predictions_npz_b64")
            npz_bytes = base64.b64decode(npz_b64)
            segments = payload.get("segments")
            raw_meta = payload.get("inference_metadata")
            metadata = dict(raw_meta) if isinstance(raw_meta, dict) else {}
            metadata["provider"] = name
            set_status(job_id, "processing_signals")
            import_tribe(job_id, npz_bytes, segments, metadata)
            return
        except Exception as exc:
            failures.append(f"{name}: {exc}")

    analysis = load_analysis(job_id)
    if analysis is not None:
        analysis["neural"]["status"] = "unavailable"
        analysis["neural"]["provider"] = "unavailable"
        analysis["stage_errors"].append(
            {
                "stage": "running_tribe",
                "error": f"TRIBE inference unavailable: {'; '.join(failures)}",
            }
        )
        save_analysis(job_id, analysis)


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
    if not np.all(np.isfinite(preds)):
        raise ValueError("predictions contain NaN or non-finite values")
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
    if isinstance(metadata, dict):
        if metadata.get("modalities"):
            analysis["neural"]["modalities"] = metadata["modalities"]
        if metadata.get("provider"):
            analysis["neural"]["provider"] = str(metadata["provider"])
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


RECOMMENDATION_RESPONSE_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "recommendations": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "start_time": {"type": "NUMBER"},
                    "end_time": {"type": "NUMBER"},
                    "observation": {"type": "STRING"},
                    "visual_evidence": {"type": "ARRAY", "items": {"type": "STRING"}},
                    "shot_evidence": {"type": "ARRAY", "items": {"type": "STRING"}},
                    "neural_signal_evidence": {"type": "ARRAY", "items": {"type": "STRING"}},
                    "possible_interpretation": {"type": "STRING"},
                    "suggested_edit": {"type": "STRING"},
                    "confidence": {"type": "STRING", "enum": ["low", "moderate", "high"]},
                    "limitations": {"type": "ARRAY", "items": {"type": "STRING"}},
                },
                "required": REC_FIELDS,
            },
        }
    },
    "required": ["recommendations"],
}


def load_recommendations(job_id: str) -> list[dict]:
    path = job_dir(job_id) / "recommendations.json"
    if not path.exists():
        return []
    try:
        data = json.loads(path.read_text())
        return data if isinstance(data, list) else []
    except (OSError, json.JSONDecodeError):
        return []


def _set_recommendation_stage_error(job_id: str, error_msg: str | None) -> dict:
    with _lock:
        path = job_dir(job_id) / "analysis.json"
        analysis = json.loads(path.read_text())
        errors = [
            e for e in analysis.get("stage_errors", [])
            if e.get("stage") != "generating_recommendations"
        ]
        if error_msg is not None:
            errors.append({"stage": "generating_recommendations", "error": error_msg})
        analysis["stage_errors"] = errors
        _write_json(path, analysis)
        return analysis


def build_recommendation_facts(analysis: dict, signal_summary: dict | None) -> dict:
    """Extract only verified analysis facts (shots, signal summary, timing) for the LLM."""
    video = analysis.get("video", {})
    neural = analysis.get("neural", {})
    timesteps = neural.get("timesteps") or []
    shots_fact = [
        {
            "id": s["id"],
            "index": s["index"],
            "start_s": round(float(s["start_s"]), 3),
            "end_s": round(float(s["end_s"]), 3),
            "duration_s": round(float(s["end_s"]) - float(s["start_s"]), 3),
            "production_label": s.get("production_label"),
            "label_confidence": s.get("label_confidence"),
            "source": s.get("source"),
            "has_keyframe": bool(s.get("keyframe")),
        }
        for s in analysis.get("shots", [])
    ]

    series_fact = []
    if neural.get("status") == "completed" and isinstance(signal_summary, dict):
        for pt in signal_summary.get("series") or []:
            series_fact.append(
                {
                    "index": int(pt["index"]),
                    "start_s": round(float(pt["start_s"]), 3),
                    "end_s": round(float(pt["end_s"]), 3),
                    "mean_response": round(float(pt["mean_response"]), 5),
                    "mean_abs_response": round(float(pt["mean_abs_response"]), 5),
                    "p90_abs_response": round(float(pt["p90_abs_response"]), 5),
                    "vertex_std": round(float(pt["vertex_std"]), 5),
                }
            )

    return {
        "video": {
            "duration_s": round(float(video.get("duration_s", 0.0)), 3),
            "fps": video.get("fps", 0.0),
            "width": video.get("width", 0),
            "height": video.get("height", 0),
            "has_audio": bool(video.get("has_audio", False)),
            "is_demo_precomputed": bool(video.get("is_demo_precomputed", False)),
        },
        "timing": {
            "canonical_timeline": "video_seconds",
            "hemodynamic_offset_s": neural.get("hemodynamic_offset_s", 5.0),
            "offset_applied_by": neural.get("offset_applied_by", "none-verified"),
            "timestep_count": len(timesteps),
            "timestep_range_s": (
                [round(float(timesteps[0]["start_s"]), 3), round(float(timesteps[-1]["end_s"]), 3)]
                if timesteps
                else None
            ),
        },
        "shots": shots_fact,
        "neural": {
            "status": neural.get("status", "unavailable"),
            "model": neural.get("model"),
            "mesh": neural.get("mesh"),
            "vertices": neural.get("vertices"),
            "signal_method": (
                signal_summary.get("method")
                if isinstance(signal_summary, dict) and series_fact
                else None
            ),
            "signal_series": series_fact,
        },
        "limitations": list(analysis.get("limitations", [])),
    }


def build_recommendation_prompts(facts: dict) -> tuple[str, str]:
    """Return (system_instruction, user_prompt) with NeuroScene AI scientific honesty rules."""
    system_instruction = (
        "You are a scientific video-editing diagnostic assistant for NeuroScene AI.\n"
        "You receive ONLY structured JSON analysis facts: video metadata, shot boundaries/labels, "
        "timing metadata, and optional TRIBE v2 predicted fMRI response summary statistics over "
        "20,484 fsaverage5 cortical vertices. You do NOT observe raw video frames or audio.\n\n"
        "NON-NEGOTIABLE SCIENTIFIC ACCURACY & HONESTY RULES:\n"
        "1. Describe TRIBE v2 outputs strictly as 'predicted fMRI response' or 'predicted neural response' "
        "for an average subject on the fsaverage5 surface. NEVER describe them as a live brain scan, "
        "an individual viewer's brain activity, or mind-reading.\n"
        "2. NEVER claim or imply emotion detection, attention score, boredom, engagement, retention "
        "guarantees, or virality. A signal rise or fall does NOT prove viewer attention, emotion, "
        "boredom, or retention.\n"
        "3. Separate observed facts from hypotheses:\n"
        "   - visual_evidence: cite ONLY factual shot metadata/keyframe presence from the JSON "
        "(or [] if none). NEVER invent unseen visual objects, faces, text, or camera motion.\n"
        "   - shot_evidence: cite exact shot IDs (e.g. 'shot_003'), start_s/end_s timestamps, and "
        "production_label/source from the provided shots list.\n"
        "   - neural_signal_evidence: cite exact 0-based 'timestep N' indices, time ranges, and "
        "descriptive metric values from neural.signal_series. If neural.status != 'completed' or "
        "signal_series is empty, neural_signal_evidence MUST be [] and you MUST NOT reference any timestep.\n"
        "   - possible_interpretation: state a cautious hypothesis only, never a proven viewer response.\n"
        "   - suggested_edit: propose one concrete editing experiment for [start_time, end_time] and "
        "explicitly state that it requires viewer testing.\n"
        "4. Strict contract constraints:\n"
        "   - Return between 1 and 4 focused recommendations (never more than 5).\n"
        "   - Every start_time and end_time must satisfy 0 <= start_time < end_time <= video.duration_s.\n"
        "   - Every shot_XXX ID mentioned in evidence MUST exist in facts.shots.\n"
        "   - Every 'timestep N' mentioned in evidence MUST exist in neural.signal_series (0 <= N < timing.timestep_count).\n"
        "   - confidence must be 'low', 'moderate', or 'high' (use 'low' or 'moderate' when neural data is "
        "unavailable or timing.offset_applied_by is 'none-verified').\n"
        "   - limitations must be a non-empty list noting what cannot be concluded (including hemodynamic "
        "offset uncertainty if unverified and that viewer testing is required).\n"
        "   - NEVER use the phrases: 'emotion detected', 'attention score', 'boredom', 'viral', 'retention guarantee'."
    )
    user_prompt = (
        "Generate evidence-grounded editing experiment recommendations using ONLY these NeuroScene AI "
        "analysis facts:\n"
        + json.dumps(facts, indent=2)
    )
    return system_instruction, user_prompt


def call_gemini_recommendations(facts: dict, api_key: str) -> list[dict]:
    """Call Gemini 2.5 Flash structured JSON endpoint. Never logs or leaks api_key."""
    system_instruction, user_prompt = build_recommendation_prompts(facts)
    payload = {
        "systemInstruction": {"parts": [{"text": system_instruction}]},
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "generationConfig": {
            "temperature": 0.2,
            "responseMimeType": "application/json",
            "responseSchema": RECOMMENDATION_RESPONSE_SCHEMA,
            "thinkingConfig": {"thinkingBudget": 0},
        },
    }
    try:
        resp = httpx.post(
            GEMINI_API_URL,
            headers={
                "x-goog-api-key": api_key,
                "Content-Type": "application/json",
            },
            json=payload,
            timeout=45.0,
        )
    except httpx.HTTPError as exc:
        raise RuntimeError(f"Gemini request failed: {type(exc).__name__}") from exc

    if resp.status_code >= 400:
        detail = ""
        try:
            err_json = resp.json()
            msg = err_json.get("error", {}).get("message")
            if isinstance(msg, str):
                detail = f": {msg[:200]}"
        except Exception:
            pass
        raise RuntimeError(f"Gemini API returned HTTP {resp.status_code}{detail}")

    data = resp.json()
    candidates = data.get("candidates") or []
    if not candidates:
        raise RuntimeError("Gemini API returned no candidates")
    parts = candidates[0].get("content", {}).get("parts") or []
    text_parts = [
        p.get("text", "")
        for p in parts
        if isinstance(p, dict) and isinstance(p.get("text"), str) and not p.get("thought")
    ]
    raw_text = "".join(text_parts).strip()
    if not raw_text:
        raise RuntimeError("Gemini API returned empty content")
    if raw_text.startswith("```"):
        raw_text = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw_text, flags=re.DOTALL).strip()

    parsed = json.loads(raw_text)
    if isinstance(parsed, dict) and isinstance(parsed.get("recommendations"), list):
        return parsed["recommendations"]
    if isinstance(parsed, list):
        return parsed
    raise RuntimeError("Gemini output did not contain a recommendations list")


def generate_recommendations(job_id: str) -> dict:
    """Generate and validate recommendations for a completed job via Gemini 2.5 Flash."""
    analysis = load_analysis(job_id)
    if analysis is None:
        raise KeyError(job_id)

    existing = load_recommendations(job_id)
    if (analysis.get("stimulus") or {}).get("kind") == "audio":
        return {
            "job_id": job_id,
            "status": "failed",
            "http_status": 422,
            "error": "Editing experiments require a video timeline; audio-only uploads contain zero visual shots.",
            "recommendations": existing,
        }
    duration = float(analysis.get("video", {}).get("duration_s") or 0.0)
    if analysis.get("status") != "completed" or duration <= 0:
        return {
            "job_id": job_id,
            "status": "failed",
            "http_status": 409,
            "error": "Analysis must be completed with valid video duration before generating recommendations.",
            "recommendations": existing,
        }

    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        _set_recommendation_stage_error(
            job_id, "no_key: GEMINI_API_KEY is not configured on the backend."
        )
        return {
            "job_id": job_id,
            "status": "no_key",
            "http_status": 503,
            "error": "GEMINI_API_KEY is not configured on the backend; no recommendations were generated.",
            "recommendations": existing,
        }

    sig_path = job_dir(job_id) / "signal_summary.json"
    signal_summary = None
    if analysis.get("neural", {}).get("status") == "completed" and sig_path.exists():
        try:
            signal_summary = json.loads(sig_path.read_text())
        except (OSError, json.JSONDecodeError):
            signal_summary = None

    facts = build_recommendation_facts(analysis, signal_summary)
    try:
        recs = call_gemini_recommendations(facts, api_key)
    except Exception as exc:
        msg = str(exc)
        _set_recommendation_stage_error(job_id, f"failed: {msg}")
        return {
            "job_id": job_id,
            "status": "failed",
            "http_status": 502,
            "error": msg,
            "recommendations": existing,
        }

    errors = validate_recommendations(recs, analysis)
    if isinstance(recs, list):
        if len(recs) == 0:
            errors.append("model returned zero recommendations")
        for i, rec in enumerate(recs):
            if isinstance(rec, dict):
                for text_field in ("observation", "possible_interpretation", "suggested_edit"):
                    if not isinstance(rec.get(text_field), str) or not rec[text_field].strip():
                        errors.append(f"rec[{i}] {text_field} must be a non-empty string")
                if not isinstance(rec.get("limitations"), list) or len(rec["limitations"]) == 0:
                    errors.append(f"rec[{i}] limitations must be a non-empty list")

    if errors:
        summary_err = "; ".join(errors[:3])
        _set_recommendation_stage_error(
            job_id, f"failed: validation rejected model output ({summary_err})"
        )
        return {
            "job_id": job_id,
            "status": "failed",
            "http_status": 502,
            "error": f"Generated recommendations failed contract validation: {summary_err}",
            "validation_errors": errors,
            "recommendations": existing,
        }

    _write_json(job_dir(job_id) / "recommendations.json", recs)
    with _lock:
        path = job_dir(job_id) / "analysis.json"
        latest = json.loads(path.read_text())
        latest["recommendations_file"] = "recommendations.json"
        latest["stage_errors"] = [
            e for e in latest.get("stage_errors", [])
            if e.get("stage") != "generating_recommendations"
        ]
        _write_json(path, latest)

    return {
        "job_id": job_id,
        "status": "completed",
        "http_status": 200,
        "model": GEMINI_MODEL,
        "stored": len(recs),
        "recommendations": recs,
    }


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
