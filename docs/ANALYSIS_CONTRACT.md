# CUTWISE analysis contract v1 (Step 4)

One canonical `analysis.json` per job connects every component. Frontend reads only this file (+ binary artifacts it references). No component invents data.

## Job directory
```
data/jobs/<job_id>/
  source_video.mp4
  metadata.json          ffprobe: duration, fps, resolution, codecs, has_audio
  thumbnails/            per-shot keyframe jpgs (from rea-video frames/)
  rea_video/             breakdown.json, VIDEO.md, report.html (verbatim tool output)
  tribe/
    predictions.npz      float32 array (n_timesteps, 20484), raw, never modified
    segments.json        [{index, start, end}] seconds, from model segments
    inference_metadata.json  model, runtime, shape, modalities, offset handling
  signal_summary.json    derived series + method (below)
  recommendations.json   validated experiments (spec schema)
  analysis.json          canonical join (below)
  report/                exported report
```

## analysis.json
```json
{
  "contract_version": 1,
  "job_id": "string",
  "status": "queued|validating|preparing_video|analysing_shots|running_tribe|processing_signals|generating_recommendations|completed|failed",
  "stage_errors": [{"stage": "string", "error": "string"}],
  "video": {"file": "source_video.mp4", "duration_s": 0.0, "fps": 0.0,
            "width": 0, "height": 0, "has_audio": true, "is_demo_precomputed": false},
  "shots": [{"id": "shot_001", "index": 1, "start_s": 0.0, "end_s": 0.0,
             "keyframe": "thumbnails/shot_001.jpg",
             "production_label": "rea-video label or null",
             "label_confidence": 0.0,
             "source": "rea-video|ffmpeg-fallback"}],
  "neural": {
    "status": "completed|unavailable|failed",
    "model": "facebook/tribev2", "licence": "CC BY-NC 4.0",
    "modalities": ["text", "audio", "video"],
    "mesh": "fsaverage5", "vertices": 20484,
    "predictions_file": "tribe/predictions.npz",
    "timesteps": [{"index": 0, "start_s": 0.0, "end_s": 0.0}],
    "hemodynamic_offset_s": 5.0,
    "offset_applied_by": "model|cutwise|none-verified",
    "signal_summary_file": "signal_summary.json"
  },
  "recommendations_file": "recommendations.json",
  "limitations": ["string"]
}
```

## Timing rules (non-negotiable)
- Canonical timeline = video seconds. Shot start/end from rea-video verbatim.
- TRIBE timestep i maps to segments[i] start/end as returned by the model. The 5s hemodynamic offset: verify from segment timestamps whether the model already accounts for it; record `offset_applied_by`; never apply twice. Until verified on a real run, UI shows offset note.
- Graph x-axis = segment start_s. Brain state at time t = nearest timestep whose [start,end) contains t (clamp at edges, label clamp).

## Signal summary (documented, reproducible)
From raw preds (T, 20484) float32, compute per timestep:
- `mean_response`: mean over vertices
- `mean_abs_response`: mean of |value|
- `p90_abs_response`: 90th percentile of |value|
- `vertex_std`: std over vertices
Method + parameters stored in signal_summary.json. These are descriptive statistics of predicted fMRI response — never labelled attention/emotion/engagement. No ROI labels until a documented atlas mapping is added.

## Recommendations
Spec schema verbatim (start_time, end_time, observation, visual_evidence[], shot_evidence[], neural_signal_evidence[], possible_interpretation, suggested_edit, confidence, limitations[]). Validator rejects: times outside duration, evidence referencing nonexistent shots/timesteps, banned claim words (emotion detected, attention score, boredom, viral, retention guarantee). Few (<=5) over many.

## Failure honesty
- rea-video fails -> ffmpeg scene-detect fallback, shots[].source="ffmpeg-fallback", stage_errors entry.
- TRIBE unavailable -> neural.status="unavailable", brain panel shows explicit unavailable state, never substitute data.
- LLM fails -> recommendations empty, rest of workspace fully viewable.
- Demo job: is_demo_precomputed=true, labelled in UI.
