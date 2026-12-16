# TRIBE v2 proof run — 16 Dec 2026

- Colab T4, official notebook copy: https://colab.research.google.com/drive/1DsSZTsJ_-v3aJ329JZrutHM_Ero_2p6s
- Full trimodal (text Llama-3.2-3B + audio Wav2Vec-BERT + video V-JEPA2), HF_TOKEN Colab secret
- Fix required: pin torchaudio==2.6.0 to match torch 2.6.0 (tribev2 install downgrades torch, leaves torchaudio 2.11 ABI-incompatible)
- Sample: Sintel trailer 52.21s -> predictions (53, 20484), 53 segments, brain viz rendered
- Exported to Drive CUTWISE/tribe-proof: predictions.npz (3.82MB), inference_metadata.json
- Timing: ~2Hz (53 steps / 52.21s); 5s hemodynamic offset per official docs, verify segment timestamps before alignment
