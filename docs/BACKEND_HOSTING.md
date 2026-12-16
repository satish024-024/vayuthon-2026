# NeuroScene AI Backend Hosting & Vercel Connection Guide

Connecting the hosted Vercel frontend (`https://neuroscene-ai.vercel.app`) to the FastAPI backend without committing secrets or baking demo data into container images.

---

## 1. Hosting Options Comparison

| Option | Best for | Specs / Persistence | Honest Limits |
|---|---|---|---|
| **Laptop + Cloudflare Tunnel (`cloudflared`)** | Team testing & hackathon demo tonight | Full laptop CPU/RAM, persistent local `data/jobs/`, zero billing card | Requires laptop awake/online; quick `trycloudflare.com` URL rotates on restart unless using a named tunnel. |
| **Oracle Cloud Always Free VM** | Permanent free hosted backend | Up to 4 ARM OCPUs, 24 GB RAM, persistent block volume | Requires card verification at signup; free ARM/AMD capacity can vary by region; manual OS/systemd setup. |
| **Google Cloud Run** | Managed autoscaling containers | `0.0.0.0:$PORT`, instant HTTPS, scale-to-zero | Requires billing/card; container filesystem is ephemeral across cold starts (jobs lost unless mounted to GCS); request timeout limits. |
| **Render Free** | Quick toy prototypes only *(weak)* | 512 MB RAM, 0.1 CPU, ephemeral disk | Spins down after 15 min idle (slow cold starts); 512 MB RAM + 0.1 CPU risks OOM/timeouts during `ffmpeg` keyframe/clip processing; ephemeral storage loses jobs. |
| **Hugging Face Spaces (Docker)** | Public Docker showcase | Built-in HTTPS on port `7860`, Docker runtime | Persistent disk requires paid upgrade / PRO tiers; free CPU tier throttles FFmpeg workloads; public Space URL exposure. |

---

## 2. Backend Environment Variables (Names Only)

Never commit secret values or `.env` files to git:

- `CUTWISE_CORS_ORIGINS`: Comma-separated allowed origins. Default includes `http://localhost:3000`, `http://127.0.0.1:3000`, and `https://neuroscene-ai.vercel.app`.
- `CUTWISE_DATA_DIR`: Job storage directory (defaults to `<repo>/data`, `/data` in Docker).
- `GEMINI_API_KEY`: Optional backend-only key for `POST /jobs/{id}/recommendations/generate`.
- `TRIBE_API_URL`, `TRIBE_API_TOKEN`, `TRIBE_API_TIMEOUT_S`: Optional primary TRIBE v2 GPU endpoint (e.g., Colab).
- `TRIBE_API_URL_2`, `TRIBE_API_TOKEN_2`, `TRIBE_API_TIMEOUT_S_2`: Optional secondary failover TRIBE v2 endpoint (e.g., Kaggle).

---

## 3. Quick Setup: Laptop + Cloudflare Tunnel -> Vercel

### Step 1 — Start the backend locally
```bash
cd ~/workspace/vayuthon-2026
export CUTWISE_CORS_ORIGINS="http://localhost:3000,http://127.0.0.1:3000,https://neuroscene-ai.vercel.app"
# Optional: export GEMINI_API_KEY, TRIBE_API_URL, TRIBE_API_URL_2
backend/.venv/bin/uvicorn backend.app:app --host 127.0.0.1 --port 8000
```

### Step 2 — Expose over HTTPS with Cloudflare Tunnel
```bash
cloudflared tunnel --url http://127.0.0.1:8000
```
Copy the printed `https://<random>.trycloudflare.com` URL (or your named tunnel HTTPS domain).

### Step 3 — Point Vercel (`https://neuroscene-ai.vercel.app`) to the backend
1. Open Vercel Project Settings -> **Environment Variables**.
2. Set `NEXT_PUBLIC_API_BASE` = `https://<your-backend-https-url>` (no trailing `/`).
3. Trigger a **Redeploy** in Vercel so Next.js bakes `NEXT_PUBLIC_API_BASE` into the client bundle.

---

## 4. Verification Commands

### Health & CORS header check
```bash
curl -sf https://<your-backend-https-url>/health
# {"status":"ok"}

curl -i -X OPTIONS https://<your-backend-https-url>/jobs \
  -H "Origin: https://neuroscene-ai.vercel.app" \
  -H "Access-Control-Request-Method: GET"
# Expect: access-control-allow-origin: https://neuroscene-ai.vercel.app
```

### Upload smoke test
```bash
curl -f -F "video=@/path/to/sample.mp4" https://<your-backend-https-url>/jobs
# Expect HTTP 202 JSON: {"job_id":"...","status":"queued",...}
```
