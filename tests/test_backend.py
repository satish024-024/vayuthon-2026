"""CUTWISE backend tests: validators, signal summary, contract example, API smoke."""
import io
import json
import os
import sys
from pathlib import Path

import numpy as np
import pytest

REPO = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO))
os.environ.setdefault("CUTWISE_DATA_DIR", str(REPO / "data"))

from backend import core  # noqa: E402


def example_analysis():
    return json.loads((REPO / "contract" / "example_analysis.json").read_text())


# ---------------------------------------------------------------- contract
def test_contract_example_loads():
    a = example_analysis()
    assert a["contract_version"] == 1
    assert a["status"] in {
        "queued", "validating", "preparing_video", "analysing_shots",
        "running_tribe", "processing_signals", "generating_recommendations",
        "completed", "failed",
    }
    assert len(a["shots"]) == 10
    assert a["neural"]["status"] == "unavailable"
    assert a["neural"]["vertices"] == 20484
    for s in a["shots"]:
        assert s["end_s"] > s["start_s"]
        assert s["source"] in ("rea-video", "ffmpeg-fallback")


def test_new_analysis_neural_unavailable():
    a = core.new_analysis("testjob")
    assert a["neural"]["status"] == "unavailable"
    assert a["neural"]["predictions_file"] is None
    assert a["status"] == "queued"


# ---------------------------------------------------------------- upload validation
def test_validate_upload_rejects_bad_ext_and_oversize():
    with pytest.raises(ValueError):
        core.validate_upload("notes.txt", 1000)
    with pytest.raises(ValueError):
        core.validate_upload("clip.mp4", 0)
    with pytest.raises(ValueError):
        core.validate_upload("clip.mp4", core.MAX_SIZE_BYTES + 1)
    core.validate_upload("clip.MP4", 1000)  # ok
    core.validate_upload("frame.png", 1000)  # ok image stimulus
    core.validate_upload("track.wav", 1000)  # ok audio stimulus


def test_classify_stimulus_and_audio_honesty():
    assert core.classify_stimulus("clip.mov") == "video"
    assert core.classify_stimulus("still.JPG") == "image"
    assert core.classify_stimulus("voice.mp3") == "audio"

    audio_analysis = core.new_analysis("audiotest", stimulus_kind="audio", source_filename="voice.mp3")
    assert audio_analysis["stimulus"]["kind"] == "audio"
    assert audio_analysis["stimulus"]["converted_still"] is False
    assert audio_analysis["neural"]["status"] == "unavailable"
    assert audio_analysis["neural"]["modalities"] == ["audio"]

    img_analysis = core.new_analysis("imgtest", stimulus_kind="image", source_filename="still.png")
    assert img_analysis["stimulus"]["kind"] == "image"
    assert img_analysis["stimulus"]["converted_still"] is True
    assert img_analysis["neural"]["modalities"] == ["video"]


def test_convert_image_to_video_and_probe_audio(tmp_path):
    import subprocess
    png_path = tmp_path / "still.png"
    mp4_path = tmp_path / "still.mp4"
    wav_path = tmp_path / "tone.wav"
    subprocess.run(
        ["ffmpeg", "-y", "-f", "lavfi", "-i", "color=c=white:s=64x64:d=0.1", "-frames:v", "1", str(png_path)],
        check=True, capture_output=True,
    )
    core.convert_image_to_video(png_path, mp4_path, duration_s=1.0)
    vmeta = core.probe_video(mp4_path)
    assert vmeta["duration_s"] == pytest.approx(1.0, abs=0.15)
    assert vmeta["width"] == 64 and vmeta["height"] == 64
    assert vmeta["has_audio"] is False

    subprocess.run(
        ["ffmpeg", "-y", "-f", "lavfi", "-i", "sine=frequency=440:duration=0.5", str(wav_path)],
        check=True, capture_output=True,
    )
    ameta = core.probe_audio(wav_path)
    assert ameta["duration_s"] == pytest.approx(0.5, abs=0.1)
    assert ameta["has_audio"] is True
    assert ameta["width"] == 0


# ---------------------------------------------------------------- signal summary
def test_signal_summary_synthetic_labelled():
    """Synthetic array, labelled as such: verifies math only, never used as data."""
    rng = np.random.default_rng(42)
    preds = rng.normal(0, 1, size=(4, core.VERTICES)).astype(np.float32)
    preds[0] = 2.0  # constant row: mean=2, mean_abs=2, p90_abs=2, std=0
    segments = [{"index": i, "start": i * 0.5, "end": (i + 1) * 0.5} for i in range(4)]
    summary = core.compute_signal_summary(preds, segments)
    assert summary["parameters"] == {"vertices": 20484, "timesteps": 4}
    row0 = summary["series"][0]
    assert row0["mean_response"] == pytest.approx(2.0)
    assert row0["mean_abs_response"] == pytest.approx(2.0)
    assert row0["p90_abs_response"] == pytest.approx(2.0)
    assert row0["vertex_std"] == pytest.approx(0.0, abs=1e-9)
    row1 = summary["series"][1]
    assert row1["mean_response"] == pytest.approx(float(preds[1].astype(np.float64).mean()))
    assert row1["start_s"] == 0.5 and row1["end_s"] == 1.0
    assert "Not attention" in summary["method"]


def test_import_tribe_validates_shape(tmp_path, monkeypatch):
    monkeypatch.setattr(core, "DATA_DIR", tmp_path)
    job_id = "shapejob"
    core.job_dir(job_id).mkdir(parents=True)
    core.save_analysis(job_id, core.new_analysis(job_id))
    buf = io.BytesIO()
    np.savez_compressed(buf, preds=np.zeros((3, 100), dtype=np.float32))
    with pytest.raises(ValueError, match="shape"):
        core.import_tribe(job_id, buf.getvalue(), [{"start": 0, "end": 1}] * 3, {})
    # correct shape, wrong segment count
    buf = io.BytesIO()
    np.savez_compressed(buf, preds=np.zeros((3, core.VERTICES), dtype=np.float32))
    with pytest.raises(ValueError, match="segments"):
        core.import_tribe(job_id, buf.getvalue(), [{"start": 0, "end": 1}], {})
    # valid import (synthetic zeros, math/path test only)
    analysis = core.import_tribe(
        job_id, buf.getvalue(),
        [{"start": i * 0.5, "end": (i + 1) * 0.5} for i in range(3)],
        {"offset_applied_by": "none-verified"},
    )
    assert analysis["neural"]["status"] == "completed"
    assert len(analysis["neural"]["timesteps"]) == 3
    assert (core.job_dir(job_id) / "signal_summary.json").exists()


# ---------------------------------------------------------------- recommendations
def valid_rec():
    return {
        "start_time": 1.375,
        "end_time": 2.833,
        "observation": "Shot changes at 1.375s; predicted response summary shifts.",
        "visual_evidence": ["keyframe of shot_002"],
        "shot_evidence": ["shot_002 spans 1.375-2.833s per rea-video"],
        "neural_signal_evidence": [],
        "possible_interpretation": "Hypothesis only; requires viewer testing.",
        "suggested_edit": "Experiment: hold shot_002 0.5s longer and test.",
        "confidence": "low",
        "limitations": ["Predicted response is not a viewer measurement."],
    }


def test_recommendations_valid():
    assert core.validate_recommendations([valid_rec()], example_analysis()) == []


def test_recommendations_reject_out_of_duration():
    rec = valid_rec()
    rec["end_time"] = 999.0
    errors = core.validate_recommendations([rec], example_analysis())
    assert any("outside duration" in e for e in errors)


def test_recommendations_reject_nonexistent_shot_and_timestep():
    rec = valid_rec()
    rec["shot_evidence"] = ["shot_099 does something"]
    rec["neural_signal_evidence"] = ["timestep 7 rises"]
    errors = core.validate_recommendations([rec], example_analysis())
    assert any("shot_099" in e for e in errors)
    assert any("timestep 7" in e for e in errors)


def test_recommendations_reject_banned_claims_and_too_many():
    rec = valid_rec()
    rec["observation"] = "This will go viral, boredom detected."
    errors = core.validate_recommendations([rec], example_analysis())
    assert any("banned" in e for e in errors)
    errors = core.validate_recommendations([valid_rec()] * 6, example_analysis())
    assert any("too many" in e for e in errors)


def test_recommendations_reject_missing_fields_bad_confidence():
    errors = core.validate_recommendations([{"start_time": 0}], example_analysis())
    assert any("missing field" in e for e in errors)
    rec = valid_rec()
    rec["confidence"] = "certain"
    errors = core.validate_recommendations([rec], example_analysis())
    assert any("confidence" in e for e in errors)


# ---------------------------------------------------------------- breakdown parsing
def test_parse_breakdown_maps_labels(tmp_path):
    breakdown = {
        "shots": [
            {"id": "shot_001", "index": 1, "start": 0.0, "end": 1.375,
             "base": {"label": "code_render", "confidence": 0.537}},
            {"id": "shot_002", "index": 2, "start": 1.375, "end": 2.833, "base": {}},
        ]
    }
    shots = core.parse_breakdown(breakdown, tmp_path)
    assert shots[0]["production_label"] == "code_render"
    assert shots[0]["label_confidence"] == 0.537
    assert shots[0]["source"] == "rea-video"
    assert shots[0]["keyframe"] is None  # no frames dir in tmp
    assert shots[1]["production_label"] is None


# ---------------------------------------------------------------- backend hardening
def test_odd_image_conversion_scales_to_even_dimensions(tmp_path):
    import subprocess
    png_path = tmp_path / "odd.png"
    mp4_path = tmp_path / "odd.mp4"
    subprocess.run(
        ["ffmpeg", "-y", "-f", "lavfi", "-i", "color=c=white:s=63x65:d=0.1", "-frames:v", "1", str(png_path)],
        check=True, capture_output=True,
    )
    core.convert_image_to_video(png_path, mp4_path, duration_s=1.0)
    vmeta = core.probe_video(mp4_path)
    assert vmeta["width"] == 64 and vmeta["height"] == 66


def test_http_upload_limits_no_orphans_corrupt_audio_and_concurrency(tmp_path, monkeypatch):
    import subprocess
    import time
    from concurrent.futures import ThreadPoolExecutor
    from fastapi.testclient import TestClient
    from backend.app import app

    monkeypatch.setattr(core, "DATA_DIR", tmp_path)
    monkeypatch.setattr(core, "MAX_SIZE_BYTES", 64 * 1024)
    monkeypatch.setattr(core, "REA_VIDEO_BIN", str(tmp_path / "missing-rea-video"))

    client = TestClient(app)

    # Unsupported ext -> 422, empty -> 422, oversize -> 413, and zero orphan dirs created
    assert client.post("/jobs", files={"video": ("bad.txt", b"hello")}).status_code == 422
    assert client.post("/jobs", files={"video": ("empty.mp4", b"")}).status_code == 422
    assert client.post("/jobs", files={"video": ("huge.mp4", b"x" * (65 * 1024))}).status_code == 413
    assert not (tmp_path / "jobs").exists() or list((tmp_path / "jobs").iterdir()) == []

    # Corrupt/truncated mp4 transitions honestly to failed with stage_errors
    r_bad = client.post("/jobs", files={"video": ("corrupt.mp4", b"not-an-mp4-container")})
    assert r_bad.status_code == 202
    bad_id = r_bad.json()["job_id"]
    deadline = time.time() + 10.0
    while time.time() < deadline:
        st = client.get(f"/jobs/{bad_id}").json()
        if st["status"] in ("completed", "failed"):
            break
        time.sleep(0.05)
    assert st["status"] == "failed"
    assert len(st["stage_errors"]) >= 1

    # Concurrent valid uploads (audio + mp4) + audio serve + audio generate 422 + persistence
    wav_path = tmp_path / "clip.wav"
    mp4_path = tmp_path / "clip.mp4"
    subprocess.run(
        ["ffmpeg", "-y", "-f", "lavfi", "-i", "sine=frequency=440:duration=0.4", str(wav_path)],
        check=True, capture_output=True,
    )
    subprocess.run(
        ["ffmpeg", "-y", "-f", "lavfi", "-i", "testsrc=size=128x72:rate=12:duration=1.2",
         "-pix_fmt", "yuv420p", str(mp4_path)],
        check=True, capture_output=True,
    )
    wav_bytes = wav_path.read_bytes()
    mp4_bytes = mp4_path.read_bytes()

    with ThreadPoolExecutor(max_workers=2) as pool:
        f1 = pool.submit(client.post, "/jobs", files={"video": ("clip.wav", wav_bytes)})
        f2 = pool.submit(client.post, "/jobs", files={"video": ("clip.mp4", mp4_bytes)})
        ra, rv = f1.result(), f2.result()
    assert ra.status_code == 202 and rv.status_code == 202
    aid, vid = ra.json()["job_id"], rv.json()["job_id"]

    deadline = time.time() + 15.0
    while time.time() < deadline:
        sa = client.get(f"/jobs/{aid}").json()
        sv = client.get(f"/jobs/{vid}").json()
        if sa["status"] == "completed" and sv["status"] == "completed":
            break
        time.sleep(0.1)
    assert sa["status"] == "completed" and sa["neural_status"] == "unavailable"
    assert sv["status"] == "completed" and sv["shots"] >= 1
    assert client.get(f"/jobs/{aid}/audio").status_code == 200
    assert client.post(f"/jobs/{aid}/recommendations/generate").status_code == 422

    # Fresh read / restart persistence check
    persisted = core.load_analysis(vid)
    assert persisted is not None and persisted["status"] == "completed"
    assert any(j["job_id"] == vid for j in core.list_jobs())


def test_import_tribe_rejects_nonfinite_and_tribe_api_url_hook(tmp_path, monkeypatch):
    import base64
    import subprocess
    from fastapi.testclient import TestClient
    from backend.app import app

    monkeypatch.setattr(core, "DATA_DIR", tmp_path)
    monkeypatch.setattr(core, "REA_VIDEO_BIN", str(tmp_path / "missing-rea-video"))

    # NaN rejection in import_tribe
    core.job_dir("nanj").mkdir(parents=True)
    core.save_analysis("nanj", core.new_analysis("nanj"))
    buf = io.BytesIO()
    arr = np.zeros((2, core.VERTICES), dtype=np.float32)
    arr[0, 5] = np.nan
    np.savez_compressed(buf, preds=arr)
    with pytest.raises(ValueError, match="non-finite"):
        core.import_tribe("nanj", buf.getvalue(), [{"start": 0, "end": 1}, {"start": 1, "end": 2}], {})

    # Valid TRIBE_API_URL endpoint returns finite (T, 20484) preds -> neural completed
    valid_buf = io.BytesIO()
    np.savez_compressed(valid_buf, preds=np.zeros((2, core.VERTICES), dtype=np.float32))
    valid_b64 = base64.b64encode(valid_buf.getvalue()).decode("ascii")

    class FakeResp:
        status_code = 200
        def json(self):
            return {
                "predictions_npz_b64": valid_b64,
                "segments": [{"index": 0, "start": 0.0, "end": 1.0}, {"index": 1, "start": 1.0, "end": 2.0}],
                "inference_metadata": {"model": "facebook/tribev2", "offset_applied_by": "none-verified"},
            }

    mp4_path = tmp_path / "t.mp4"
    subprocess.run(
        ["ffmpeg", "-y", "-f", "lavfi", "-i", "testsrc=size=128x72:rate=12:duration=1.5",
         "-pix_fmt", "yuv420p", str(mp4_path)],
        check=True, capture_output=True,
    )
    monkeypatch.setenv("TRIBE_API_URL", "http://tribe.local/infer")
    monkeypatch.setenv("TRIBE_API_TOKEN", "test-token")
    seen_headers = {}
    def fake_post(*a, **k):
        seen_headers.update(k.get("headers") or {})
        return FakeResp()
    monkeypatch.setattr(core.httpx, "post", fake_post)

    core.job_dir("triok").mkdir(parents=True)
    (core.job_dir("triok") / "source_video.mp4").write_bytes(mp4_path.read_bytes())
    core.save_analysis("triok", core.new_analysis("triok"))
    core.run_tribe_inference("triok", core.job_dir("triok") / "source_video.mp4")

    assert seen_headers.get("X-Tribe-Token") == "test-token"
    st = TestClient(app).get("/jobs/triok").json()
    assert st["neural_status"] == "completed"
    assert st["neural_configured"] is True
    assert (core.job_dir("triok") / "signal_summary.json").exists()

    # Unreachable TRIBE_API_URL falls back cleanly to unavailable (never fakes)
    def boom(*a, **k):
        raise core.httpx.ConnectError("connection refused")
    monkeypatch.setattr(core.httpx, "post", boom)
    core.job_dir("trifail").mkdir(parents=True)
    (core.job_dir("trifail") / "source_video.mp4").write_bytes(mp4_path.read_bytes())
    core.save_analysis("trifail", core.new_analysis("trifail"))
    core.run_tribe_inference("trifail", core.job_dir("trifail") / "source_video.mp4")
    a_fail = core.load_analysis("trifail")
    assert a_fail["neural"]["status"] == "unavailable"
    assert a_fail["neural"]["provider"] == "unavailable"
    assert any(e["stage"] == "running_tribe" for e in a_fail["stage_errors"])


def test_tribe_failover_chain(tmp_path, monkeypatch):
    """Primary fail / invalid artifact falls back to secondary; both fail stays unavailable."""
    import base64
    import json
    from fastapi.testclient import TestClient
    from backend.app import app

    monkeypatch.setattr(core, "DATA_DIR", tmp_path)
    monkeypatch.setenv("TRIBE_API_URL", "http://primary.local/infer")
    monkeypatch.setenv("TRIBE_API_TOKEN", "tok-1")
    monkeypatch.setenv("TRIBE_API_URL_2", "http://secondary.local/infer")
    monkeypatch.setenv("TRIBE_API_TOKEN_2", "tok-2")
    monkeypatch.setenv("TRIBE_API_TIMEOUT_S_2", "45")

    mp4_path = tmp_path / "src.mp4"
    mp4_path.write_bytes(b"ftypmp42")

    valid_buf = io.BytesIO()
    np.savez_compressed(valid_buf, preds=np.zeros((2, core.VERTICES), dtype=np.float32))
    valid_b64 = base64.b64encode(valid_buf.getvalue()).decode("ascii")

    bad_buf = io.BytesIO()
    bad_arr = np.full((2, core.VERTICES), np.nan, dtype=np.float32)
    np.savez_compressed(bad_buf, preds=bad_arr)
    bad_b64 = base64.b64encode(bad_buf.getvalue()).decode("ascii")

    class Resp:
        def __init__(self, status_code, payload):
            self.status_code = status_code
            self._payload = payload
        def json(self):
            return self._payload

    # Case 1: primary fails (ConnectError) -> secondary succeeds
    calls_1 = []
    def post_primary_boom(url, **kwargs):
        calls_1.append((url, kwargs.get("headers"), kwargs.get("timeout")))
        if "primary.local" in url:
            raise core.httpx.ConnectError("primary down")
        return Resp(200, {
            "predictions_npz_b64": valid_b64,
            "segments": [{"index": 0, "start": 0.0, "end": 1.0}, {"index": 1, "start": 1.0, "end": 2.0}],
            "inference_metadata": {"model": "facebook/tribev2"},
        })

    monkeypatch.setattr(core.httpx, "post", post_primary_boom)
    core.job_dir("fo1").mkdir(parents=True)
    (core.job_dir("fo1") / "source_video.mp4").write_bytes(mp4_path.read_bytes())
    core.save_analysis("fo1", core.new_analysis("fo1"))
    core.run_tribe_inference("fo1", core.job_dir("fo1") / "source_video.mp4")

    assert len(calls_1) == 2
    assert calls_1[1][1].get("X-Tribe-Token") == "tok-2"
    assert calls_1[1][2] == 45.0
    st1 = TestClient(app).get("/jobs/fo1").json()
    assert st1["neural_status"] == "completed"
    assert st1["neural_provider"] == "secondary"
    meta1 = json.loads((core.job_dir("fo1") / "tribe" / "inference_metadata.json").read_text())
    assert meta1["provider"] == "secondary"

    # Case 2: primary returns invalid NaN artifact -> secondary succeeds
    calls_2 = []
    def post_invalid_primary(url, **kwargs):
        calls_2.append(url)
        if "primary.local" in url:
            return Resp(200, {
                "predictions_npz_b64": bad_b64,
                "segments": [{"index": 0, "start": 0.0, "end": 1.0}, {"index": 1, "start": 1.0, "end": 2.0}],
            })
        return Resp(200, {
            "predictions_npz_b64": valid_b64,
            "segments": [{"index": 0, "start": 0.0, "end": 1.0}, {"index": 1, "start": 1.0, "end": 2.0}],
        })

    monkeypatch.setattr(core.httpx, "post", post_invalid_primary)
    core.job_dir("fo2").mkdir(parents=True)
    (core.job_dir("fo2") / "source_video.mp4").write_bytes(mp4_path.read_bytes())
    core.save_analysis("fo2", core.new_analysis("fo2"))
    core.run_tribe_inference("fo2", core.job_dir("fo2") / "source_video.mp4")

    assert len(calls_2) == 2
    st2 = TestClient(app).get("/jobs/fo2").json()
    assert st2["neural_status"] == "completed"
    assert st2["neural_provider"] == "secondary"

    # Case 3: both primary & secondary fail -> neural stays unavailable honestly
    def post_both_fail(url, **kwargs):
        return Resp(503, {})

    monkeypatch.setattr(core.httpx, "post", post_both_fail)
    core.job_dir("fo3").mkdir(parents=True)
    (core.job_dir("fo3") / "source_video.mp4").write_bytes(mp4_path.read_bytes())
    core.save_analysis("fo3", core.new_analysis("fo3"))
    core.run_tribe_inference("fo3", core.job_dir("fo3") / "source_video.mp4")

    a3 = core.load_analysis("fo3")
    assert a3["neural"]["status"] == "unavailable"
    assert a3["neural"]["provider"] == "unavailable"
    err_msgs = [e["error"] for e in a3["stage_errors"] if e["stage"] == "running_tribe"]
    assert err_msgs and "primary:" in err_msgs[0] and "secondary:" in err_msgs[0]


def test_cors_origins_env_and_vercel_default(monkeypatch):
    import importlib
    from fastapi.testclient import TestClient
    import backend.app as backend_app

    try:
        monkeypatch.delenv("CUTWISE_CORS_ORIGINS", raising=False)
        assert "https://neuroscene-ai.vercel.app" in backend_app._cors_origins()

        monkeypatch.setenv(
            "CUTWISE_CORS_ORIGINS",
            " https://custom.example.com/ , http://localhost:3000 ",
        )
        reloaded = importlib.reload(backend_app)
        assert reloaded._cors_origins() == [
            "https://custom.example.com",
            "http://localhost:3000",
        ]
        res = TestClient(reloaded.app).options(
            "/jobs",
            headers={
                "Origin": "https://custom.example.com",
                "Access-Control-Request-Method": "GET",
            },
        )
        assert res.status_code == 200
        assert res.headers.get("access-control-allow-origin") == "https://custom.example.com"
    finally:
        monkeypatch.delenv("CUTWISE_CORS_ORIGINS", raising=False)
        importlib.reload(backend_app)
