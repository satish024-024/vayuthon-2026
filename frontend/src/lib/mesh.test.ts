import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  EXPECTED_FACES,
  EXPECTED_LH_COUNT,
  EXPECTED_RH_COUNT,
  EXPECTED_VERTICES,
  validateAndParseMesh,
} from "./mesh";
import { PALETTE, VERTEX_COUNT, applySulcalShading } from "./colormap";

const MESH_DIR = path.resolve(__dirname, "../../public/mesh");

function loadAsset(stem: string) {
  const metaRaw = JSON.parse(
    fs.readFileSync(path.join(MESH_DIR, `${stem}.json`), "utf8")
  ) as unknown;
  const binBuf = fs.readFileSync(path.join(MESH_DIR, `${stem}.bin`));
  const arrayBuf = binBuf.buffer.slice(
    binBuf.byteOffset,
    binBuf.byteOffset + binBuf.byteLength
  );
  return validateAndParseMesh(metaRaw, arrayBuf);
}

describe("fsaverage5 exported mesh assets", () => {
  it("loads pial and inflated meshes with identical 20484-vertex lh-then-rh topology", () => {
    const pial = loadAsset("fsaverage5_pial");
    const inflated = loadAsset("fsaverage5_inflated");

    expect(pial.metadata.vertices).toBe(EXPECTED_VERTICES);
    expect(pial.metadata.faces).toBe(EXPECTED_FACES);
    expect(pial.metadata.lh_count).toBe(EXPECTED_LH_COUNT);
    expect(pial.metadata.rh_count).toBe(EXPECTED_RH_COUNT);

    expect(inflated.metadata.vertices).toBe(EXPECTED_VERTICES);
    expect(inflated.metadata.faces).toBe(EXPECTED_FACES);

    // Faces must match element-for-element so prediction rows 0..20483 align identically.
    expect(pial.faces.length).toBe(inflated.faces.length);
    let firstMismatch = -1;
    for (let i = 0; i < pial.faces.length; i++) {
      if (pial.faces[i] !== inflated.faces[i]) {
        firstMismatch = i;
        break;
      }
    }
    expect(firstMismatch).toBe(-1);

    // Verify LH (0..10241) has negative mean X and RH (10242..20483) has positive mean X.
    let lhSumX = 0;
    let rhSumX = 0;
    for (let v = 0; v < EXPECTED_LH_COUNT; v++) {
      lhSumX += pial.positions[v * 3];
      rhSumX += pial.positions[(EXPECTED_LH_COUNT + v) * 3];
    }
    expect(lhSumX / EXPECTED_LH_COUNT).toBeLessThan(-10);
    expect(rhSumX / EXPECTED_RH_COUNT).toBeGreaterThan(10);
  });

  it("loads sulcal depth map matching 20484 vertices and shades sulci darker than gyri", () => {
    const sulcBytes = fs.readFileSync(path.join(MESH_DIR, "fsaverage5_sulc.bin"));
    expect(sulcBytes.byteLength).toBe(EXPECTED_VERTICES * 4);

    const srgb = new Float32Array(VERTEX_COUNT * 3);
    for (let v = 0; v < VERTEX_COUNT; v++) {
      srgb[v * 3] = PALETTE.neutral[0] / 255;
      srgb[v * 3 + 1] = PALETTE.neutral[1] / 255;
      srgb[v * 3 + 2] = PALETTE.neutral[2] / 255;
    }

    const sulc = new Float32Array(VERTEX_COUNT);
    sulc[0] = -1.0; // gyral crown
    sulc[1] = 1.2; // deep sulcus

    applySulcalShading(srgb, sulc);
    expect(srgb[0]).toBeGreaterThan(srgb[3]);
    expect(srgb[1]).toBeGreaterThan(srgb[4]);
    expect(srgb[2]).toBeGreaterThan(srgb[5]);
  });
});
