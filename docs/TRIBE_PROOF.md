# TRIBE v2 proof run — 16 Dec 2026

- Colab T4, official notebook copy: https://colab.research.google.com/drive/1DsSZTsJ_-v3aJ329JZrutHM_Ero_2p6s
- Full trimodal (text Llama-3.2-3B + audio Wav2Vec-BERT + video V-JEPA2), HF_TOKEN Colab secret
- Fix required: pin torchaudio==2.6.0 to match torch 2.6.0 (tribev2 install downgrades torch, leaves torchaudio 2.11 ABI-incompatible)
- Sample: Sintel trailer 52.21s -> predictions (53, 20484), 53 segments, brain viz rendered
- Exported to Drive CUTWISE/tribe-proof: predictions.npz (3.82MB), inference_metadata.json
- Timing: ~2Hz (53 steps / 52.21s); 5s hemodynamic offset per official docs, verify segment timestamps before alignment

## Live Backend Integration Addendum (`TRIBE_API_URL`)
- Setting `TRIBE_API_URL` (and optional `TRIBE_API_TIMEOUT_S`, default `120`) in the backend environment lets `backend.core.run_tribe_inference` automatically POST `source_video.mp4` (`multipart/form-data`: `job_id`, `video`) after shot detection.
- Expected JSON response (`HTTP 200`): `{"predictions_npz_b64": "<base64 .npz>", "segments": [{"index": 0, "start": 0.0, "end": 1.0}, ...], "inference_metadata": {...}}`.
- `backend.core.import_tribe` validates exact shape `(T, 20484)`, finite values (rejects `NaN`/`Inf`), and matching segment count before setting `neural.status = "completed"`. If `TRIBE_API_URL` is unset, unreachable, or invalid, neural stays honestly `"unavailable"`.

- Server side: `colab/tribe_server.ipynb` implements this contract (FastAPI `/infer`, token header, cloudflared tunnel, prints backend env lines). Contract tested locally 16 Dec with a stub model; a real Colab GPU run is still pending.
