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
