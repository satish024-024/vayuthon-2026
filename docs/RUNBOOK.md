# NeuroScene AI Demo Runbook (Laptop + Colab)

Practical stage guide for running NeuroScene AI locally on the demo laptop, seeding the precomputed Sintel sample from `demo/`, running optional live TRIBE v2 inference in Google Colab, handling failures without stalling, and delivering the 3-minute pitch.

---

## 1. Prerequisites & Environment Rules

- **OS / Tools**: Linux/macOS, `ffmpeg` + `ffprobe` on `PATH`, Python 3.12 (`backend/.venv`), Node 20+ (`frontend/node_modules`).
- **`rea-video` binary**: Expected at `~/workspace/rea-venv/bin/rea-video` (override via `REA_VIDEO_BIN`). If missing on the demo laptop, the backend automatically falls back to `ffmpeg-fallback` scene detection and labels `shots[].source` accordingly.
- **Optional live TRIBE v2 failover chain (`TRIBE_API_URL` + `TRIBE_API_URL_2`)**:
  - Primary (`TRIBE_API_URL`, `TRIBE_API_TOKEN`, `TRIBE_API_TIMEOUT_S=900`): e.g. Colab GPU endpoint (`colab/tribe_server.ipynb`).
  - Secondary (`TRIBE_API_URL_2`, `TRIBE_API_TOKEN_2`, `TRIBE_API_TIMEOUT_S_2=900`): e.g. Kaggle GPU fallback endpoint. Backend tries primary once and fails over to secondary on HTTP error, timeout, or invalid `(T, 20484)`/non-finite artifact, recording `neural.provider` (`"primary"` / `"secondary"` / `"unavailable"`).
  - If both are unset or fail, the analyzing screen marks **Predicting fMRI response (unavailable)** honestly (never substitutes sample data) and opens the workspace with shots/video intact.
- **Secrets (`GEMINI_API_KEY` env only)**:
  - Export `GEMINI_API_KEY` **only in the backend shell environment**.
  - **Never** commit `.env` files, API keys, or `HF_TOKEN` to git.
  - **Never** put `GEMINI_API_KEY` in `frontend/.env*` or `NEXT_PUBLIC_*` variables.
  - Only `POST /jobs/{id}/recommendations/generate` reads `GEMINI_API_KEY` (calls `gemini-2.5-flash`). If unset, the backend returns HTTP `503` with `status: "no_key"` and never fabricates recommendations.

---

## 2. Exact Laptop Startup Steps

Open two terminals from the repository root (`~/workspace/vayuthon-2026`).

### Terminal 1 — Backend (FastAPI + Uvicorn on `127.0.0.1:8000`)

```bash
cd ~/workspace/vayuthon-2026
# First-time setup only:
# python3 -m venv backend/.venv
# backend/.venv/bin/pip install -r backend/requirements.txt

# Optional for live Experiment generation (leave unset to run cached demo / inspection safely):
# export GEMINI_API_KEY="your-gemini-api-key"

backend/.venv/bin/uvicorn backend.app:app --host 127.0.0.1 --port 8000
```

**Fallback if port `8000` is busy**: run backend on `8001` and point the frontend to it before building/starting:
```bash
# Terminal 1:
backend/.venv/bin/uvicorn backend.app:app --host 127.0.0.1 --port 8001
# Terminal 2:
export NEXT_PUBLIC_API_BASE="http://127.0.0.1:8001"
```

Verify health in another shell:
```bash
curl -sf http://127.0.0.1:8000/health
# {"status":"ok"}
```

### Terminal 2 — Frontend (Next.js production build on `127.0.0.1:3000`)

```bash
cd ~/workspace/vayuthon-2026/frontend
# First-time setup only:
# npm ci

# Optional if backend is not on default http://127.0.0.1:8000:
# export NEXT_PUBLIC_API_BASE="http://127.0.0.1:8000"

npm run build
npm run start
```

Open `http://127.0.0.1:3000` in Chrome/Chromium (hardware WebGL enabled for the 3D fsaverage5 cortical surface).

---

## 3. Demo Job Seeding from `demo/` Artifacts

`data/jobs/` is gitignored. On a fresh laptop clone (or if `GET /jobs` has no precomputed demo job), seed the genuine Sintel trailer analysis from the committed `demo/` directory:

- `demo/sintel_trailer-480p.mp4` (52.21 s, 854x480, 24 fps, audio present)
- `demo/predictions.npz` (`(53, 20484)` float32 array from TRIBE v2 on Colab T4)
- `demo/segments.json` (53 1-second segments `0..53 s`)
- `demo/inference_metadata.json` (`facebook/tribev2`, `Google Colab T4`, `CC BY-NC 4.0`)

With the backend running on `127.0.0.1:8000`:

```bash
cd ~/workspace/vayuthon-2026

# 1. Upload demo video (triggers ffprobe + rea-video or ffmpeg-fallback)
JOB_ID=$(curl -sf -F "video=@demo/sintel_trailer-480p.mp4" \
  http://127.0.0.1:8000/jobs | python3 -c "import sys,json; print(json.load(sys.stdin)['job_id'])")
echo "Seeded job_id: $JOB_ID"

# 2. Poll until status == completed (rea-video may take ~1-3 min if warm, longer on first run)
while true; do
  STATUS=$(curl -sf "http://127.0.0.1:8000/jobs/${JOB_ID}" | python3 -c "import sys,json; print(json.load(sys.stdin)['status'])")
  echo "status=$STATUS"
  [ "$STATUS" = "completed" ] && break
  [ "$STATUS" = "failed" ] && { echo "Job failed"; exit 1; }
  sleep 2
done

# 3. Import genuine TRIBE v2 predictions + segments + metadata
curl -sf \
  -F "predictions=@demo/predictions.npz" \
  -F "segments=@demo/segments.json" \
  -F "inference_metadata=@demo/inference_metadata.json" \
  "http://127.0.0.1:8000/jobs/${JOB_ID}/tribe-import"
echo

# 4. Mark video.is_demo_precomputed = true so the Home screen highlights it as Precomputed sample
python3 - <<PY
import json
from pathlib import Path
p = Path("data/jobs/${JOB_ID}/analysis.json")
data = json.loads(p.read_text())
data["video"]["is_demo_precomputed"] = True
p.write_text(json.dumps(data, indent=1))
print("Marked is_demo_precomputed=True for", "${JOB_ID}")
PY

# 5. Optional before stage: generate real recommendations from analysis facts while GEMINI_API_KEY is exported
# (The sample job intentionally ships with empty recommendations so zero synthetic/seeded copy exists;
#  if GEMINI_API_KEY is unset, the UI shows the honest no_key notice without failing.)
# curl -sf -X POST "http://127.0.0.1:8000/jobs/${JOB_ID}/recommendations/generate" | head -c 400
```

**Cached-sample zero-cloud path (needs neither Colab nor `GEMINI_API_KEY`)**:
Once `2460868dbe21` is present in `data/jobs/`, simply start Terminal 1 (`uvicorn`) + Terminal 2 (`npm run start`) with no cloud tokens, open `http://127.0.0.1:3000`, and click **Open sample workspace** (`2460868dbe21`) to explore all 17 `rea-video` shots, 53 TRIBE v2 cortical timesteps (`fsaverage5`), timeline, and report offline.

Then run the pre-flight verification suite:
```bash
cd ~/workspace/vayuthon-2026
backend/.venv/bin/python -m pytest tests/
backend/.venv/bin/python scripts/e2e_check.py
cd frontend && npm run lint && npm test && npm run check:copy && npm run build
```
All 7 checks (`health`, `jobs list`, `demo job analysis`, `shots keyframe`, `neural signal`, `neural vertices headers`, `recommendations states`) must print `PASS`.

---

## 4. Google Colab TRIBE v2 Workflow (Optional Live Inference)

Google Colab is the inference environment for new uploads, not an always-on server. Run this **only** when demonstrating a fresh video or prepping before judging:

1. Open the team's verified TRIBE v2 Colab notebook (`docs/TRIBE_PROOF.md`):
   - `https://colab.research.google.com/drive/1DsSZTsJ_-v3aJ329JZrutHM_Ero_2p6s`
   - Select **Runtime -> Change runtime type -> T4 GPU**.
   - Ensure `HF_TOKEN` is set in Colab Secrets (needed for gated Llama-3.2-3B text encoder).
2. Confirm the ABI pin noted in `docs/TRIBE_PROOF.md`:
   - Pin `torchaudio==2.6.0` to match `torch==2.6.0` after installing `tribev2`.
3. Upload the video to Colab, run trimodal inference (`text` + `audio` + `video`), and save:
   - `predictions.npz` (shape `(T, 20484)`, `float32`)
   - `segments.json` (`[{"index": 0, "start": 0.0, "end": 1.0}, ...]`, length `T`)
   - `inference_metadata.json` (`model`, `runtime`, `shape`, `modalities`, `offset_note`, `licence`)
4. Download those 3 files to the laptop and import them into the new local job:
   ```bash
   curl -sf \
     -F "predictions=@predictions.npz" \
     -F "segments=@segments.json" \
     -F "inference_metadata=@inference_metadata.json" \
     "http://127.0.0.1:8000/jobs/${NEW_JOB_ID}/tribe-import"
   ```
5. Refresh the workspace (`http://127.0.0.1:3000/jobs/${NEW_JOB_ID}`) — `neural.status` updates to `completed` and the 3D cortical surface + timeline graph go live immediately.

---

## 5. Pre-Stage Verification Commands

Run these checks before walking onto the demo floor:

```bash
cd ~/workspace/vayuthon-2026
backend/.venv/bin/python -m pytest tests/ -v
backend/.venv/bin/python scripts/e2e_check.py

cd ~/workspace/vayuthon-2026/frontend
npm run build
npm run lint
npm run test
npm run check:copy
```

---

## 6. Fallbacks If Something Dies Live

| Failure mode | What happens in NeuroScene AI | Judge-facing action on stage |
|---|---|---|
| **Colab disconnects / GPU unavailable / no internet** | New upload stops at `completed` with `neural.status = "unavailable"`. | Do **not** wait on Colab. Click **Open sample workspace** on Home (`is_demo_precomputed = true`). Tell judges honestly: *"We keep a genuine precomputed Sintel trailer run from our Colab T4 TRIBE v2 session cached locally so the demo never depends on live cloud GPU availability."* |
| **Network dies or `GEMINI_API_KEY` quota/missing** | `POST /recommendations/generate` returns `503` (`no_key`) or `502` (`failed`) without hiding video/brain/shots. | If recommendations were cached before stage (`recommendations.json`), they still load cleanly. If not, point to the honest `no_key` / failure notice and inspect the video, shots, cortical mesh, and timeline directly. |
| **`rea-video` fails or takes too long on a fresh upload** | Backend falls back to FFmpeg scene detection (`shots[].source = "ffmpeg-fallback"`) and logs `stage_errors`. | Acknowledge the fallback label directly — shot boundaries still align with the timeline. |
| **Browser WebGL fails or throws** | `BrainViewer` drops to Tier B (`VertexStrip` 20,484-vertex heatmap + `CorticalLegend`), or the panel `ErrorBoundary` catches the render error. | Click **Retry** on the panel boundary or point out the `VertexStrip` fallback while continuing playback, shot inspection, and timeline scrubbing. |

---

## 7. 3-Minute Pitch Script (Spec Sections 10 & 11)

Keep every claim strictly inside the scientific boundary: **predicted fMRI response (TRIBE v2, average-subject fsaverage5)**, never emotion, attention, boredom, virality, or live scanning.

### 0:00 – 0:30 | Hook & Honest Framing
> "Every second of a video communicates something, but editors still rely on manual review and guesswork to decide which cuts or moments to test.
>
> NeuroScene AI is a video diagnostic workspace that pairs shot-level editing analysis with predicted neural-response modelling. We are not reading minds, scanning any viewer, or predicting virality — we align what is happening in the edit with Meta FAIR's TRIBE v2 fMRI encoding model on one synchronized timeline."

### 0:30 – 1:05 | Sample Selection & Pipeline Status *(Steps 1–3 of Spec §10)*
- *(Show Home at `http://127.0.0.1:3000`, point out the Upload zone and the **Precomputed sample** button.)*
> "You can drop any video here — the backend validates it with FFmpeg, detects shots with `rea-video`, and accepts genuine TRIBE v2 predictions imported from Google Colab T4. If TRIBE hasn't run yet, the workspace states `unavailable` instead of faking brain data. For today's walkthrough, I'll open our genuine precomputed Sintel trailer run, labelled clearly as a precomputed sample."
- *(Click **Open sample workspace**.)*

### 1:05 – 1:50 | Video, Shots & 3D Cortical Surface *(Steps 4–7 of Spec §10)*
- *(Press `Space` to play, pause, then orbit the 3D brain and click `Left` / `Open` presets.)*
> "On the left is the video with exact playback metadata; in the centre is the 20,484-vertex `fsaverage5` cortical surface driven by genuine TRIBE v2 float32 predictions — 53 one-second timesteps across text, audio, and video modalities. Notice the always-on disclosure: this is a predicted fMRI response for an average subject, not a live scan of any person. The colour scale shows positive and negative model output units symmetrically around zero."

### 1:50 – 2:30 | Synchronized Timeline, Moment Evidence & Experiments *(Steps 8–11 of Spec §10)*
- *(Scrub the bottom timeline, press `]` to jump to a shot boundary, inspect the Right Moment panel, then open the **Experiments** tab.)*
> "Everything shares one timeline in video seconds: shot boundaries from `rea-video`, the descriptive signal summary (`mean_abs_response`, `p90_abs_response`, `vertex_std`), and editing experiment markers. Selecting a moment surfaces its shot evidence and signal stats separately from AI hypotheses.
>
> In **Experiments**, we summarize those verified facts for `gemini-2.5-flash` — never raw 20,484-vertex arrays, and never ungrounded claims. Our contract validator rejects banned words like 'attention score' or 'boredom', timestamps outside the video, or nonexistent shot IDs. Every suggestion is framed strictly as an editing experiment that requires real viewer testing."

### 2:30 – 3:00 | Report Export & Scientific Limitations *(Steps 12–13 of Spec §10)*
- *(Open the **Report** tab, scroll briefly to show Shot Table, Static Graph, Cortical Snapshots, Methodology, and Limitations, and point to **Print / Save as PDF**.)*
> "Finally, **Report** packages metadata, shot breakdown, signal summary, cortical snapshots, timestamped experiments, hemodynamic-offset notes, and TRIBE v2's `CC BY-NC 4.0` non-commercial licence into an exportable PDF. NeuroScene AI does not claim to know what a viewer feels — it gives editors a disciplined, neuroscience-informed way to investigate moments and design A/B edit tests."

---

## 8. Pre-Judging Checklist

1. Confirm `GET /health` -> `200 {"status": "ok"}` and `scripts/e2e_check.py --job-id 2460868dbe21` -> `7/7 checks passed` (`demo=3`).
2. Confirm `2460868dbe21` renders 3D pial cortex (`Left`/`Right`/`Top`/`Front`/`Open`, `Pial`/`Inflated`), `Space`/arrows/`J`/`L`/`K`/`M`/`F` shortcuts, and `"Inspect ..."` -> timeline interval highlight.
3. Verify `GEMINI_API_KEY` and optional `TRIBE_API_URL` / `TRIBE_API_URL_2` tokens are exported only in the backend shell (never in frontend `.env*` or git).
4. Verify zero console errors and zero horizontal overflow on desktop (`1280`) and mobile (`390`).
