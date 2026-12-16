"""NeuroScene AI backend API (FastAPI). Contract: docs/ANALYSIS_CONTRACT.md v1."""
from __future__ import annotations

import json
import os

import numpy as np
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response

from . import core

DEFAULT_CORS_ORIGINS = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "https://neuroscene-ai.vercel.app",
]


def _cors_origins() -> list[str]:
    raw = os.environ.get("CUTWISE_CORS_ORIGINS", "").strip()
    if not raw:
        return list(DEFAULT_CORS_ORIGINS)
    origins = [item.strip().rstrip("/") for item in raw.split(",") if item.strip()]
    return origins or list(DEFAULT_CORS_ORIGINS)


app = FastAPI(title="NeuroScene AI backend", version="1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins(),
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Timesteps", "X-Vertices", "X-Dtype", "Content-Length"],
)


def _analysis_or_404(job_id: str) -> dict:
    try:
        analysis = core.load_analysis(job_id)
    except ValueError:
        raise HTTPException(400, "invalid job id")
    if analysis is None:
        raise HTTPException(404, f"job {job_id} not found")
    return analysis


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/jobs")
def list_jobs():
    return core.list_jobs()


@app.post("/jobs", status_code=202)
async def create_job(video: UploadFile = File(...)):
    filename = video.filename or ""
    ext = core.Path(filename).suffix.lower()
    if ext not in core.ALLOWED_EXTS:
        raise HTTPException(
            422,
            f"unsupported extension '{ext}'; allowed: {sorted(core.ALLOWED_EXTS)}",
        )
    chunks: list[bytes] = []
    total = 0
    chunk_size = 1024 * 1024
    while True:
        chunk = await video.read(chunk_size)
        if not chunk:
            break
        total += len(chunk)
        if total > core.MAX_SIZE_BYTES:
            raise HTTPException(
                413,
                f"file too large: exceeds limit {core.MAX_SIZE_BYTES} bytes",
            )
        chunks.append(chunk)
    data = b"".join(chunks)
    try:
        job_id = core.create_job(filename, data)
    except ValueError as exc:
        raise HTTPException(422, str(exc))
    analysis = core.load_analysis(job_id) or {}
    stimulus = analysis.get("stimulus") or {}
    return {
        "job_id": job_id,
        "status": "queued",
        "stimulus_kind": stimulus.get("kind", "video"),
    }


@app.get("/jobs/{job_id}")
def job_status(job_id: str):
    analysis = _analysis_or_404(job_id)
    stimulus = analysis.get("stimulus") or {}
    return {
        "job_id": job_id,
        "status": analysis["status"],
        "stage_errors": analysis["stage_errors"],
        "neural_status": analysis["neural"]["status"],
        "neural_configured": bool(core._tribe_providers()),
        "neural_provider": analysis["neural"].get("provider"),
        "shots": len(analysis["shots"]),
        "stimulus_kind": stimulus.get("kind", "video"),
        "converted_still": bool(stimulus.get("converted_still", False)),
    }


@app.get("/jobs/{job_id}/analysis")
def job_analysis(job_id: str):
    return _analysis_or_404(job_id)


@app.get("/jobs/{job_id}/signal")
def job_signal(job_id: str):
    _analysis_or_404(job_id)
    path = core.job_dir(job_id) / "signal_summary.json"
    if not path.exists():
        raise HTTPException(404, "signal summary unavailable: TRIBE not imported")
    return JSONResponse(json.loads(path.read_text()))


@app.api_route("/jobs/{job_id}/neural/vertices", methods=["GET", "HEAD"])
def neural_vertices(job_id: str):
    analysis = _analysis_or_404(job_id)
    neural_status = analysis["neural"]["status"]
    if neural_status != "completed":
        raise HTTPException(
            404, f"neural vertices unavailable: neural status is {neural_status}"
        )
    try:
        preds = core.load_predictions(job_id)
    except FileNotFoundError:
        raise HTTPException(404, "neural vertices unavailable: predictions file missing")
    except ValueError as exc:
        raise HTTPException(422, str(exc))
    if preds.dtype != np.dtype("<f4"):
        preds = preds.astype("<f4")
    body = np.ascontiguousarray(preds).tobytes(order="C")
    timesteps, vertices = preds.shape
    return Response(
        content=body,
        media_type="application/octet-stream",
        headers={
            "X-Timesteps": str(timesteps),
            "X-Vertices": str(vertices),
            "X-Dtype": "float32-le",
            "Content-Length": str(len(body)),
        },
    )


@app.get("/jobs/{job_id}/video")
def job_video(job_id: str):
    _analysis_or_404(job_id)
    path = core.job_dir(job_id) / "source_video.mp4"
    if not path.exists():
        raise HTTPException(404, "video file missing")
    return FileResponse(path, media_type="video/mp4")


@app.get("/jobs/{job_id}/audio")
def job_audio(job_id: str):
    _analysis_or_404(job_id)
    path = core.find_source_upload(core.job_dir(job_id), "source_audio")
    if path is None or not path.exists():
        raise HTTPException(404, "audio file missing")
    ext = path.suffix.lower()
    mime = {
        ".mp3": "audio/mpeg",
        ".wav": "audio/wav",
        ".m4a": "audio/mp4",
        ".aac": "audio/aac",
        ".ogg": "audio/ogg",
        ".flac": "audio/flac",
    }.get(ext, "application/octet-stream")
    return FileResponse(path, media_type=mime)


@app.get("/jobs/{job_id}/shots/{shot_id}/keyframe")
def shot_keyframe(job_id: str, shot_id: str):
    analysis = _analysis_or_404(job_id)
    shot = next((s for s in analysis["shots"] if s["id"] == shot_id), None)
    if shot is None or not shot.get("keyframe"):
        raise HTTPException(404, f"keyframe for {shot_id} not available")
    path = core.job_dir(job_id) / shot["keyframe"]
    if not path.exists():
        raise HTTPException(404, "keyframe file missing")
    return FileResponse(path, media_type="image/jpeg")


@app.post("/jobs/{job_id}/tribe-import")
async def tribe_import(
    job_id: str,
    predictions: UploadFile = File(...),
    segments: UploadFile = File(...),
    inference_metadata: UploadFile | None = File(None),
):
    _analysis_or_404(job_id)
    try:
        segments_obj = json.loads((await segments.read()).decode("utf-8"))
        metadata_obj = (
            json.loads((await inference_metadata.read()).decode("utf-8"))
            if inference_metadata is not None
            else {}
        )
        analysis = core.import_tribe(
            job_id, await predictions.read(), segments_obj, metadata_obj
        )
    except (ValueError, KeyError, json.JSONDecodeError) as exc:
        raise HTTPException(422, str(exc))
    return {
        "job_id": job_id,
        "neural_status": analysis["neural"]["status"],
        "timesteps": len(analysis["neural"]["timesteps"]),
    }


@app.post("/jobs/{job_id}/recommendations")
async def save_recommendations(job_id: str, payload: dict):
    analysis = _analysis_or_404(job_id)
    recs = payload.get("recommendations") if isinstance(payload, dict) else None
    errors = core.validate_recommendations(recs, analysis)
    if errors:
        raise HTTPException(422, {"errors": errors})
    core._write_json(core.job_dir(job_id) / "recommendations.json", recs)
    analysis["recommendations_file"] = "recommendations.json"
    core.save_analysis(job_id, analysis)
    return {"job_id": job_id, "stored": len(recs)}


@app.post("/jobs/{job_id}/recommendations/generate")
def generate_recommendations_endpoint(job_id: str):
    _analysis_or_404(job_id)
    result = core.generate_recommendations(job_id)
    http_status = result.pop("http_status", 200)
    return JSONResponse(status_code=http_status, content=result)


@app.get("/jobs/{job_id}/recommendations")
def get_recommendations(job_id: str):
    _analysis_or_404(job_id)
    path = core.job_dir(job_id) / "recommendations.json"
    if not path.exists():
        return {"recommendations": []}
    return {"recommendations": json.loads(path.read_text())}
