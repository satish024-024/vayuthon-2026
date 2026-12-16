# rea-video proof run — 16 Dec 2026

- Installed from source (JuneYaooo/rea-video, Apache-2.0) in venv; Python 3.12, ffmpeg 8.1
- Command: rea-video --lang en decompose samples/dual_role.mp4 -o out/dual_role (offline, no VLM)
- Sample: bundled case video dual_role.mp4 (19.04s, 480x854, 24fps) — Sintel download blocked from VM proxy; same-sample alignment with TRIBE to run in Colab where Sintel is cached
- Result: 10 shots detected with start/end timestamps (matches documented case: 19s, 10 shots), verdict mixed code-render 59% + AI video 41%, confidence 0.552 tools-only
- Outputs: breakdown.json (shots[] with id/start/end/duration/keyframes/features), VIDEO.md, report.html/md, frames/, stems/ (vocals/music/effects), storyboard.jpg
- Runtime: 466s first run incl. model downloads (UVR 67MB + BandIt 149MB + face model); shot detection itself ~2s, per-shot analysis dominates. Cache models; expect faster reruns. For hackathon: pre-warm cache, consider --vlm Gemini for classification confidence (not needed for shot boundaries)
- CUTWISE use: shots[] start/end = editing-event timeline; keyframes for thumbnails; stems for audio events. Production-method labels are rea-video's, cite as such, never as neural evidence.
