# NeuroScene AI — Team Guide (simple)
ChatGPT full version: https://chatgpt.com/c/6b25dcb3-849c-83ee-8180-f1b1f5867d4f

Problem: creators guess which scenes work before publishing. We give evidence.
TRIBE v2 (Meta FAIR): learned from fMRI brain scans (720 volunteers in research), predicts average brain response to video, 20,484 brain points/second. Weather-forecast style prediction. NOT real scan, mind reading, emotion, attention, viral, cancer.
Inside TRIBE: Llama=words, V-JEPA2=video, w2v-BERT=audio. Output brain numbers only.
rea-video: splits video into shots with timestamps, connects brain signal to exact scene.
Gemini: editing experiment suggestions from measured facts only; sample precomputed, live needs API key, refuses fake.
Chain: Website -> laptop backend -> Colab GPU (TRIBE, token tunnel) -> predictions back -> 3D brain synced timeline. Website never talks Colab directly.
Tech: Next.js site, Three.js 3D brain, FastAPI backend, FFmpeg, Colab T4 GPU, Vercel, genuine sample fallback.
Security: video stored laptop, size/type checks, secrets never in code, no login yet prototype. Live processing sends data to Colab protected.
Demo: sample first, play brain+video, scrub timeline, shots, Experiments Inspect, live upload only if Colab ready. Never pretend sample live.
Never say: scan brain, read minds, detect emotion/boredom/attention, guarantee viral, we built TRIBE, treat cancer, 100% accurate, red=excitement.
Memorise: 1 NeuroScene helps creators test edits before publishing. 2 TRIBE predicts average brain response. 3 rea-video splits shots. 4 Gemini writes experiments from evidence. 5 We predict, never mind-read or guarantee viral.
