# NeuroScene AI backend

FastAPI service implementing `docs/ANALYSIS_CONTRACT.md` v1. Job state and
artifacts persist under `data/jobs/<job_id>/` (gitignored). Neural data is
never fabricated: `neural.status` stays `unavailable` until a genuine TRIBE v2
output is imported. rea-video failure falls back to labelled ffmpeg scene
detection (`source: "ffmpeg-fallback"` + a `stage_errors` entry).

## Run

```bash
cd ~/workspace/vayuthon-2026
python3 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements.txt
backend/.venv/bin/uvicorn backend.app:app --host 127.0.0.1 --port 8000
```

Requires `ffmpeg`/`ffprobe` on PATH and rea-video at
`~/workspace/rea-venv/bin/rea-video` (override with `REA_VIDEO_BIN`).
Data dir override: `CUTWISE_DATA_DIR`. Limits: `CUTWISE_MAX_SIZE_MB` (200),
`CUTWISE_MAX_DURATION_S` (300).

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| POST | `/jobs` | Upload video (multipart `video`); returns 202 + `job_id`. Pipeline runs in background: validating → preparing_video → analysing_shots → completed/failed |
| GET | `/jobs/{id}` | Status, stage_errors, neural_status, shot count |
| GET | `/jobs/{id}/analysis` | Canonical `analysis.json` |
| GET | `/jobs/{id}/signal` | `signal_summary.json` (404 until TRIBE import) |
| GET | `/jobs/{id}/video` | Source video file |
| GET | `/jobs/{id}/shots/{shot_id}/keyframe` | Shot keyframe jpg if present |
| POST | `/jobs/{id}/tribe-import` | Multipart: `predictions` (.npz, shape (T, 20484)), `segments` (JSON list, length T), optional `inference_metadata` (JSON). Computes signal summary, updates neural section |
| POST | `/jobs/{id}/recommendations` | `{"recommendations": [...]}` validated per contract (times, evidence refs, banned claims, ≤5); stored verbatim |
| GET | `/jobs/{id}/recommendations` | Stored recommendations (empty list if none) |

## Tests

```bash
backend/.venv/bin/pip install -r backend/requirements-dev.txt
backend/.venv/bin/python -m pytest tests/ -v
```
