#!/usr/bin/env python3
"""CUTWISE backend end-to-end verification script.

Hits a live backend (default http://127.0.0.1:8000) and checks:
  - health
  - jobs list
  - demo job analysis (+ video range)
  - shots keyframe (+ missing keyframe 404)
  - neural signal + vertices headers (+ byte payload & CORS expose headers)
  - recommendations states (GET list, 422 validation rejection, 404 unknown,
    unavailable-neural job behavior, optional --check-generate)

Prints PASS/FAIL for each check and exits 0 only if all checks pass.
"""
from __future__ import annotations

import argparse
import json
import math
import os
import struct
import sys
import urllib.error
import urllib.request
from typing import Any

VERTICES = 20484
REC_KEYS = {
    "start_time",
    "end_time",
    "observation",
    "visual_evidence",
    "shot_evidence",
    "neural_signal_evidence",
    "possible_interpretation",
    "suggested_edit",
    "confidence",
    "limitations",
}


class CheckFailure(AssertionError):
    """Raised when an E2E assertion fails."""


def request(
    base_url: str,
    path: str,
    *,
    method: str = "GET",
    headers: dict[str, str] | None = None,
    json_body: Any | None = None,
    timeout: float = 15.0,
) -> tuple[int, dict[str, str], bytes]:
    url = f"{base_url.rstrip('/')}{path}"
    req_headers = dict(headers or {})
    data: bytes | None = None
    if json_body is not None:
        data = json.dumps(json_body).encode("utf-8")
        req_headers.setdefault("Content-Type", "application/json")
    req = urllib.request.Request(url, data=data, headers=req_headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            resp_headers = {k.lower(): v for k, v in resp.headers.items()}
            body = b"" if method == "HEAD" else resp.read()
            return resp.status, resp_headers, body
    except urllib.error.HTTPError as exc:
        resp_headers = {k.lower(): v for k, v in exc.headers.items()} if exc.headers else {}
        body = b"" if method == "HEAD" else exc.read()
        return exc.code, resp_headers, body
    except urllib.error.URLError as exc:
        raise CheckFailure(f"{method} {path} connection failed: {exc.reason}") from exc


def parse_json(body: bytes, context: str) -> Any:
    try:
        return json.loads(body.decode("utf-8"))
    except Exception as exc:
        raise CheckFailure(f"{context}: invalid JSON ({exc})") from exc


def require(cond: bool, msg: str) -> None:
    if not cond:
        raise CheckFailure(msg)


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify live CUTWISE backend E2E.")
    parser.add_argument(
        "--base-url",
        default=os.environ.get("CUTWISE_API_BASE", "http://127.0.0.1:8000"),
        help="Backend base URL (default: http://127.0.0.1:8000)",
    )
    parser.add_argument(
        "--job-id",
        default=None,
        help="Explicit demo job_id (default: auto-select newest precomputed demo job)",
    )
    parser.add_argument(
        "--timeout",
        type=float,
        default=15.0,
        help="Per-request timeout in seconds (default: 15.0)",
    )
    parser.add_argument(
        "--check-generate",
        action="store_true",
        help="Also call POST /jobs/{id}/recommendations/generate (may write stage_errors if GEMINI_API_KEY is unset)",
    )
    args = parser.parse_args()

    results: list[tuple[str, bool, str]] = []
    ctx: dict[str, Any] = {}

    def run_check(name: str, fn) -> None:
        try:
            detail = fn()
            results.append((name, True, detail))
            print(f"PASS {name}: {detail}")
        except CheckFailure as exc:
            results.append((name, False, str(exc)))
            print(f"FAIL {name}: {exc}")
        except Exception as exc:  # pragma: no cover - defensive
            results.append((name, False, f"unexpected {type(exc).__name__}: {exc}"))
            print(f"FAIL {name}: unexpected {type(exc).__name__}: {exc}")

    def check_health() -> str:
        status, _, body = request(args.base_url, "/health", timeout=args.timeout)
        require(status == 200, f"GET /health expected 200, got {status}")
        payload = parse_json(body, "GET /health")
        require(payload == {"status": "ok"}, f"unexpected payload {payload!r}")
        return "200 {'status': 'ok'}"

    def check_jobs_list() -> str:
        status, _, body = request(args.base_url, "/jobs", timeout=args.timeout)
        require(status == 200, f"GET /jobs expected 200, got {status}")
        jobs = parse_json(body, "GET /jobs")
        require(isinstance(jobs, list) and len(jobs) > 0, "GET /jobs returned empty list")
        required = {
            "job_id",
            "status",
            "neural_status",
            "is_demo_precomputed",
            "duration_s",
            "shots",
        }
        for row in jobs:
            require(
                isinstance(row, dict) and required.issubset(row.keys()),
                f"job summary missing keys: {row!r}",
            )
        ctx["jobs"] = jobs
        if args.job_id:
            demo = next((j for j in jobs if j["job_id"] == args.job_id), None)
            require(demo is not None, f"explicit --job-id {args.job_id} not in /jobs")
        else:
            demo = next(
                (
                    j
                    for j in jobs
                    if j.get("is_demo_precomputed") and j.get("neural_status") == "completed"
                ),
                None,
            )
            require(
                demo is not None,
                "no completed precomputed demo job found in GET /jobs",
            )
        ctx["demo_id"] = demo["job_id"]
        return f"{len(jobs)} jobs; selected demo_id={demo['job_id']}"

    def check_demo_analysis() -> str:
        demo_id = ctx.get("demo_id")
        require(bool(demo_id), "skipped/blocked: no demo_id from jobs list")

        st, _, s_body = request(
            args.base_url, f"/jobs/{demo_id}", timeout=args.timeout
        )
        require(st == 200, f"GET /jobs/{demo_id} expected 200, got {st}")
        summary = parse_json(s_body, f"GET /jobs/{demo_id}")
        require(summary.get("status") == "completed", f"status={summary.get('status')}")
        require(
            summary.get("neural_status") == "completed",
            f"neural_status={summary.get('neural_status')}",
        )

        at, _, a_body = request(
            args.base_url, f"/jobs/{demo_id}/analysis", timeout=args.timeout
        )
        require(at == 200, f"GET /jobs/{demo_id}/analysis expected 200, got {at}")
        analysis = parse_json(a_body, f"GET /jobs/{demo_id}/analysis")
        require(analysis.get("contract_version") == 1, "contract_version != 1")
        require(analysis.get("status") == "completed", "analysis.status != completed")
        video = analysis.get("video", {})
        require(
            video.get("is_demo_precomputed") is True,
            "video.is_demo_precomputed is not True",
        )
        require(float(video.get("duration_s", 0)) > 0, "video.duration_s <= 0")
        shots = analysis.get("shots", [])
        require(isinstance(shots, list) and len(shots) > 0, "shots list empty")
        neural = analysis.get("neural", {})
        require(neural.get("status") == "completed", "neural.status != completed")
        require(neural.get("vertices") == VERTICES, f"neural.vertices != {VERTICES}")
        timesteps = neural.get("timesteps", [])
        require(isinstance(timesteps, list) and len(timesteps) > 0, "neural.timesteps empty")
        require(len(analysis.get("limitations", [])) > 0, "limitations empty")

        vt, v_headers, v_body = request(
            args.base_url,
            f"/jobs/{demo_id}/video",
            headers={"Range": "bytes=0-1023"},
            timeout=args.timeout,
        )
        require(vt in (200, 206), f"GET /jobs/{demo_id}/video expected 200/206, got {vt}")
        require(len(v_body) > 0, "video range response empty")
        require(
            v_headers.get("content-type", "").startswith("video/"),
            f"unexpected video content-type: {v_headers.get('content-type')}",
        )

        ctx["analysis"] = analysis
        return (
            f"duration={video['duration_s']}s, shots={len(shots)}, "
            f"timesteps={len(timesteps)}, video_range={vt}"
        )

    def check_shots_keyframe() -> str:
        demo_id = ctx.get("demo_id")
        analysis = ctx.get("analysis")
        require(bool(demo_id and analysis), "blocked: demo analysis missing")
        shots = analysis["shots"]
        with_kf = [s for s in shots if s.get("keyframe")]
        require(len(with_kf) > 0, "no shots declare a keyframe")
        for shot in with_kf:
            sid = shot["id"]
            st, headers, body = request(
                args.base_url,
                f"/jobs/{demo_id}/shots/{sid}/keyframe",
                timeout=args.timeout,
            )
            require(st == 200, f"keyframe {sid} expected 200, got {st}")
            ctype = headers.get("content-type", "")
            require(ctype.startswith("image/jpeg"), f"keyframe {sid} content-type={ctype}")
            require(
                len(body) > 2 and body[:2] == b"\xff\xd8",
                f"keyframe {sid} is not valid JPEG bytes",
            )
        missing_st, _, _ = request(
            args.base_url,
            f"/jobs/{demo_id}/shots/shot_999999/keyframe",
            timeout=args.timeout,
        )
        require(missing_st == 404, f"missing shot keyframe expected 404, got {missing_st}")
        return f"verified {len(with_kf)}/{len(shots)} JPEG keyframes + 404 on unknown shot"

    def check_neural_signal() -> str:
        demo_id = ctx.get("demo_id")
        analysis = ctx.get("analysis")
        require(bool(demo_id and analysis), "blocked: demo analysis missing")
        expected_t = len(analysis["neural"]["timesteps"])

        st, _, body = request(
            args.base_url, f"/jobs/{demo_id}/signal", timeout=args.timeout
        )
        require(st == 200, f"GET /jobs/{demo_id}/signal expected 200, got {st}")
        sig = parse_json(body, f"GET /jobs/{demo_id}/signal")
        require(isinstance(sig.get("method"), str) and sig["method"], "missing signal method")
        params = sig.get("parameters", {})
        require(params.get("vertices") == VERTICES, f"signal vertices={params.get('vertices')}")
        require(
            params.get("timesteps") == expected_t,
            f"signal timesteps={params.get('timesteps')} != {expected_t}",
        )
        series = sig.get("series", [])
        require(len(series) == expected_t, f"series len {len(series)} != {expected_t}")
        for idx, pt in enumerate(series):
            for key in (
                "start_s",
                "end_s",
                "mean_response",
                "mean_abs_response",
                "p90_abs_response",
                "vertex_std",
            ):
                val = pt.get(key)
                require(
                    isinstance(val, (int, float)) and math.isfinite(float(val)),
                    f"series[{idx}].{key} invalid: {val!r}",
                )
        return f"series={len(series)} timesteps, vertices={VERTICES}, all finite"

    def check_neural_vertices_headers() -> str:
        demo_id = ctx.get("demo_id")
        analysis = ctx.get("analysis")
        require(bool(demo_id and analysis), "blocked: demo analysis missing")
        expected_t = len(analysis["neural"]["timesteps"])
        expected_bytes = expected_t * VERTICES * 4

        st, headers, body = request(
            args.base_url,
            f"/jobs/{demo_id}/neural/vertices",
            method="HEAD",
            headers={"Origin": "http://127.0.0.1:3000"},
            timeout=args.timeout,
        )
        require(st == 200, f"HEAD /jobs/{demo_id}/neural/vertices expected 200, got {st}")
        require(body == b"", "HEAD response should have empty body")
        require(
            headers.get("x-timesteps") == str(expected_t),
            f"X-Timesteps={headers.get('x-timesteps')} != {expected_t}",
        )
        require(
            headers.get("x-vertices") == str(VERTICES),
            f"X-Vertices={headers.get('x-vertices')} != {VERTICES}",
        )
        require(
            headers.get("x-dtype") == "float32-le",
            f"X-Dtype={headers.get('x-dtype')} != float32-le",
        )
        require(
            headers.get("content-length") == str(expected_bytes),
            f"Content-Length={headers.get('content-length')} != {expected_bytes}",
        )
        expose = headers.get("access-control-expose-headers", "").lower()
        for needed in ("x-timesteps", "x-vertices", "x-dtype"):
            require(needed in expose, f"CORS expose headers missing {needed}: {expose!r}")

        gst, _, gbody = request(
            args.base_url,
            f"/jobs/{demo_id}/neural/vertices",
            timeout=max(args.timeout, 30.0),
        )
        require(gst == 200, f"GET /jobs/{demo_id}/neural/vertices expected 200, got {gst}")
        require(
            len(gbody) == expected_bytes,
            f"GET vertices byte length {len(gbody)} != {expected_bytes}",
        )
        sample = struct.unpack("<4f", gbody[:16])
        require(all(math.isfinite(x) for x in sample), f"non-finite sample floats: {sample}")
        return (
            f"X-Timesteps={expected_t}, X-Vertices={VERTICES}, "
            f"X-Dtype=float32-le, bytes={expected_bytes}"
        )

    def check_recommendations_states() -> str:
        demo_id = ctx.get("demo_id")
        jobs = ctx.get("jobs", [])
        require(bool(demo_id), "blocked: no demo_id")
        checked_parts: list[str] = []

        # 1. Demo job recommendations GET (valid list, empty or populated)
        st, _, body = request(
            args.base_url,
            f"/jobs/{demo_id}/recommendations",
            timeout=args.timeout,
        )
        require(st == 200, f"GET /jobs/{demo_id}/recommendations expected 200, got {st}")
        payload = parse_json(body, "GET demo recommendations")
        recs = payload.get("recommendations")
        require(isinstance(recs, list), "recommendations field is not a list")
        for i, rec in enumerate(recs):
            require(
                isinstance(rec, dict) and REC_KEYS.issubset(rec.keys()),
                f"demo rec[{i}] missing required fields",
            )
            require(
                rec.get("confidence") in ("low", "moderate", "high"),
                f"demo rec[{i}] invalid confidence {rec.get('confidence')!r}",
            )
        checked_parts.append(f"demo={len(recs)}")

        # 2. Validation rejection state (POST invalid payload -> 422 without disk mutation)
        bad_st, _, bad_body = request(
            args.base_url,
            f"/jobs/{demo_id}/recommendations",
            method="POST",
            json_body={"recommendations": [{"start_time": -1}]},
            timeout=args.timeout,
        )
        require(bad_st == 422, f"invalid recommendations POST expected 422, got {bad_st}")
        bad_json = parse_json(bad_body, "invalid recommendations POST")
        detail = bad_json.get("detail", {})
        require(
            isinstance(detail, dict) and len(detail.get("errors", [])) > 0,
            f"expected validation errors in 422 detail: {bad_json!r}",
        )
        checked_parts.append("invalid-post=422")

        # 3. Unknown job id state (GET & POST generate -> 404)
        unk_get_st, _, _ = request(
            args.base_url,
            "/jobs/nonexistent_e2e_job/recommendations",
            timeout=args.timeout,
        )
        require(unk_get_st == 404, f"unknown job GET recs expected 404, got {unk_get_st}")
        unk_gen_st, _, _ = request(
            args.base_url,
            "/jobs/nonexistent_e2e_job/recommendations/generate",
            method="POST",
            timeout=args.timeout,
        )
        require(unk_gen_st == 404, f"unknown job POST generate expected 404, got {unk_gen_st}")
        checked_parts.append("unknown=404")

        # 4. Non-demo / neural-unavailable job state if present in /jobs
        unavail = next(
            (j for j in jobs if j.get("neural_status") != "completed"),
            None,
        )
        if unavail:
            uid = unavail["job_id"]
            ust, _, _ = request(
                args.base_url, f"/jobs/{uid}/signal", timeout=args.timeout
            )
            require(ust == 404, f"unavailable job {uid} /signal expected 404, got {ust}")
            vst, _, _ = request(
                args.base_url,
                f"/jobs/{uid}/neural/vertices",
                method="HEAD",
                timeout=args.timeout,
            )
            require(vst == 404, f"unavailable job {uid} /vertices expected 404, got {vst}")
            rst, _, rbody = request(
                args.base_url,
                f"/jobs/{uid}/recommendations",
                timeout=args.timeout,
            )
            require(rst == 200, f"unavailable job {uid} /recommendations expected 200, got {rst}")
            rjson = parse_json(rbody, f"GET /jobs/{uid}/recommendations")
            require(isinstance(rjson.get("recommendations"), list), "unavail recs not list")
            checked_parts.append(f"unavailable({uid})=404/200")

        # 5. Optional live generate check
        if args.check_generate:
            gen_st, _, gen_body = request(
                args.base_url,
                f"/jobs/{demo_id}/recommendations/generate",
                method="POST",
                timeout=max(args.timeout, 60.0),
            )
            gen_json = parse_json(gen_body, "POST recommendations/generate")
            require(
                (gen_st == 200 and gen_json.get("status") == "completed")
                or (gen_st == 503 and gen_json.get("status") == "no_key"),
                f"unexpected generate state: HTTP {gen_st} {gen_json!r}",
            )
            checked_parts.append(f"generate={gen_st}:{gen_json.get('status')}")

        return ", ".join(checked_parts)

    run_check("health", check_health)
    run_check("jobs list", check_jobs_list)
    run_check("demo job analysis", check_demo_analysis)
    run_check("shots keyframe", check_shots_keyframe)
    run_check("neural signal", check_neural_signal)
    run_check("neural vertices headers", check_neural_vertices_headers)
    run_check("recommendations states", check_recommendations_states)

    passed = sum(1 for _, ok, _ in results if ok)
    total = len(results)
    print(f"\nSUMMARY: {passed}/{total} checks passed")
    return 0 if passed == total else 1


if __name__ == "__main__":
    sys.exit(main())
