#!/usr/bin/env python3
"""
Operator CLI: POST /api/v1/tasks/{task_id}/resolve-dispute with header X-EM-RESOLVE-KEY.

Requires repo-root `.env` with **EM_RESOLVE_API_KEY** matching the FastAPI setting.
The API broadcasts **EMEscrow.resolveDispute** as **EM_AGENT**.

Example::

    cd backend && source .venv/bin/activate && PYTHONPATH=. python ../scripts/resolve_dispute_e2e.py \\
      --task-id <task_id>

Use ``--requester-wins`` to refund the requester instead of releasing to the executor.

Never logs the resolve key.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from pathlib import Path
from typing import Any, Callable
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

REPO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO_ROOT / "backend"))

from dotenv import load_dotenv

load_dotenv(REPO_ROOT / ".env")


def _http_json(
    method: str,
    url: str,
    *,
    body: dict[str, Any] | None = None,
    headers: dict[str, str] | None = None,
    timeout: int = 300,
) -> dict[str, Any]:
    hdrs = dict(headers or {})
    data: bytes | None = None
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        hdrs.setdefault("Content-Type", "application/json")
    req = Request(url, data=data, method=method, headers=hdrs)
    try:
        with urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8")
            return json.loads(raw) if raw.strip() else {}
    except HTTPError as e:
        try:
            err_body = e.read().decode("utf-8")
        except Exception:
            err_body = str(e)
        raise RuntimeError(f"HTTP {e.code} {url}: {err_body}") from e


def _poll_until(label: str, fn: Callable[[], bool], *, timeout_s: float, interval_s: float) -> bool:
    deadline = time.monotonic() + timeout_s
    while time.monotonic() < deadline:
        try:
            if fn():
                return True
        except Exception as e:
            print(f"poll {label}: {e}", file=sys.stderr)
        time.sleep(interval_s)
    return False


def main() -> int:
    parser = argparse.ArgumentParser(description="Operator: resolve an open escrow dispute via FastAPI.")
    parser.add_argument(
        "--base-url",
        default=os.environ.get("BACKEND_PUBLIC_URL", "http://127.0.0.1:8000"),
        help="FastAPI base URL",
    )
    parser.add_argument("--task-id", required=True, help="Task ID (must be DB status disputed with active dispute row)")
    parser.add_argument(
        "--requester-wins",
        action="store_true",
        help="Refund bounty+fee to requester (default: executor wins)",
    )
    parser.add_argument("--resolution", default="", help="Optional disputes.resolution note")
    parser.add_argument("--poll-interval", type=float, default=3.0)
    parser.add_argument("--timeout", type=float, default=300.0)
    args = parser.parse_args()

    key = os.environ.get("EM_RESOLVE_API_KEY", "").strip()
    if not key:
        print("error: set EM_RESOLVE_API_KEY in .env (must match backend)", file=sys.stderr)
        return 1

    executor_wins = not bool(args.requester_wins)
    base = args.base_url.rstrip("/")
    tid = args.task_id.strip()

    body: dict[str, Any] = {"executor_wins": executor_wins}
    if args.resolution.strip():
        body["resolution"] = args.resolution.strip()

    try:
        out = _http_json(
            "POST",
            f"{base}/api/v1/tasks/{tid}/resolve-dispute",
            body=body,
            headers={"X-EM-RESOLVE-KEY": key},
            timeout=300,
        )
        print(json.dumps(out, indent=2), file=sys.stderr)

        def terminal() -> bool:
            t = _http_json("GET", f"{base}/api/v1/tasks/{tid}", timeout=30)
            s = str(t.get("status") or "").lower()
            return s in ("completed", "refunded")

        if not _poll_until("task terminal", terminal, timeout_s=args.timeout, interval_s=args.poll_interval):
            print("error: task did not reach completed/refunded", file=sys.stderr)
            return 1

        final = _http_json("GET", f"{base}/api/v1/tasks/{tid}", timeout=30)
        print(json.dumps(final, indent=2, default=str))
        print("success", file=sys.stderr)
        return 0
    except (RuntimeError, URLError) as e:
        print(f"error: {e}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
