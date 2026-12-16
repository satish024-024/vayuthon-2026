#!/usr/bin/env python3
"""Export nilearn's bundled fsaverage5 inflated surface to binary + JSON metadata.

Run with a throwaway venv that has nilearn installed:
    /tmp/mesh-venv/bin/python scripts/export_fsaverage5_mesh.py
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from nilearn.datasets import fetch_surf_fsaverage
from nilearn.surface import load_surf_mesh

REPO_ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = REPO_ROOT / "frontend" / "public" / "mesh"
BIN_PATH = OUT_DIR / "fsaverage5_inflated.bin"
JSON_PATH = OUT_DIR / "fsaverage5_inflated.json"

TRANSLATE_X = 50.0


def main() -> None:
    fsavg = fetch_surf_fsaverage("fsaverage5")
    lh_coords, lh_faces = load_surf_mesh(fsavg["infl_left"])
    rh_coords, rh_faces = load_surf_mesh(fsavg["infl_right"])

    lh_coords = np.asarray(lh_coords, dtype=np.float32).copy()
    rh_coords = np.asarray(rh_coords, dtype=np.float32).copy()
    lh_faces = np.asarray(lh_faces, dtype=np.uint16).copy()
    rh_faces = np.asarray(rh_faces, dtype=np.uint16).copy()

    # Translate hemispheres along +-X so they do not overlap.
    lh_coords[:, 0] -= TRANSLATE_X
    rh_coords[:, 0] += TRANSLATE_X

    lh_count = int(lh_coords.shape[0])
    rh_count = int(rh_coords.shape[0])

    positions = np.vstack([lh_coords, rh_coords]).astype(np.float32, copy=False)
    faces = np.vstack([lh_faces, rh_faces + lh_count]).astype(np.uint16, copy=False)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    pos_bytes = positions.tobytes()
    face_bytes = faces.tobytes()
    BIN_PATH.write_bytes(pos_bytes + face_bytes)

    metadata = {
        "vertices": int(positions.shape[0]),
        "faces": int(faces.shape[0]),
        "lh_count": lh_count,
        "rh_count": rh_count,
        "positions_offset": 0,
        "faces_offset": len(pos_bytes),
        "source": "nilearn fsaverage5 inflated",
        "translate_x": TRANSLATE_X,
    }
    JSON_PATH.write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")

    print(
        f"Wrote {BIN_PATH} ({len(pos_bytes) + len(face_bytes)} bytes) and {JSON_PATH}"
    )


if __name__ == "__main__":
    main()
