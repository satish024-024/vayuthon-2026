"""Tests for POST /jobs/{id}/recommendations/generate and Gemini prompt/validation flow."""
import io
import json
import os
import sys
from pathlib import Path

import httpx
import numpy as np
import pytest
from fastapi.testclient import TestClient

REPO = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO))
os.environ.setdefault("CUTWISE_DATA_DIR", str(REPO / "data"))

from backend import core  # noqa: E402
from backend.app import app  # noqa: E402


@pytest.fixture
def data_dir(tmp_path, monkeypatch):
    monkeypatch.setattr(core, "DATA_DIR", tmp_path)
    return tmp_path


@pytest.fixture
def client(data_dir):
    return TestClient(app)


def make_completed_job(job_id: str, with_neural: bool = True) -> dict:
    core.job_dir(job_id).mkdir(parents=True)
    analysis = core.new_analysis(job_id)
    analysis["status"] = "completed"
    analysis["video"]["duration_s"] = 4.0
    analysis["video"]["fps"] = 24.0
    analysis["video"]["width"] = 854
    analysis["video"]["height"] = 480
    analysis["video"]["has_audio"] = True
    analysis["shots"] = [
        {
            "id": "shot_001",
            "index": 1,
            "start_s": 0.0,
            "end_s": 1.8,
            "keyframe": "thumbnails/shot_001.jpg",
            "production_label": "code_render",
            "label_confidence": 0.91,
            "source": "rea-video",
        },
        {
            "id": "shot_002",
            "index": 2,
            "start_s": 1.8,
            "end_s": 4.0,
            "keyframe": "thumbnails/shot_002.jpg",
            "production_label": "cg_3d",
            "label_confidence": 0.72,
            "source": "rea-video",
        },
    ]
    core.save_analysis(job_id, analysis)

    if with_neural:
        buf = io.BytesIO()
        preds = np.full((4, core.VERTICES), 0.25, dtype=np.float32)
        np.savez_compressed(buf, preds=preds)
        segments = [{"start": float(i), "end": float(i + 1)} for i in range(4)]
        analysis = core.import_tribe(
            job_id, buf.getvalue(), segments, {"offset_applied_by": "none-verified"}
        )
    return analysis


def sample_valid_rec():
    return {
        "start_time": 1.8,
        "end_time": 3.5,
        "observation": "Transition from shot_001 to shot_002 at 1.8s coincides with timestep 2.",
        "visual_evidence": ["keyframe present for shot_002 (cg_3d)"],
        "shot_evidence": ["shot_002 spans 1.800s-4.000s (rea-video, cg_3d)"],
        "neural_signal_evidence": ["timestep 2 (2.0s-3.0s) mean_abs_response=0.25"],
        "possible_interpretation": "Hypothesis only: pacing shift around the cut may alter predicted response; requires viewer testing.",
        "suggested_edit": "Experiment: trim 0.4s from the end of shot_001 and test with viewers.",
        "confidence": "low",
        "limitations": [
            "Predicted fMRI response is not a live scan and requires viewer testing.",
            "Hemodynamic offset (~5s) handling is none-verified for this run.",
        ],
    }


def test_generate_unknown_and_invalid_job(client):
    assert client.post("/jobs/missing_job/recommendations/generate").status_code == 404
    assert client.post("/jobs/bad.id/recommendations/generate").status_code == 400


def test_generate_incomplete_job_returns_409_and_does_not_fabricate(client):
    core.job_dir("queued_job").mkdir(parents=True)
    core.save_analysis("queued_job", core.new_analysis("queued_job"))
    r = client.post("/jobs/queued_job/recommendations/generate")
    assert r.status_code == 409
    body = r.json()
    assert body["status"] == "failed"
    assert body["recommendations"] == []
    assert not (core.job_dir("queued_job") / "recommendations.json").exists()


def test_generate_no_key_returns_honest_503_and_records_stage_error(client, monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    make_completed_job("nokey_job")

    r = client.post("/jobs/nokey_job/recommendations/generate")
    assert r.status_code == 503
    body = r.json()
    assert body["status"] == "no_key"
    assert body["recommendations"] == []
    assert "GEMINI_API_KEY" in body["error"]
    assert not (core.job_dir("nokey_job") / "recommendations.json").exists()

    analysis = core.load_analysis("nokey_job")
    assert any(
        e["stage"] == "generating_recommendations" and "no_key" in e["error"]
        for e in analysis["stage_errors"]
    )


def test_generate_prompt_uses_only_analysis_facts_and_honesty_rules(data_dir):
    analysis = make_completed_job("facts_job", with_neural=False)
    facts = core.build_recommendation_facts(analysis, None)
    assert facts["video"]["duration_s"] == 4.0
    assert len(facts["shots"]) == 2
    assert facts["shots"][0]["id"] == "shot_001"
    assert facts["neural"]["status"] == "unavailable"
    assert facts["neural"]["signal_series"] == []

    sys_prompt, user_prompt = core.build_recommendation_prompts(facts)
    assert "predicted fMRI response" in sys_prompt
    assert "viewer testing" in sys_prompt
    assert "shot_001" in user_prompt
    assert "shot_002" in user_prompt
    assert "GEMINI_API_KEY" not in user_prompt


def test_generate_success_validates_stores_and_clears_error(client, monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "dummy-test-key-value")
    make_completed_job("ok_job", with_neural=True)
    core._set_recommendation_stage_error("ok_job", "no_key: prior run")

    captured = {}

    def fake_post(url, headers=None, json=None, timeout=None):
        captured["url"] = url
        captured["headers"] = headers
        captured["json"] = json
        assert "dummy-test-key-value" not in url
        assert headers["x-goog-api-key"] == "dummy-test-key-value"
        return httpx.Response(
            200,
            json={
                "candidates": [
                    {
                        "content": {
                            "parts": [
                                {"thought": True, "text": "internal thought"},
                                {
                                    "text": (
                                        '{"recommendations": ['
                                        + __import__("json").dumps(sample_valid_rec())
                                        + "]}"
                                    )
                                },
                            ]
                        }
                    }
                ]
            },
            request=httpx.Request("POST", url),
        )

    monkeypatch.setattr(core.httpx, "post", fake_post)

    r = client.post("/jobs/ok_job/recommendations/generate")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "completed"
    assert body["model"] == "gemini-2.5-flash"
    assert body["stored"] == 1
    assert len(body["recommendations"]) == 1

    # Verify Gemini URL & prompt rules
    assert "gemini-2.5-flash:generateContent" in captured["url"]
    sys_text = captured["json"]["systemInstruction"]["parts"][0]["text"]
    user_text = captured["json"]["contents"][0]["parts"][0]["text"]
    assert "predicted fMRI response" in sys_text
    assert "emotion detected" in sys_text
    assert "shot_001" in user_text
    assert "signal_series" in user_text
    assert "hemodynamic_offset_s" in user_text

    # Stored on disk and stage error cleared
    saved = json.loads((core.job_dir("ok_job") / "recommendations.json").read_text())
    assert len(saved) == 1
    analysis = core.load_analysis("ok_job")
    assert analysis["recommendations_file"] == "recommendations.json"
    assert all(e["stage"] != "generating_recommendations" for e in analysis["stage_errors"])


def test_generate_rejects_invalid_llm_output_and_keeps_disk_clean(client, monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "dummy-test-key-value")
    make_completed_job("bad_llm_job", with_neural=True)

    bad_rec = sample_valid_rec()
    bad_rec["observation"] = "Boredom detected; this guarantees viral retention."
    bad_rec["shot_evidence"] = ["shot_099 does not exist"]

    def fake_post(url, headers=None, json=None, timeout=None):
        return httpx.Response(
            200,
            json={
                "candidates": [
                    {
                        "content": {
                            "parts": [
                                {"text": json_dumps({"recommendations": [bad_rec]})}
                            ]
                        }
                    }
                ]
            },
            request=httpx.Request("POST", url),
        )

    json_dumps = json.dumps
    monkeypatch.setattr(core.httpx, "post", fake_post)

    r = client.post("/jobs/bad_llm_job/recommendations/generate")
    assert r.status_code == 502
    body = r.json()
    assert body["status"] == "failed"
    assert body["recommendations"] == []
    assert any("banned" in e for e in body["validation_errors"])
    assert any("shot_099" in e for e in body["validation_errors"])
    assert not (core.job_dir("bad_llm_job") / "recommendations.json").exists()


def test_generate_gemini_http_failure_never_leaks_key(client, monkeypatch):
    secret = "super-secret-dummy-key"
    monkeypatch.setenv("GEMINI_API_KEY", secret)
    make_completed_job("http_err_job", with_neural=False)

    def fake_post(url, headers=None, json=None, timeout=None):
        raise httpx.ConnectError("connection refused")

    monkeypatch.setattr(core.httpx, "post", fake_post)

    r = client.post("/jobs/http_err_job/recommendations/generate")
    assert r.status_code == 502
    body = r.json()
    assert body["status"] == "failed"
    assert secret not in json.dumps(body)
    assert body["recommendations"] == []
