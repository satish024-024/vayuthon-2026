# CUTWISE frontend plan (Step 6)

Author: Sonnet 5.5 (architect). Binds: `docs/CUTWISE_SPEC.md` (§3, §6, §7, §10), `docs/ANALYSIS_CONTRACT.md` v1, `docs/TEAM_PLAN.md`. Luffy owns WORKBOARD.md and integration. Status labels for every task: untested / tested / user-verified.

---

## 1. Architecture decisions

### 1.1 Stack (pinned, no churn)
- Next.js 15.x App Router, React 19, TypeScript strict, Tailwind (create-next-app default), `npm`. Node 24 is present. Do not upgrade majors during the hackathon.
- 3D: `three`, `@react-three/fiber` v9, `@react-three/drei` (OrbitControls only). Tests: `vitest` (node env, pure functions only).
- No shadcn, no state library, no Recharts. Reason for dropping Recharts: the graph, shot strip, recommendation markers and playhead must share one x-scale pixel-for-pixel (spec Stage 5). One custom SVG component with one `xScale()` guarantees that. Recharts' internal margins make it a risk.
- Dev server must run on port 3000 (backend CORS allows only `localhost:3000` and `127.0.0.1:3000`). API base from `NEXT_PUBLIC_API_BASE`, default `http://127.0.0.1:8000`. The browser calls the backend directly. No Next proxy.
- Fonts via `next/font` (Inter for UI, JetBrains Mono for numbers). Fonts are fetched at build time and self-hosted afterwards, so the production build runs offline at the venue.

### 1.2 Directory layout (`frontend/`)
```
frontend/
  package.json  tsconfig.json  next.config.ts  vitest.config.ts  .env.example
  fixtures/example_analysis.json        copy of contract/example_analysis.json, unit tests ONLY
  scripts/check-copy.mjs                banned-wording scanner
  e2e/                                  optional Playwright smoke
  public/mesh/                          fsaverage5_inflated.bin + fsaverage5_inflated.json (generated, committed)
  src/
    app/
      layout.tsx  globals.css           tokens (§1.9)
      page.tsx                          home: sample / reopen list + upload
      jobs/[id]/layout.tsx              JobProvider + top nav + badges
      jobs/[id]/page.tsx                progress view while running/failed, workspace when completed
      jobs/[id]/shots/page.tsx
      jobs/[id]/experiments/page.tsx
      jobs/[id]/report/page.tsx
    lib/
      types.ts        contract v1 types + parse guards
      api.ts          typed fetch client
      timeline.ts     pure time mapping (unit tested)
      playback.ts     playhead store
      job-context.tsx JobProvider, useJob(), useVertices()
      copy.ts         ALL science/limitation wording (single source)
      mesh.ts         mesh loader + validator          (F3)
      colormap.ts     scale + colour LUT + fillColors  (F3)
    components/
      workspace/  VideoPanel  BrainViewer  Timeline  MomentPanel
      shared/     Badge  EvidenceList  RecommendationCard  Stat  EmptyState  ScienceNote
      home/       UploadPanel  JobList
      progress/   ProgressView
      shots/      ShotsView
      experiments/ ExperimentsView
      report/     ReportView
```

### 1.3 Data flow (read-only from `analysis.json`)
1. `JobProvider` (in `jobs/[id]/layout.tsx`) fetches `GET /jobs/{id}/analysis`. It refuses any `contract_version !== 1` and shows a full-screen contract error.
2. While `status` is not `completed|failed`, it polls `GET /jobs/{id}` every 1500 ms and refetches the analysis on change. The progress view lists the contract states in order with the real current stage, `stage_errors` verbatim, and no percentage.
3. When `completed`: fetch `GET /jobs/{id}/recommendations` (empty list is a valid state). If `neural.status === "completed"`, also fetch `GET /jobs/{id}/signal`.
4. Vertex data is lazy: `useVertices()` calls `ensureVertices()` the first time a brain component mounts. It fetches the vertex endpoint (§1.5) and validates `length === timesteps.length * 20484` and the headers. States: `idle | loading | ready | unavailable(reason)`.
5. The app never substitutes fixtures or placeholders at runtime. `fixtures/` is imported by tests only.
6. Raw predictions are never transformed in the browser except for the documented colour mapping (§1.6).

### 1.4 State and the single clock
- **The `<video>` element is the only clock.** `lib/playback.ts` is a tiny external store (`useSyncExternalStore`) holding `{time, playing, seeking}`. It is updated from `requestVideoFrameCallback` when available, else `requestAnimationFrame` while playing, plus `seeked`/`timeupdate` events.
- Time is NOT in React context. Components subscribe with `usePlayhead(selector)`. The 3D scene reads it imperatively inside `useFrame`/subscriptions, so the whole tree does not re-render at 60 Hz.
- API: `registerVideo(el|null)`, `getTime()`, `subscribe(fn)`, `usePlayhead(selector)`, `seekTo(t)` (clamps to `[0, duration]`, sets `video.currentTime`, updates the store immediately), `setPlaying`.
- Selecting anything (timeline click, shot click, recommendation click, arrow keys) calls `seekTo`. Video, brain, graph playhead, shot details and recommendation panel then all follow from the one time value. There is no second "selected time" state.
- Deep link: `/jobs/{id}?t=12.5` seeks on mount. Recommendation "Open at timestamp" links use it.
- Keyboard (workspace only, ignore when typing): Space play/pause, ←/→ ∓1 s (Shift ∓ one TRIBE step), `[` / `]` previous/next shot.
- Dev-only overlay `?debug=1`: shows `t`, timestep index + `[start,end)`, clamp flag, shot id. Used by gate G2.

### 1.5 Backend gaps and how we close them (plan both)
The backend has no vertex-array endpoint, no job list, no mesh asset. Tasks B1 and B2 add them. The frontend codes to these contracts exactly.

**`GET /jobs`** returns a JSON array sorted by analysis.json mtime, newest first: `{job_id, status, neural_status, is_demo_precomputed, duration_s, shots}`. It powers "Reopen" and the sample button (sample = newest job with `is_demo_precomputed=true` and `neural_status=completed`). Luffy sets `is_demo_precomputed` on the genuine demo job by editing its analysis.json (data, not code).

**`GET /jobs/{id}/neural/vertices`** returns the raw `predictions.npz` array as `application/octet-stream`: float32, little-endian, C-order, shape `(T, 20484)`. No quantisation, no processing. Headers: `X-Timesteps`, `X-Vertices`, `X-Dtype: float32-le`, `Content-Length`, with CORS `expose_headers` for the three X headers. 404 with a reason unless `neural.status == "completed"`. Size: 52 s ≈ 4.3 MB; the 300 s cap ≈ 49 MB. Acceptable on localhost. Timestep `i` row = `data[i*20484 : (i+1)*20484]`, aligned with `analysis.neural.timesteps[i]`.

**Video Range requests.** Seeking needs HTTP 206 on `/jobs/{id}/video`. B1 verifies it with `curl -r` and fixes it if missing.

**Mesh asset (B2).** One-off Python script `scripts/export_fsaverage5_mesh.py` using nilearn's bundled `fsaverage5` (inflated surface, no download). Output in `frontend/public/mesh/`:
- `fsaverage5_inflated.bin`: positions float32 `[20484×3]`, then faces uint16 `[40960×3]`. Left hemisphere vertices 0–10241, right 10242–20483, right-hemisphere face indices offset by 10242. Hemispheres are translated ±X so they do not overlap.
- `fsaverage5_inflated.json`: `{vertices:20484, faces:40960, lh_count:10242, rh_count:10242, positions_offset:0, faces_offset:245808, source:"nilearn fsaverage5 inflated", translate_x:...}`.
- nilearn is installed in a throwaway venv, never added to `backend/requirements*.txt`.

**Vertex-order assumption.** TRIBE v2 output vertex order is taken to be left hemisphere then right hemisphere (fsaverage5 convention). Luffy confirms this from the tribev2 source and records it in `docs/MESH_MAPPING.md` (gate G3). Matching vertex count (20484) is necessary but is not proof of order. The report and the viewer state the assumption.

### 1.6 Cortical visualization
- **Component** `BrainViewer`: R3F `<Canvas frameloop="demand">`, one `BufferGeometry` built from the mesh asset (positions, uint16 index, normals computed client-side), `MeshStandardMaterial` with `vertexColors`, one ambient plus one directional light. The default base is neutral grey. Do not invent sulcal shading. OrbitControls with damping, zoom limits, **no auto-rotate**. View presets: Left, Right, Top, Front.
- **Frame update.** When the playhead's timestep index changes (not on every video frame), call `fillColors(data, index, scale, colorAttr)`, set `needsUpdate`, then `invalidate()`. About 20k vertices per change is trivial.
- **Colour scale.** Diverging, symmetric about 0, fixed for the whole video: `limit = percentile98(|value|)` over all timesteps (a stated deterministic subsample stride is allowed for speed). A per-frame rescale is forbidden: it would make quiet moments look as strong as loud ones. Palette: blue-grey for negative, neutral surface colour at 0, amber for positive (§1.9). Anchored (ties to tokens): `#3F6E8C` → `#2A3035` → `#E8A33D`.
- **Legend**, always visible: colour bar with numeric `−limit … 0 … +limit`, unit text "model output units as returned by TRIBE v2 (not calibrated BOLD %)", scale rule text, current timestep index and `[start_s, end_s)`, clamp note when applicable.
- **Always-on label** (from `copy.ts`): "Predicted fMRI response (TRIBE v2, average-subject fsaverage5 surface). Not a live scan of any person."
- **Optional (should-have)**: hover readout "hemisphere, vertex index, value". No anatomical or functional names.
- **Snapshots for the report**: `BrainSnapshot({index, view, size})` renders one frame and outputs an `<img>` data URL, so printing is reliable. A maximum of 6 per page, and never more than one WebGL context per snapshot after render completes (dispose the renderer).
- **Honest fallback ladder (never fake data):**
  - **A** mesh and vertices valid and WebGL OK → 3D surface.
  - **B** vertices valid but mesh failed or WebGL unavailable or context lost → `VertexStrip`: a canvas strip of the current timestep, 20484 values in vertex-index order (lh then rh), binned to 512 columns. It is labelled "Vertex-index order, not anatomical". A banner states why 3D is unavailable.
  - **C** `neural.status` is `unavailable|failed`, or vertices 404, or shape mismatch → `EmptyState` with the exact reason from the API or contract. The graph shows signal if it exists, otherwise its own empty state. Shots, video and recommendations stay fully usable.

### 1.7 Timeline and graph (`Timeline`)
- One SVG, one `xScale(t) = padL + t / duration * plotW`, domain `[0, video.duration_s]`. Rows from top: shot strip, neural graph, recommendation markers; the playhead line spans all rows.
- Shot strip: `shots[i].start_s…end_s` verbatim, alternating surface tones, the current shot outlined with the accent, a click seeks to `start_s`.
- Graph: a step/line series of the selected `signal.series` field (default `mean_abs_response`; selector offers the 4 documented fields). x = `series[i].start_s`. Y axis shows the field name and "model units". `mean_response` is signed, so draw a zero line for it. A dot marks the timestep currently driving the brain view. A hover tooltip shows `t`, the timestep index and the value. A click/drag scrubs (`seekTo`).
- Recommendation markers at `start_time`, with the range `start_time…end_time` as a thin bar; a click seeks and focuses the card.
- Persistent note under the graph from `copy.ts`, chosen by `neural.offset_applied_by`:
  - `none-verified`: "Hemodynamic offset (~5 s) handling not verified for this run. Graph x is the segment start returned by the model. Do not read a response as caused by the shot shown at the same instant."
  - `model` / `cutwise`: state which side applied it and that it is applied once.
- No `signal` → the graph row shows an EmptyState; the shot strip and markers still render.
- Edges: time < first start or ≥ last end → use the first/last timestep and set `clamped: "start"|"end"`; every consumer shows the clamp note. Mapping rule is exactly contract timing rules: the timestep whose `[start,end)` contains `t`, else nearest, else clamp.

### 1.8 Component interfaces (stubs created by F1; later tasks overwrite only their own stub)
All workspace and view components take **no props** and read `useJob()` / `usePlayhead()`, except where listed.

| Export | File | Notes |
|---|---|---|
| `VideoPanel()` | components/workspace/VideoPanel.tsx | registers the video element, controls, metadata, current time |
| `BrainViewer()` | components/workspace/BrainViewer.tsx | tiers A/B/C (§1.6) |
| `BrainSnapshot({index, view, size})` | same file | for report |
| `Timeline()` | components/workspace/Timeline.tsx | §1.7 |
| `MomentPanel()` | components/workspace/MomentPanel.tsx | shot, signal stats, evidence, recs, limitations at `t` |
| `RecommendationCard({rec, index, onOpen?})` | components/shared/RecommendationCard.tsx | used by MomentPanel and ExperimentsView |
| `ShotsView()` `ExperimentsView()` `ReportView()` `ProgressView()` `UploadPanel()` `JobList()` | per layout above | |

`lib/timeline.ts` exports: `shotAt(shots, t)`, `timestepAt(timesteps, t) → {index, clamped: null|"start"|"end"}`, `recsAt(recs, t)`, `fmtTime(s)`, `xScale`. `lib/api.ts` exports: `API_BASE`, `listJobs`, `getJobStatus`, `getAnalysis`, `getSignal` (returns `null` on 404), `getRecommendations`, `getVertices` (returns `{data: Float32Array, timesteps, vertices}`), `uploadVideo`, `videoUrl`, `keyframeUrl`, and `ApiError{status, message}`.

### 1.9 Design tokens (CSS variables in `globals.css`, mirrored in Tailwind theme)
| Token | Value | Use |
|---|---|---|
| `--bg` | `#101214` | app background |
| `--surface-1` | `#191D20` | panels |
| `--surface-2` | `#202529` | raised / inputs / strips |
| `--border` | `#2A3035` | 1px borders |
| `--text` | `#F2EDE4` | warm white primary |
| `--text-muted` | `#8E969C` | secondary |
| `--accent` | `#E8A33D` | selected, playhead marker, rec markers (restrained amber) |
| `--accent-dim` | `#E8A33D33` | selected fills |
| `--neg` | `#3F6E8C` | negative end of colour scale |
| `--danger` | `#D96C5B` | errors |
| `--ok` | `#7FB08A` | completed state |
| `--radius` | `3px` | all containers; no pill buttons |
Type: Inter 13px base, 12px secondary, 11px captions; JetBrains Mono with `tabular-nums` for all times and values. 4px spacing grid. Avoid: purple, gradients, glows, glassmorphism, stock brain art, oversized empty cards, animated fake activity.

Layout (≥1024px): CSS grid. Row 1 is three panels: left Video (≈28%), centre Brain (≈44%), right Moment (≈28%). Row 2 is the full-width Timeline (≈220px). Below 1024px: single column in the order Video, Timeline, Brain, Moment. Everything must work at 390px.

### 1.10 Honesty rules in the UI (spec §3, enforced by `check-copy`)
- Wording: "predicted neural response" / "predicted fMRI response". Never "brain activity" of a person, never scores.
- Banned anywhere in `src/` outside `lib/copy.ts` and data rendered from the API: `attention`, `emotion`, `boredom`, `engagement`, `retention`, `viral`, `score`, `reads`, `mind`, `live brain`, `brain activity`, `guarantee`. `copy.ts` may contain them only inside explicit negations ("not a measure of…").
- Three evidence classes carry fixed badges everywhere: **Observed in video** (visual_evidence, shot_evidence), **Model output** (neural_signal_evidence, signal stats), **AI hypothesis** (possible_interpretation, suggested_edit).
- Every recommendation card shows: start–end timestamp (clickable), confidence, limitations, and the fixed line "Experiment: requires viewer testing. Not evidence of a viewer response."
- `analysis.limitations[]` is shown verbatim in the Moment panel footer and the report.
- Demo/precomputed jobs (`video.is_demo_precomputed`) show a persistent "Precomputed sample analysis" badge in the top nav and the report.
- Shot `source` is shown ("rea-video" vs "ffmpeg-fallback"); the production label is shown as rea-video's label with `label_confidence`, or "no label".
- Licence line in the report and footer: TRIBE v2 (Meta, CC BY-NC 4.0). Non-commercial; not commercially cleared.

---

## 2. Task breakdown

Legend: **agy-F** Antigravity Gemini flash/low, **agy-P** Gemini pro/high (only F3), **H** Kiro Haiku 5.5. One owner per file; no task edits a file outside its list. `package.json` and the lockfile belong to F1, which installs every dependency up front. H7 may append `@playwright/test` only when no other task is in flight. Luffy owns WORKBOARD.md, `docs/`, `contract/`, `data/`.

| ID | Task | Who | Files owned | Depends on |
|---|---|---|---|---|
| B1 | Backend: `GET /jobs`, `GET /jobs/{id}/neural/vertices`, Range check, tests | H | `backend/app.py`, `backend/core.py` (additions only), `tests/test_neural_endpoints.py` | none |
| F1 | Scaffold, tokens, lib layer, JobProvider, routes, workspace layout, stubs, unit tests | agy-F | `frontend/**` except files owned below | none |
| B2 | fsaverage5 mesh export script + asset + validation test | H | `scripts/export_fsaverage5_mesh.py`, `frontend/public/mesh/*`, `tests/test_mesh_asset.py` | F1 merged (folder exists) |
| F2 | Timeline (SVG graph, shot strip, rec markers, scrub) | agy-F | `components/workspace/Timeline.tsx` | F1 |
| F3 | BrainViewer, BrainSnapshot, VertexStrip, mesh+colormap libs | agy-P | `components/workspace/BrainViewer.tsx`, `components/workspace/VertexStrip.tsx`, `lib/mesh.ts`, `lib/colormap.ts`, `lib/colormap.test.ts` | F1, B1, B2 |
| H1 | VideoPanel | H | `components/workspace/VideoPanel.tsx` | F1 |
| H2 | MomentPanel, RecommendationCard, EvidenceList, badges | H | `components/workspace/MomentPanel.tsx`, `components/shared/*` | F1 |
| H3 | Home, UploadPanel, JobList, ProgressView | H | `app/page.tsx`, `components/home/*`, `components/progress/*` | F1, B1 |
| H4 | Shots view | H | `components/shots/ShotsView.tsx` | F1 |
| H5 | Experiments view | H | `components/experiments/ExperimentsView.tsx` | H2 |
| H6 | Report page (print/PDF) | H | `components/report/ReportView.tsx`, `app/jobs/[id]/report/print.css` | F2, F3, H2 |
| H7 | check-copy script + optional Playwright smoke | H | `frontend/scripts/check-copy.mjs`, `frontend/e2e/*` | all UI tasks |

**Order.** Phase 0, in parallel: B1 (Kiro) and F1 (agy). Phase 1 (after F1 is pushed), in parallel: B2, H1, H2, H3, H4 (Kiro, one at a time to save credits, any order) while agy runs F2. Then agy runs F3 (needs B1+B2). Then H5, H6, H7. Luffy runs the gates after each merge. Critical path: F1 → F2 → F3 → integration (G4/G5). The demo-critical tasks are F1, F2, H1, H2, F3. H6 is next. H4, H5 and H7 are cuttable.

**Dev data.** No local job has TRIBE output yet. Luffy creates the dev job by uploading the Sintel trailer and importing the genuine proof run (Drive `CUTWISE/tribe-proof/predictions.npz`; needs segments, which Luffy confirms exist or regenerates). Until then, F1/F2/H* develop against the two existing local jobs (shots + `neural: unavailable`, which also exercises tier C). F3 must not start before the dev job exists.

---

## 3. Task prompts (ready to paste)

### 3.0 COMMON preamble (paste at the top of every prompt)
```
Project: CUTWISE, VAYUTHON 2026 hackathon, demo-first. Follow AGENTS.md. git pull before editing. Small commits, push when done. Never commit secrets/.env. Edit ONLY the files listed under "Files owned". If you need a change elsewhere, stop and report it. Do not add dependencies (package.json is owned by F1).
Read first: docs/FRONTEND_PLAN.md §1 (architecture) and the ANALYSIS_CONTRACT.md. Do not read the rest of the repo.
Scientific honesty (spec §3), binding on every string you write: TRIBE v2 predicts fMRI response patterns for an average subject on the fsaverage5 mesh. Say "predicted neural response" or "predicted fMRI response". It is NOT live brain activity, NOT a scan of any person, NOT emotion/attention/boredom/interest/retention detection. A rise or fall in the signal proves nothing about viewer attention. No scores, no guaranteed improvements. Keep measured model output, observed video evidence and AI hypotheses visibly separate. Never invent signal values, shot descriptions, timestamps or confidence. Never fall back to mock data at runtime: show an explicit empty/unavailable state with the real reason. Put any new science/limitation wording in lib/copy.ts via the existing pattern instead of inline strings (if copy.ts is not yours, import existing keys and report missing ones).
Design tokens: bg #101214, surface-1 #191D20, surface-2 #202529, border #2A3035, text #F2EDE4, muted #8E969C, accent amber #E8A33D (selected/markers only), danger #D96C5B, ok #7FB08A, radius 3px. Inter 13px, JetBrains Mono tabular-nums for times/values. Use the CSS variables/Tailwind theme from globals.css, no hard-coded hex in components. No purple, gradients, glows, glassmorphism, stock brain art, oversized cards, fake animation.
Report format when done: files changed, commands run with real output, label (untested/tested/user-verified), known gaps. A builder's "done" is not proof; Luffy verifies.
```

### B1. Backend endpoints (Haiku)
```
[COMMON]
Objective: Add the two endpoints the frontend needs and confirm video Range support.
Files owned: backend/app.py, backend/core.py (additions only, do not change existing behaviour), tests/test_neural_endpoints.py.
Constraints:
- GET /jobs -> JSON array, newest first by analysis.json mtime, items {job_id, status, neural_status, is_demo_precomputed, duration_s, shots}. Skip directories without a readable analysis.json (do not crash). Use existing core helpers; job ids are validated like elsewhere.
- GET /jobs/{id}/neural/vertices -> read tribe/predictions.npz (find the array key used by core.import_tribe), return the raw float32 little-endian C-order bytes of shape (T,20484) with media_type application/octet-stream and headers X-Timesteps, X-Vertices, X-Dtype: float32-le, Content-Length. Do not quantise or modify values. 404 with a plain reason unless neural.status == "completed". Cast with astype("<f4") only if dtype differs.
- Add expose_headers=["X-Timesteps","X-Vertices","X-Dtype","Content-Length"] to the existing CORSMiddleware. Keep allow_origins unchanged.
- Verify GET /jobs/{id}/video honours "Range: bytes=0-99" with 206. If not, make it do so (Starlette FileResponse range support or a minimal handler).
- No new dependencies. No fabricated data in tests: build a small synthetic npz inside the test using CUTWISE_DATA_DIR=tmp and the existing import path.
Done when: both endpoints work; existing 11 tests still pass; new tests cover: list ordering + skipping bad dirs, vertices byte length == T*20484*4 and round-trips exactly against the npz, 404 when neural unavailable, Range 206.
Verify: backend/.venv/bin/python -m pytest tests/ -v   (paste full output)
        curl -sI http://127.0.0.1:8000/jobs/<id>/neural/vertices  (headers) and curl -s -o /dev/null -w "%{http_code}" -r 0-99 http://127.0.0.1:8000/jobs/<id>/video
```

### F1. Scaffold, lib layer, workspace layout (agy, flash/low)
```
[COMMON]
Objective: Create frontend/ and everything other tasks build on. After this task all components exist (stubs where owned by later tasks), the workspace page lays them out, and time/data plumbing works against the real backend.
Files owned: everything under frontend/ EXCEPT: components/workspace/{Timeline,BrainViewer,VertexStrip,VideoPanel,MomentPanel}.tsx (you create minimal stubs with the exact exports from plan §1.8 and hand ownership over), components/shared/*, components/home/*, components/progress/*, components/shots/*, components/experiments/*, components/report/*, app/page.tsx, lib/mesh.ts, lib/colormap.ts, scripts/check-copy.mjs, public/mesh/* (stub the same way, each stub renders a labelled placeholder box "stub: <name>"; stubs must not contain fake data).
Do:
1. npx create-next-app@15 frontend (TypeScript, Tailwind, App Router, src dir, no Turbopack flag issues, npm). Install: three @react-three/fiber@9 @react-three/drei @types/three vitest. Scripts: dev (port 3000), build, start, lint, test (vitest run), check:copy ("node scripts/check-copy.mjs").
2. globals.css tokens + Tailwind theme per plan §1.9; fonts via next/font.
3. lib/types.ts (contract v1 incl. signal_summary and recommendation schema), lib/api.ts, lib/timeline.ts, lib/playback.ts, lib/job-context.tsx, lib/copy.ts exactly per plan §1.3, §1.4, §1.8. copy.ts holds: the always-on brain label, the offset notes (all 3 variants), the experiment line, the licence line, the "not a live scan" line, the vertex-order assumption line, the fallback reason templates.
4. Routes per plan §1.2. jobs/[id]/layout.tsx: JobProvider, top nav (Workspace | Shots | Experiments | Report), job id, "Precomputed sample analysis" badge when video.is_demo_precomputed, neural status badge. jobs/[id]/page.tsx: if status is not completed -> ProgressView (stub OK) ; else workspace grid per plan §1.9 layout with VideoPanel, BrainViewer, Timeline, MomentPanel. Responsive down to 390px. ?t= deep link and keyboard shortcuts per §1.4. ?debug=1 overlay per §1.4.
5. Missing/404/network states: full-page ErrorState with the real message. Never render fixtures at runtime.
6. Unit tests (vitest, node env) for lib/timeline.ts using fixtures/example_analysis.json plus synthetic timesteps: t=0, mid, exact boundary (end exclusive), t >= last end (clamp "end"), t before first start (clamp "start"), non-uniform steps, empty timesteps; shotAt at boundaries; xScale endpoints.
Constraints: no Recharts, no shadcn, no state library. Time never in React context. API errors must surface status+message. Strict TS, no `any`.
Done when: npm run build, npm run lint, npm test pass; with backend running (python venv per backend/README.md) on a local job, /jobs/<id> renders the 3-panel layout with stubs, top nav, correct badges; ?debug=1 shows timestep/shot values changing as ArrowRight is pressed (with a loaded video).
Verify: cd frontend && npm run build && npm run lint && npm test   (paste output); screenshots at 390px and 1280px of /jobs/<id> (verify-ui skill).
```

### F2. Timeline (agy, flash/low)
```
[COMMON]
Objective: Implement Timeline per plan §1.7 as one SVG with a single xScale.
Files owned: frontend/src/components/workspace/Timeline.tsx (and a Timeline.test.ts only if you need pure helpers; put helpers in this file's folder).
Constraints:
- Rows: shot strip, neural graph, recommendation markers; playhead spans all rows; domain [0, video.duration_s]; use lib/timeline.xScale for every x.
- Graph series selector (4 documented fields, default mean_abs_response), zero line for mean_response, dot on the timestep driving the brain, hover tooltip (t, timestep index, value), click and drag scrub -> seekTo (pointer events, touch works at 390px).
- Shot strip shows shots verbatim, current shot outlined with accent, click seeks to start_s. Recommendation markers + range bars, click seeks.
- Offset note from copy.ts based on neural.offset_applied_by, always visible when a graph is drawn. No signal -> EmptyState in the graph row only.
- Subscribe with usePlayhead; the playhead line must not rerender the whole component tree (use a small child component or direct attribute updates).
- Responsive: usable at 390px width (graph scrolls horizontally or compresses; no overlapping labels). Accessible: role="slider" semantics on the scrub area with arrow-key support is not required (global shortcuts exist).
- No decorative data. Axis labels "s" and "<field> (model units)".
Done when: with a real job, markers/shots/graph align at their boundaries (gate G2: x of shot start == x of the same time on the graph), scrubbing moves the video and the debug overlay, and the no-signal job renders shots with an explicit empty graph state.
Verify: npm run build && npm run lint && npm test; verify-ui screenshots at 390px and 1280px on (a) a job with neural unavailable and (b) the dev job with signal when available.
```

### F3. BrainViewer (agy, pro/high)
```
[COMMON]
Objective: Implement the cortical visualization per plan §1.5 and §1.6, with the full fallback ladder, driven only by real vertex data.
Files owned: frontend/src/components/workspace/BrainViewer.tsx, frontend/src/components/workspace/VertexStrip.tsx, frontend/src/lib/mesh.ts, frontend/src/lib/colormap.ts, frontend/src/lib/colormap.test.ts.
Prereqs: B1 (vertices endpoint) and B2 (mesh asset in public/mesh) are merged; dev job with real TRIBE output exists.
Do:
1. lib/mesh.ts: load fsaverage5_inflated.json + .bin, validate (vertices === 20484, faces counts, byteLength matches offsets, all face indices < 20484, lh/rh split 10242). Any failure -> typed error with the reason.
2. lib/colormap.ts: computeScale(data) -> {limit, method:string} (p98 of |value| over the whole array, stride-sampling allowed and stated in method), colour LUT (256 steps) over the palette #3F6E8C -> #2A3035 -> #E8A33D, fillColors(data, timestepIndex, scale, outFloat32[20484*3]) with clamping at ±limit. Pure and unit-tested: exact colour for known values (0 -> neutral, +limit -> amber, -limit -> blue-grey, beyond limit clamps), correct row offset (timestep i, vertex v reads data[i*20484+v]), NaN -> explicit neutral and counted.
3. BrainViewer: tier A/B/C ladder exactly per §1.6, always-on label, legend (colour bar, numeric ticks, units text, scale method text, timestep index and [start,end), clamp note, vertex-order assumption line), view presets Left/Right/Top/Front, OrbitControls without auto-rotate, frameloop="demand", colours updated only when the timestep index changes, WebGL context-lost handling -> tier B. Hover readout (hemisphere, vertex index, value) if time permits, no anatomical names.
4. BrainSnapshot({index, view, size}): single-frame render to an <img> data URL, then dispose the renderer (report uses up to 6).
5. VertexStrip: 512-bin canvas strip in vertex-index order with the "not anatomical" label.
Constraints: no fake animation, no idle rotation, no invented labels, no per-frame rescaling of the colour scale. Do not smooth, interpolate across time, or modify the data. Loading uses useVertices() from job-context only.
Done when: with the dev job, the surface visibly changes as the video plays/scrubs; a unit test proves vertex v at timestep i uses data[i*20484+v]; unplugging the mesh file (rename) triggers tier B with a banner; neural unavailable job shows tier C with the real reason; legend text is present at 390px and 1280px; no console errors.
Verify: npm test (colormap tests green, paste output); npm run build; verify-ui screenshots at 390px/1280px for tiers A, B, C; confirm GPU idle when not interacting (no continuous render loop).
```

### H1. VideoPanel (Haiku)
```
[COMMON]
Objective: Implement VideoPanel: the clock source and playback UI.
Files owned: frontend/src/components/workspace/VideoPanel.tsx.
Constraints:
- <video src={videoUrl(jobId)} preload="metadata" playsInline>, register with playback.registerVideo on mount/unmount. Controls: play/pause, ±1 s, current time / duration (mono, tabular), playback rate 0.5/1/1.5, mute. Own the native controls: do not use `controls` attribute.
- Metadata block from analysis.video: resolution, fps, duration, has_audio (explicit "no audio track" note), is_demo_precomputed label.
- Video load error -> EmptyState with the HTTP status; never a blank box. If has_audio is false state that TRIBE audio modality input is absent.
- Use only playback.ts API (seekTo, setPlaying, usePlayhead). Do not keep a separate time state.
Done when: video plays and seeks (needs Range, verify), time readout matches the debug overlay, shortcuts from the workspace still work, layout holds at 390px.
Verify: npm run build && npm run lint; screenshot at 390px and 1280px; paste output.
```

### H2. MomentPanel, RecommendationCard, shared components (Haiku)
```
[COMMON]
Objective: Implement the right-hand "Selected moment" panel and the reusable evidence UI.
Files owned: frontend/src/components/workspace/MomentPanel.tsx, frontend/src/components/shared/* (Badge, EvidenceList, RecommendationCard, Stat, EmptyState, ScienceNote).
Constraints:
- MomentPanel reads usePlayhead time -> shotAt, timestepAt, recsAt. Sections: Time (fmtTime, timestep index and [start,end), clamp note), Shot (keyframe via keyframeUrl, id, start-end, production_label with label_confidence or "no label", source badge rea-video / ffmpeg-fallback), Signal summary (the 4 documented fields for this timestep with "model output" badge and unit text; if no signal -> EmptyState with reason), Recommendations overlapping t (RecommendationCard), Limitations footer (analysis.limitations verbatim + licence line from copy.ts).
- RecommendationCard({rec, index, onOpen?}): start–end (clickable -> seekTo(start_time)), observation, three evidence groups with badges (Observed in video: visual_evidence+shot_evidence, Model output: neural_signal_evidence), possible_interpretation under "AI hypothesis", suggested_edit under "Experiment", confidence, limitations list, fixed experiment line from copy.ts. Render API text as plain text (no dangerouslySetInnerHTML).
- Keyframe load failure -> show "keyframe unavailable", do not hide the shot.
- Compact, 12-13px, dense but legible, no nested cards, radius 3px.
Done when: moving the playhead updates every section; a job without recommendations shows "No recommendations generated" (not an error); a job with the synthetic recs from fixtures renders all fields (use a unit-free manual check via recommendations endpoint POST on a local job, with real timestamps/evidence IDs).
Verify: npm run build && npm run lint; screenshots at 390px/1280px; paste output.
```

### H3. Home, upload, progress (Haiku)
```
[COMMON]
Objective: Implement the entry flow and the analysis progress screen.
Files owned: frontend/src/app/page.tsx, frontend/src/components/home/*, frontend/src/components/progress/*.
Constraints:
- Home: product one-liner (from copy.ts wording, no scores), UploadPanel (file input + drag/drop; client checks extension in .mp4 .mov .mkv .webm .avi .m4v and size <= 200 MB for fast feedback only; the backend response is authoritative and its message is shown verbatim), "Open sample" (newest job from listJobs with is_demo_precomputed and neural_status completed; if none, the button is disabled with the reason "No precomputed sample available"), JobList (reopen any job: id, status, neural status, duration, shots, precomputed badge).
- Upload: POST /jobs -> redirect to /jobs/{job_id}. Show upload errors (422 message) inline.
- ProgressView: render the 9 contract states in order with the real current one highlighted and finished ones ticked; no percentage, no fake ETA; stage_errors shown verbatim with stage name; failed -> prominent failure state with the error and a back link. Poll behaviour already lives in job-context (do not poll here). Note that TRIBE inference is a separate Colab import, so completed + neural unavailable is a normal end state: state that plainly.
Done when: upload of samples/dual_role.mp4 walks the real stages and lands in the workspace; a bad extension shows the backend/inline error; reopening a job works; 390px layout fine.
Verify: npm run build && npm run lint; screenshot walkthrough at 390px/1280px; paste output.
```

### H4. Shots view (Haiku)
```
[COMMON]
Objective: Implement the shot breakdown page.
Files owned: frontend/src/components/shots/ShotsView.tsx.
Constraints: table/grid of analysis.shots verbatim: index, id, start-end, duration, keyframe (keyframeUrl, lazy), production_label + label_confidence (or "no label"), source badge. Row click -> /jobs/{id}?t=<start_s>. Header states whether shots come from rea-video or ffmpeg-fallback (and the stage_errors entry if fallback). Highlight the shot at the current playhead only if the playhead has a value (it does not on this page: omit highlighting). If neural signal exists, optionally show per-shot mean of mean_abs_response computed over timesteps whose start_s falls inside the shot, labelled "mean of segment summary values in this shot (model units)"; skip a shot with no timestep rather than inventing a value. Do not rank shots or call any shot "best/worst".
Done when: counts match analysis.shots.length (10 for local jobs); keyframes load; 390px layout is a stacked list.
Verify: npm run build && npm run lint; screenshots; paste output.
```

### H5. Experiments view (Haiku)
```
[COMMON]
Objective: Implement the editing experiments page.
Files owned: frontend/src/components/experiments/ExperimentsView.tsx.
Constraints: list recommendations (from useJob) as RecommendationCard (H2), sorted by start_time, each with "Open at timestamp" -> /jobs/{id}?t=<start_time>. Empty list -> "No recommendations generated for this job" plus, when stage_errors mention recommendations, show them. Page header carries the experiment framing line from copy.ts. Do not add filters, scores, or ranking.
Done when: renders recs from a local job after POST /recommendations, empty state otherwise, links seek the workspace correctly.
Verify: npm run build && npm run lint; screenshots; paste output.
```

### H6. Report (Haiku)
```
[COMMON]
Objective: Implement the exportable report page (browser print to PDF).
Files owned: frontend/src/components/report/ReportView.tsx, frontend/src/app/jobs/[id]/report/print.css (import it from ReportView).
Prereqs: F2 (Timeline helpers), F3 (BrainSnapshot), H2 (RecommendationCard) merged.
Constraints:
- Sections in order (spec Stage 7): header with job id, generated-at time and the precomputed badge if set; video metadata; analysis status + model/runtime metadata from analysis.neural (model, licence, modalities, mesh, vertices, offset fields); shot-by-shot table with keyframes; static neural graph (reuse Timeline's SVG helpers; the 4 series options not needed, default series only, plus the offset note); cortical snapshots (BrainSnapshot, left view, at each recommendation start_time's timestep, max 5, caption "timestep i, [start,end), predicted fMRI response"; none if no recs, and a plain note if tier A is unavailable); experiments (RecommendationCard static); methodology and timing alignment (signal.method + parameters verbatim, timing rules, vertex-order assumption, offset status); limitations (analysis.limitations verbatim + copy.ts science limits); licence attribution (Meta TRIBE v2, CC BY-NC 4.0, non-commercial).
- "Print / Save as PDF" button calls window.print(); print.css: white-on-dark inversion is NOT allowed, use a print-friendly light theme only inside @media print, hide nav and buttons, avoid page breaks inside cards and tables.
- Missing sections degrade to explicit "not available: <reason>", never omitted silently.
Done when: the page renders for the dev job and for a neural-unavailable job; browser print preview is clean at A4; no clipped canvases/images.
Verify: npm run build && npm run lint; screenshot of screen view at 1280px and a PDF export (page count + the file saved under /tmp, not committed); paste output.
```

### H7. Copy gate + smoke (Haiku)
```
[COMMON]
Objective: Add the honesty scanner and an optional smoke test.
Files owned: frontend/scripts/check-copy.mjs, frontend/e2e/* (optional).
Constraints:
- check-copy.mjs: scan frontend/src/**/*.{ts,tsx,css} (excluding lib/copy.ts and *.test.ts and fixtures) for case-insensitive banned words: attention, emotion, boredom, engagement, retention, viral, score, reads?, mind, "live brain", "brain activity", guarantee. Print file:line for hits, exit 1 on any hit. Also assert lib/copy.ts contains the exact required keys (brain label, offset notes x3, experiment line, licence line, vertex-order line). Provide an allowlist array at the top of the file with a comment requirement for each entry.
- e2e (only if time): Playwright smoke using the webapp-testing skill: open /, open a local job, assert three panels + timeline exist, press ArrowRight and assert the debug overlay time increases, assert the brain label text is visible. Add @playwright/test as a devDependency only if no other task is in flight; otherwise skip e2e and say so.
Done when: npm run check:copy passes on main; introducing a banned word in a component makes it fail (show both outputs).
Verify: cd frontend && npm run check:copy (paste pass and a deliberate-fail output, then revert).
```

---

## 4. Risks and mitigations

| Risk | Mitigation |
|---|---|
| No local TRIBE job yet; F3 can't be verified | Luffy builds the dev job from the Sintel proof run first. F3 does not start without it. The honest tier C covers everything until then. |
| Vertex order assumption (lh then rh) wrong | Plan documents it as an assumption; Luffy checks the tribev2 source and writes `docs/MESH_MAPPING.md`; the viewer and report state it. Hemisphere-split test in G3. |
| Hemodynamic offset ambiguity | UI note keyed by `offset_applied_by`; never shift data in the browser; the report states the status. |
| Graph/shot/rec misalignment | One SVG, one xScale; unit tests for time mapping; G2 boundary checks via `?debug=1`. |
| WebGL context loss / low GPU / headless screenshot | `frameloop="demand"`; context-lost handler -> tier B; Luffy captures screenshots on the demo laptop (RTX 4050). |
| 49 MB vertex payload for a 300 s video | Fine on localhost. If slow, the fix is a backend change (float16 or quantised variant) decided by Luffy, not a frontend workaround. The demo video is ≈52 s. |
| Video seek broken (no 206) | B1 verifies Range; G0 curl check. |
| Port 3000 taken, CORS fails | Fixed port 3000; `npm run dev -- -p 3000`; report the conflict instead of changing CORS. |
| Fonts need network on first build | Build once online; `next start` serves self-hosted fonts offline (G8). |
| Banned/misleading wording slips into UI | All science copy in `copy.ts`; `check:copy` gate; Luffy greps rendered pages. |
| Overlapping edits | Ownership table in §2, F1 stubs, WORKBOARD rows per task, `git pull` first. |
| Haiku/agy invent data to look complete | COMMON preamble; G7 failure-state checks; Luffy rejects any fixture import outside tests (`grep -r fixtures frontend/src`). |
| Scope creep (landing page polish, extra charts, hover extras) | Cut order: H7 e2e, H5, H4, hover readout, then Report snapshots. Never cut: F1, F2, H1, H2, F3, honesty copy. |
| Credits | agy-P only for F3; Haiku for everything bounded; Sonnet only for architecture verdicts (F3 diff, copy.ts, B1 file serving). |

## 5. Verification gates (Luffy runs; builder "done" is never proof)

| Gate | After | Check | Pass criterion |
|---|---|---|---|
| G0 | B1 | `pytest tests/ -v`; `curl -sI .../neural/vertices`; `curl -r 0-99 .../video` | all tests pass; vertices `Content-Length == T*20484*4`; headers present; video returns 206 |
| G1 | F1 | `npm run build && npm run lint && npm test` | all green; layout renders with real backend; no fixtures imported outside tests |
| G2 | F1+F2+H1 | `?debug=1`, scrub to 0 s, mid, last timestep end, last shot boundary | shot id, timestep `[start,end)` and clamp flag match `analysis.json` by hand; graph playhead x equals shot-strip x for the same t; video seek lands within one frame |
| G3 | B2 | run the script in a throwaway venv; `pytest tests/test_mesh_asset.py`; read tribev2 source | 20484 vertices, 40960 faces, max index < 20484, lh/rh centroid x have opposite signs; `docs/MESH_MAPPING.md` records the order evidence and its limits |
| G4 | F3 | colormap unit tests; dev job screenshots | row-offset test proves `data[i*20484+v]`; colours change with time; legend numbers = computed limit; tiers B and C reachable and honest; pixel colour of a known vertex = LUT(value) |
| G5 | H1–H3 | verify-ui at 390px and 1280px on the dev job and a neural-unavailable job | no overflow/overlap, console clean, keyboard shortcuts work, badges correct |
| G6 | H7 + all | `npm run check:copy`; grep rendered text of every route for banned words | zero hits; every recommendation shows timestamp, evidence classes, limitations, experiment line |
| G7 | all | failure states: backend stopped, bogus job id, video 404, vertices 404, shape mismatch (use a tampered local test job), empty recommendations, rea-video fallback job | each shows an explicit reason; no mock data; the rest of the workspace still works |
| G8 | demo prep | `next build && next start`, no internet, run the §10 demo path on the RTX 4050 laptop; export the report PDF | all 13 demo steps work offline from the precomputed job, labelled "Precomputed sample analysis"; PDF is clean |

Final label rule: a task is `tested` only with command output shown; `user-verified` only after Satish sees it run.
