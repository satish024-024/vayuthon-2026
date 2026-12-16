"""CUTWISE API tests: GET /jobs, GET /jobs/{id}/neural/vertices, video Range support.

All data is built inside tmp_path through the existing import path (core.import_tribe).
Synthetic arrays exercise byte layout and round-trips only; they are never shown as data.
"""
import io
import os
import sys
from pathlib import Path

import numpy as np
import pytest
from fastapi.testclient import TestClient

REPO = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO))
os.environ.setdefault("CUTWISE_DATA_DIR", str(REPO / "data"))

from backend import core  # noqa: E402
from backend.app import app  # noqa: E402

VERTS = core.VERTICES


@pytest.fixture
def data_dir(tmp_path, monkeypatch):
    monkeypatch.setattr(core, "DATA_DIR", tmp_path)
    return tmp_path


@pytest.fixture
def client(data_dir):
    return TestClient(app)


def make_job(job_id: str, neural_status: str = "unavailable", duration: float = 3.0):
    core.job_dir(job_id).mkdir(parents=True)
    analysis = core.new_analysis(job_id)
    analysis["status"] = "completed"
    analysis["video"]["duration_s"] = duration
    analysis["neural"]["status"] = neural_status
    analysis["shots"] = [
        {"id": "shot_001", "index": 1, "start_s": 0.0, "end_s": duration,
         "keyframe": None, "production_label": None, "label_confidence": None,
         "source": "ffmpeg-fallback"}
    ]
    core.save_analysis(job_id, analysis)
    return analysis


def import_synthetic(job_id: str, preds: np.ndarray):
    """Real import path (core.import_tribe) with a synthetic npz written in memory."""
    buf = io.BytesIO()
    np.savez_compressed(buf, preds=preds)
    segments = [{"start": i * 1.0, "end": (i + 1) * 1.0} for i in range(preds.shape[0])]
    return core.import_tribe(job_id, buf.getvalue(), segments, {"offset_applied_by": "none-verified"})


# ---------------------------------------------------------------- GET /jobs
def test_list_jobs_empty_when_no_data(client):
    r = client.get("/jobs")
    assert r.status_code == 200
    assert r.json() == []


def test_list_jobs_newest_first_and_skips_bad_dirs(client, data_dir):
    make_job("older_job", neural_status="unavailable", duration=2.0)
    make_job("newer_job", neural_status="completed", duration=4.5)
    older_path = core.job_dir("older_job") / "analysis.json"
    newer_path = core.job_dir("newer_job") / "analysis.json"
    os.utime(older_path, (1_000_000, 1_000_000))
    os.utime(newer_path, (2_000_000, 2_000_000))

    # bad entries that must be skipped, not crash the listing
    (data_dir / "jobs" / "no_analysis").mkdir()
    broken = data_dir / "jobs" / "broken_json"
    broken.mkdir()
    (broken / "analysis.json").write_text("{not json")
    wrong_shape = data_dir / "jobs" / "wrong_shape"
    wrong_shape.mkdir()
    (wrong_shape / "analysis.json").write_text("[1, 2, 3]")
    (data_dir / "jobs" / "stray_file.txt").write_text("not a job")
    (data_dir / "jobs" / "bad.id").mkdir()

    r = client.get("/jobs")
    assert r.status_code == 200
    rows = r.json()
    assert [row["job_id"] for row in rows] == ["newer_job", "older_job"]
    newest = rows[0]
    assert set(newest) == {
        "job_id", "status", "neural_status", "is_demo_precomputed",
        "duration_s", "shots",
    }
    assert newest["status"] == "completed"
    assert newest["neural_status"] == "completed"
    assert newest["is_demo_precomputed"] is False
    assert newest["duration_s"] == 4.5
    assert newest["shots"] == 1
    assert rows[1]["neural_status"] == "unavailable"


def test_list_jobs_reports_demo_flag(client):
    analysis = make_job("demo_job")
    analysis["video"]["is_demo_precomputed"] = True
    core.save_analysis("demo_job", analysis)
    rows = client.get("/jobs").json()
    assert rows[0]["is_demo_precomputed"] is True


# ---------------------------------------------------------------- neural vertices
def test_vertices_round_trip_exact(client):
    rng = np.random.default_rng(7)
    preds = rng.normal(0, 1, size=(6, VERTS)).astype(np.float32)
    make_job("vert_job")
    import_synthetic("vert_job", preds)

    r = client.get("/jobs/vert_job/neural/vertices")
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("application/octet-stream")
    assert len(r.content) == 6 * VERTS * 4
    assert r.headers["content-length"] == str(6 * VERTS * 4)
    assert r.headers["x-timesteps"] == "6"
    assert r.headers["x-vertices"] == str(VERTS)
    assert r.headers["x-dtype"] == "float32-le"

    decoded = np.frombuffer(r.content, dtype="<f4").reshape(6, VERTS)
    assert np.array_equal(decoded, preds)
    # byte-for-byte against the stored npz
    stored = np.load(core.job_dir("vert_job") / "tribe" / "predictions.npz")["preds"]
    assert r.content == np.ascontiguousarray(stored, dtype="<f4").tobytes()


def test_vertices_float64_input_cast_to_float32_le(client):
    rng = np.random.default_rng(3)
    preds64 = rng.normal(0, 1, size=(2, VERTS))  # float64 on disk
    make_job("f64_job")
    import_synthetic("f64_job", preds64)

    r = client.get("/jobs/f64_job/neural/vertices")
    assert r.status_code == 200
    assert len(r.content) == 2 * VERTS * 4
    decoded = np.frombuffer(r.content, dtype="<f4").reshape(2, VERTS)
    assert np.array_equal(decoded, preds64.astype(np.float32))


def test_vertices_head_returns_headers_only(client):
    make_job("head_job")
    import_synthetic("head_job", np.zeros((2, VERTS), dtype=np.float32))
    r = client.head("/jobs/head_job/neural/vertices")
    assert r.status_code == 200
    assert r.headers["x-timesteps"] == "2"
    assert r.headers["content-length"] == str(2 * VERTS * 4)


def test_vertices_404_when_neural_unavailable(client):
    make_job("no_neural", neural_status="unavailable")
    r = client.get("/jobs/no_neural/neural/vertices")
    assert r.status_code == 404
    assert "unavailable" in r.json()["detail"]
    assert "x-timesteps" not in r.headers


def test_vertices_404_when_neural_failed(client):
    make_job("failed_neural", neural_status="failed")
    r = client.get("/jobs/failed_neural/neural/vertices")
    assert r.status_code == 404


def test_vertices_404_for_unknown_and_invalid_ids(client):
    assert client.get("/jobs/does_not_exist/neural/vertices").status_code == 404
    assert client.get("/jobs/bad.id/neural/vertices").status_code == 400


def test_vertices_cors_exposes_headers(client):
    make_job("cors_job")
    import_synthetic("cors_job", np.zeros((1, VERTS), dtype=np.float32))
    r = client.get(
        "/jobs/cors_job/neural/vertices", headers={"Origin": "http://localhost:3000"}
    )
    assert r.status_code == 200
    assert r.headers["access-control-allow-origin"] == "http://localhost:3000"
    exposed = {h.strip().lower() for h in r.headers["access-control-expose-headers"].split(",")}
    assert {"x-timesteps", "x-vertices", "x-dtype", "content-length"} <= exposed


# ---------------------------------------------------------------- video Range
def test_video_range_returns_206(client, data_dir):
    payload = bytes(range(256)) * 4  # 1024 bytes, known content
    make_job("video_job")
    (core.job_dir("video_job") / "source_video.mp4").write_bytes(payload)

    full = client.get("/jobs/video_job/video")
    assert full.status_code == 200
    assert full.content == payload

    r = client.get("/jobs/video_job/video", headers={"Range": "bytes=0-99"})
    assert r.status_code == 206
    assert len(r.content) == 100
    assert r.content == payload[:100]
    assert r.headers["content-range"] == f"bytes 0-99/{len(payload)}"
