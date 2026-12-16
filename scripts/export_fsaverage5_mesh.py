#!/usr/bin/env python3
"""Export nilearn's bundled fsaverage5 surfaces (pial, inflated, and sulcal depth)
to binary + JSON metadata while preserving exact 20484 vertex order (lh 0..10241, rh 10242..20483).

Run with a venv that has nilearn installed:
    /home/hatch/.cache/mesh-venv/bin/python scripts/export_fsaverage5_mesh.py
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from nilearn.datasets import fetch_surf_fsaverage
from nilearn.surface import load_surf_data, load_surf_mesh

REPO_ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = REPO_ROOT / "frontend" / "public" / "mesh"
INFLATED_BIN_PATH = OUT_DIR / "fsaverage5_inflated.bin"
INFLATED_JSON_PATH = OUT_DIR / "fsaverage5_inflated.json"
PIAL_BIN_PATH = OUT_DIR / "fsaverage5_pial.bin"
PIAL_JSON_PATH = OUT_DIR / "fsaverage5_pial.json"
SULC_BIN_PATH = OUT_DIR / "fsaverage5_sulc.bin"

INFLATED_TRANSLATE_X = 50.0


def export_surface(
    *,
    lh_coords: np.ndarray,
    rh_coords: np.ndarray,
    lh_faces: np.ndarray,
    rh_faces: np.ndarray,
    bin_path: Path,
    json_path: Path,
    source: str,
    translate_x: float,
    extra_meta: dict[str, object] | None = None,
) -> tuple[np.ndarray, np.ndarray]:
    lh_coords = np.asarray(lh_coords, dtype=np.float32).copy()
    rh_coords = np.asarray(rh_coords, dtype=np.float32).copy()
    lh_faces = np.asarray(lh_faces, dtype=np.uint16).copy()
    rh_faces = np.asarray(rh_faces, dtype=np.uint16).copy()

    lh_count = int(lh_coords.shape[0])
    rh_count = int(rh_coords.shape[0])

    positions = np.vstack([lh_coords, rh_coords]).astype(np.float32, copy=False)
    faces = np.vstack([lh_faces, rh_faces + lh_count]).astype(np.uint16, copy=False)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    pos_bytes = positions.tobytes()
    face_bytes = faces.tobytes()
    bin_path.write_bytes(pos_bytes + face_bytes)

    metadata: dict[str, object] = {
        "vertices": int(positions.shape[0]),
        "faces": int(faces.shape[0]),
        "lh_count": lh_count,
        "rh_count": rh_count,
        "positions_offset": 0,
        "faces_offset": len(pos_bytes),
        "source": source,
        "translate_x": translate_x,
    }
    if extra_meta:
        metadata.update(extra_meta)
    json_path.write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")

    print(
        f"Wrote {bin_path} ({len(pos_bytes) + len(face_bytes)} bytes) and {json_path}"
    )
    return positions, faces


def main() -> None:
    fsavg = fetch_surf_fsaverage("fsaverage5")

    # 1. Inflated surface (LH and RH shifted apart along +-X so they do not overlap)
    lh_infl_coords, lh_infl_faces = load_surf_mesh(fsavg["infl_left"])
    rh_infl_coords, rh_infl_faces = load_surf_mesh(fsavg["infl_right"])
    lh_infl_coords = np.asarray(lh_infl_coords, dtype=np.float32).copy()
    rh_infl_coords = np.asarray(rh_infl_coords, dtype=np.float32).copy()
    lh_infl_coords[:, 0] -= INFLATED_TRANSLATE_X
    rh_infl_coords[:, 0] += INFLATED_TRANSLATE_X

    infl_pos, infl_faces = export_surface(
        lh_coords=lh_infl_coords,
        rh_coords=rh_infl_coords,
        lh_faces=lh_infl_faces,
        rh_faces=rh_infl_faces,
        bin_path=INFLATED_BIN_PATH,
        json_path=INFLATED_JSON_PATH,
        source="nilearn fsaverage5 inflated",
        translate_x=INFLATED_TRANSLATE_X,
    )

    # 2. Pial surface (anatomical gyri/sulci; keep anatomical X, center Y/Z around origin)
    lh_pial_coords, lh_pial_faces = load_surf_mesh(fsavg["pial_left"])
    rh_pial_coords, rh_pial_faces = load_surf_mesh(fsavg["pial_right"])
    lh_pial_coords = np.asarray(lh_pial_coords, dtype=np.float32).copy()
    rh_pial_coords = np.asarray(rh_pial_coords, dtype=np.float32).copy()

    combined_pial = np.vstack([lh_pial_coords, rh_pial_coords])
    bbox_min = combined_pial.min(axis=0)
    bbox_max = combined_pial.max(axis=0)
    center_yz = np.array(
        [0.0, (bbox_min[1] + bbox_max[1]) * 0.5, (bbox_min[2] + bbox_max[2]) * 0.5],
        dtype=np.float32,
    )
    lh_pial_coords -= center_yz
    rh_pial_coords -= center_yz

    pial_pos, pial_faces = export_surface(
        lh_coords=lh_pial_coords,
        rh_coords=rh_pial_coords,
        lh_faces=lh_pial_faces,
        rh_faces=rh_pial_faces,
        bin_path=PIAL_BIN_PATH,
        json_path=PIAL_JSON_PATH,
        source="nilearn fsaverage5 pial",
        translate_x=0.0,
        extra_meta={"center_offset_yz": [float(center_yz[1]), float(center_yz[2])]},
    )

    # 3. Verify vertex correspondence between pial and inflated
    assert pial_pos.shape == infl_pos.shape == (20484, 3), (
        f"Vertex shape mismatch: pial={pial_pos.shape}, infl={infl_pos.shape}"
    )
    assert np.array_equal(pial_faces, infl_faces), (
        "Pial and inflated face topologies differ; vertex ordering is not identical!"
    )
    assert pial_pos[:10242, 0].mean() < 0 and pial_pos[10242:, 0].mean() > 0, (
        "Hemisphere X-sign check failed: expected LH (0..10241) negative X, RH (10242..20483) positive X"
    )
    print("Verified: pial and inflated share identical 20484-vertex / 40960-face topology (lh then rh).")

    # 4. Sulcal depth curvature map (lh then rh, 20484 float32s)
    lh_sulc = np.asarray(load_surf_data(fsavg["sulc_left"]), dtype=np.float32)
    rh_sulc = np.asarray(load_surf_data(fsavg["sulc_right"]), dtype=np.float32)
    sulc = np.concatenate([lh_sulc, rh_sulc]).astype("<f4", copy=False)
    assert sulc.shape == (20484,), f"Unexpected sulc shape: {sulc.shape}"
    SULC_BIN_PATH.write_bytes(sulc.tobytes())
    print(f"Wrote {SULC_BIN_PATH} ({sulc.nbytes} bytes)")


if __name__ == "__main__":
    main()
