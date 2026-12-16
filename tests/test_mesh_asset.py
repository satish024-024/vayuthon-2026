"""Tests for the exported fsaverage5 inflated mesh asset."""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np

REPO_ROOT = Path(__file__).resolve().parent.parent
MESH_DIR = REPO_ROOT / "frontend" / "public" / "mesh"
BIN_PATH = MESH_DIR / "fsaverage5_inflated.bin"
JSON_PATH = MESH_DIR / "fsaverage5_inflated.json"


def test_mesh_metadata() -> None:
    assert JSON_PATH.exists(), f"Missing {JSON_PATH}"
    meta = json.loads(JSON_PATH.read_text(encoding="utf-8"))
    assert meta["vertices"] == 20484
    assert meta["faces"] == 40960
    assert meta["lh_count"] == 10242
    assert meta["rh_count"] == 10242
    assert meta["positions_offset"] == 0
    assert meta["faces_offset"] == 20484 * 3 * 4  # 245808
    assert meta["source"] == "nilearn fsaverage5 inflated"
    assert isinstance(meta["translate_x"], (int, float))
    assert meta["translate_x"] > 0


def test_mesh_binary_geometry() -> None:
    assert BIN_PATH.exists(), f"Missing {BIN_PATH}"
    meta = json.loads(JSON_PATH.read_text(encoding="utf-8"))
    raw = BIN_PATH.read_bytes()

    expected_pos_bytes = 20484 * 3 * 4
    expected_face_bytes = 40960 * 3 * 2
    assert len(raw) == expected_pos_bytes + expected_face_bytes

    positions = np.frombuffer(
        raw, dtype=np.float32, count=20484 * 3, offset=meta["positions_offset"]
    ).reshape(20484, 3)
    faces = np.frombuffer(
        raw, dtype=np.uint16, count=40960 * 3, offset=meta["faces_offset"]
    ).reshape(40960, 3)

    assert positions.shape == (20484, 3)
    assert faces.shape == (40960, 3)
    assert np.isfinite(positions).all()
    assert int(faces.max()) < 20484

    lh_centroid_x = float(positions[:10242, 0].mean())
    rh_centroid_x = float(positions[10242:, 0].mean())
    assert lh_centroid_x < 0 < rh_centroid_x
    assert positions[:10242, 0].max() < positions[10242:, 0].min()
