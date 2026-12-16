# WORKBOARD

| Task | Owner | Files | Status |
|------|-------|-------|--------|
| TRIBE proof (Step 2) | Luffy+Colab | docs/TRIBE_PROOF.md | done, artifacts in Drive CUTWISE/tribe-proof |
| rea-video proof (Step 3) | Luffy | docs/REA_VIDEO_PROOF.md | done, 10 shots |
| Analysis contract (Step 4) | Luffy | docs/ANALYSIS_CONTRACT.md, contract/ | done |
| Backend (Step 5) | Luffy subagent | backend/, tests/ | done, 11 tests + E2E smoke |
| Team plan + skills install | Luffy | docs/TEAM_PLAN.md, .kiro/skills, .agents/skills | done |
| Sonnet architecture pass + prompts | Kiro Sonnet 5.5 | docs/FRONTEND_PLAN.md | done, 380 lines |
| B1 backend endpoints | Kiro Haiku 5.5 | backend/app.py, backend/core.py, tests/test_neural_endpoints.py | dispatched |
| F1 frontend scaffold | agy flash/low | frontend/** (stubs for later owners) | dispatched |
| Frontend workspace (Step 6) | agy (Gemini) + Haiku | frontend/ | pending Sonnet plan |
| Same-video TRIBE job | Colab | data/jobs demo | pending |
| Kaggle backup | Luffy | — | parked by Satish 16 Dec |
| Task E1 E2E + robustness + runbook | agy | scripts/e2e_check.py, docs/RUNBOOK.md, frontend error boundaries | done, 7/7 e2e + build/lint/test/check:copy |
| Light neuro redesign + audit + motion + perf | agy (UI lead) | frontend/** | superseded by v2 de-slop + pial brain |
| V2 de-slop + TRIBE-level pial brain | agy (UI/3D lead) | DESIGN.md, scripts/export_fsaverage5_mesh.py, frontend/** | done, final polish + mobile/legend fixes verified |
| De-box all views (owner verdict: no boxes) | Luffy (Kiro Haiku blocked in background session) | frontend/src | done 16 Dec, lint+31 tests+copy+build pass, screenshots verified, unpushed |
| Final polish continuation (interrupted by VM restart) | agy single-session --continue | frontend/src, WORKBOARD.md | done 16 Dec, 12/12 screenshots + lint/test/copy/build/pytest/e2e verified |
| Dedicated upload screen first (video/audio/image) + unique animations | agy single-session --continue | frontend/src, backend upload path, WORKBOARD.md | done 16 Dec, build/lint/34-vitest/copy/33-pytest/7-e2e + 6 upload/workspace screenshots verified |
| Upload screen to owner mockup | agy (finishing Kiro Sonnet/Haiku) | frontend/src/app/{page,layout,globals.css}, frontend/src/components/home/**, frontend/src/lib/copy.ts, WORKBOARD.md | superseded by /upload-bg.png overlay pass |
| Upload screen using /upload-bg.png stage + transparent overlays | agy single-session | frontend/public/upload-bg.png, frontend/src/app/page.tsx, frontend/src/components/home/UploadPanel.tsx, WORKBOARD.md | done 16 Dec, build/lint/34-vitest/copy/33-pytest/7-e2e + bg-upload-1280/drag/390 verified |
| Production fine-tune: upload->analyse->results end-to-end | agy single-session --continue | frontend/src, backend/{app,core}.py, tests/test_backend.py, docs/{RUNBOOK.md,RECOMMENDATION_FACTS.json}, WORKBOARD.md | done 16 Dec, seeds removed, 34-vitest/35-pytest/7-e2e + live video/audio/image + error paths verified |
| Real Gemini experiments generated via connector + validator POST | Luffy | data/jobs/2460868dbe21/recommendations.json | done 16 Dec ~14:40 IST, 3 recs, e2e 7/7 demo=3 |
| Analyzing screen (mockup bg) + TRIBE stage plumbing | agy single-session --continue | frontend/src/{app/jobs/[id]/analyzing,components/analyzing,lib/analyzing-progress*}, backend/{app,core}.py, tests/test_backend.py, docs/{RUNBOOK,TRIBE_PROOF}.md, WORKBOARD.md | done 16 Dec, build/lint/37-vitest/copy/36-pytest/7-e2e (demo=3) + live analyzing-1280/done/390/failed verified |
| Analyzing screen v2 motion + workspace skeleton | agy single-session --continue | frontend/src/{components/analyzing/AnalyzingView.tsx,components/workspace/WorkspaceSkeleton.tsx,app/jobs/[id]/{layout,page}.tsx}, WORKBOARD.md | done 16 Dec, lint/37-vitest/copy/build/36-pytest/7-e2e (demo=3) + live analyzing-v2-1280/done/390 + workspace-skeleton-1280 verified, 0 console/overflow errors |
| Live TRIBE Colab server notebook | Luffy | colab/tribe_server.ipynb, backend/core.py, tests/test_backend.py, docs/{RUNBOOK,TRIBE_PROOF}.md | done 16 Dec, notebook contract tested locally with stub model (401/200, (T,20484)); real Colab GPU run pending Satish |
| Warm-paper workspace skeleton v2 redesign | agy | frontend/src/components/workspace/WorkspaceSkeleton.tsx, WORKBOARD.md | done 16 Dec, lint/37-vitest/copy/build/7-e2e (demo=3) + workspace-skeleton-v2-1280/390 verified, 0 console/overflow errors |
| Full-flow production audit + polish | agy | frontend/src/{app/globals.css,app/page.tsx,components/{home/JobList,shots/ShotsView,experiments/{ExperimentsView,ExperimentCard},report/ReportView,workspace/BrainViewer}.tsx}, WORKBOARD.md | done 16 Dec, lint/37-vitest/copy/build/36-pytest/7-e2e (demo=3) + 17 prod-* 1280/390/error/unavailable screenshots verified, 0 clean console/overflow errors |
| Round 2 ChatGPT top-10 polish (evidence inspect, timeline recs, shortcuts/mute/fullscreen, shots strip) | agy (quota cut mid-run) + Luffy verify | frontend/src/** | code landed before quota 429; Luffy verified 16 Dec ~16:20 IST lint/37-vitest/copy/build/e2e 7/7 demo=3 + workspace/experiments screenshots; 17:45 resume DONE (Luffy verify-first, zero agy quota): Inspect click live-verified (seek 8.667 exact, interval highlight, shot_003, timestep 8), analyzing brain preload + 1050ms hold/staged reveal confirmed, sync pause-20s drift 0.0s + rapid scrub exact (play lag = headless swiftshader 1.3fps, catches up on pause), animation timings aligned hover 120/press .985; lint/37-vitest/copy/build/36-pytest/e2e 7/7 demo=3 + prod2 screenshots 1280/390 zero console/overflow |
| Hero landing + 3-chapter pinned scroll story above upload | agy | frontend/src/{app/layout.tsx,app/page.tsx,components/home/HeroLanding.tsx}, WORKBOARD.md | done 16 Dec, lint/37-vitest/copy/build/e2e 7/7 (demo=3) + hero-top/mid/upload 1280+390 verified, 0 console/page/overflow errors |
| Hero copy polish + TRIBE provider failover chain | agy | frontend/src/{components/home/HeroLanding.tsx,app/page.tsx}, backend/{core,app}.py, tests/test_backend.py, docs/RUNBOOK.md, WORKBOARD.md | done 16 Dec, Commit 1 hero2 1280+390 (See beyond the frame + #upload instant jump); Commit 2 TRIBE_API_URL->TRIBE_API_URL_2 failover + 37-pytest + 37-vitest + 7-e2e verified |
| Integrate ChatGPT hero-art.png sprite + animation into HeroLanding | agy | frontend/src/components/home/{HeroLanding.tsx,HeroLanding.css}, WORKBOARD.md | done 16 Dec, lint/37-vitest/copy/build/e2e 7/7 (demo=3) + hero3-top/mid/upload 1280+390 verified, 0 console/page/overflow errors |
| Rename CUTWISE -> NeuroScene AI across UI, API, and docs | agy | frontend/src/**, backend/{app,core,README}, README.md, DESIGN.md, docs/{RUNBOOK,TEAM_PLAN}.md, WORKBOARD.md | done 16 Dec, artwork wordmarks patched cleanly, 37-pytest/lint/37-vitest/copy/build/7-e2e (demo=3) + rename-* 1280+390 verified, 0 console/overflow errors |
