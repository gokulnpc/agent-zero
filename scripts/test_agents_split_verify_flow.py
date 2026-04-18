#!/usr/bin/env python3
"""
Split-agent E2E: publish (x402) → accept → submit → verify via **emagents.verifier_worker**
→ settle via **emagents.settlement** (no single `POST /verify` unless ``--http-verify``).

Preconditions
-----------
1. FastAPI + facilitator + Supabase (same as ``test_accept_submit_verify_flow.py``).
2. **WORLD_ID_ACCEPT_ENFORCE=false** for scripted accept (or complete ``/register`` for the executor wallet).
3. **PUBLISH_TEST_REQUESTER_PRIVATE_KEY**, **ACCEPT_FLOW_EXECUTOR_PRIVATE_KEY** (optional; defaults to requester).
4. ``pip install -e backend/`` and ``pip install -e agents/`` (or ``PYTHONPATH`` includes repo ``backend`` and ``agents``).
5. After submit, scripts call **approve-evidence** when **REQUESTER_APPROVAL_BEFORE_VERIFY** is true (default); workers only see ``status=submitted`` after that approve.

Default mode spawns workers with **VERIFY_COMPLETES_CHAIN=false** so the verifier processes
``submitted`` and the settlement poller releases ``verified`` tasks.

``--http-verify`` calls ``POST .../verify`` once; run FastAPI with **VERIFY_COMPLETES_CHAIN=false**
so the task stops at ``verified`` and the settlement worker completes the chain.

Canonical run::

    cd backend && source .venv/bin/activate \\
      && PYTHONPATH=.:../agents python ../scripts/test_agents_split_verify_flow.py

Never logs private keys.

After **submit**, the script **polls** the task API every ``--poll-interval`` seconds until **verified**
then **completed**. That phase can take **30 seconds to several minutes** (worker poll intervals,
on-chain receipts, optional Gemini L2). Progress is printed to stderr each poll so the run does not
look hung.
"""

from __future__ import annotations

import argparse
import base64
import json
import os
import secrets
import subprocess
import sys
import time
from collections.abc import Callable
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

REPO_ROOT = Path(__file__).resolve().parents[1]
_BACKEND = REPO_ROOT / "backend"
_AGENTS = REPO_ROOT / "agents"
sys.path.insert(0, str(_BACKEND))

from dotenv import load_dotenv

load_dotenv(REPO_ROOT / ".env")

from eth_account import Account
from web3 import Web3

from em_api.services.x402_signer import sign_transfer_with_authorization

_MINIMAL_PNG_B64 = (
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
)


def _http_json(
    method: str,
    url: str,
    *,
    body: dict[str, Any] | None = None,
    headers: dict[str, str] | None = None,
    raw_body: bytes | None = None,
    timeout: int = 180,
) -> dict[str, Any]:
    hdrs = dict(headers or {})
    data: bytes | None = None
    if raw_body is not None:
        data = raw_body
    elif body is not None:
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


def _multipart_submit(
    url: str,
    *,
    file_bytes: bytes,
    filename: str,
    mime: str,
    fields: dict[str, str],
    timeout: int = 180,
) -> dict[str, Any]:
    boundary = secrets.token_hex(16)
    crlf = b"\r\n"
    chunks: list[bytes] = []
    for k, v in fields.items():
        chunks.append(f"--{boundary}".encode() + crlf)
        chunks.append(f'Content-Disposition: form-data; name="{k}"'.encode() + crlf + crlf)
        chunks.append(v.encode("utf-8") + crlf)
    chunks.append(f"--{boundary}".encode() + crlf)
    disp = (
        f'Content-Disposition: form-data; name="file"; filename="{filename}"'.encode()
        + crlf
        + f"Content-Type: {mime}".encode()
        + crlf
        + crlf
    )
    chunks.append(disp)
    chunks.append(file_bytes + crlf)
    chunks.append(f"--{boundary}--".encode() + crlf)
    body = b"".join(chunks)
    headers = {"Content-Type": f"multipart/form-data; boundary={boundary}"}
    return _http_json("POST", url, headers=headers, raw_body=body, timeout=timeout)


def _health_probe(label: str, url: str) -> None:
    try:
        _http_json("GET", url, timeout=15)
        print(f"OK: {label} ({url})", file=sys.stderr)
    except (RuntimeError, URLError, json.JSONDecodeError) as e:
        print(f"WARN: {label} ({url}): {e}", file=sys.stderr)


def _maybe_approve_evidence_after_submit(base: str, task_id: str, requester_pk: str) -> None:
    """If REQUESTER_APPROVAL_BEFORE_VERIFY (default true), approve so worker sees status=submitted."""
    v = os.environ.get("REQUESTER_APPROVAL_BEFORE_VERIFY", "true").strip().lower()
    if v in ("0", "false", "no", "off"):
        return
    w = Web3.to_checksum_address(Account.from_key(requester_pk).address).lower()
    out = _http_json(
        "POST",
        f"{base}/api/v1/tasks/{task_id}/approve-evidence",
        body={"wallet": w},
        timeout=120,
    )
    print(f"approve-evidence: {json.dumps(out)}", file=sys.stderr)


def _publish_task(
    *,
    base: str,
    requester_pk: str,
    bounty_usdc: float,
    category: str,
    deadline_hours: float,
    title: str,
    instructions: str,
) -> str:
    mock_usdc = os.environ.get("MOCK_USDC_ADDRESS", "").strip()
    escrow = os.environ.get("EM_ESCROW_ADDRESS", "").strip()
    if not mock_usdc or not escrow:
        raise RuntimeError("MOCK_USDC_ADDRESS and EM_ESCROW_ADDRESS must be set in .env")

    fee_data = _http_json("GET", f"{base}/api/v1/tasks/escrow-fee-bps")
    fee_bps = int(fee_data.get("fee_bps", 0))
    bounty_micros = int(round(bounty_usdc * 1_000_000))
    fee_micros = bounty_micros * fee_bps // 10_000
    total_micros = bounty_micros + fee_micros
    chain_id = int(os.environ.get("CHAIN_ID", "5611"))

    acct = Account.from_key(requester_pk)
    requester_wallet = Web3.to_checksum_address(acct.address)
    auth = sign_transfer_with_authorization(
        private_key=requester_pk,
        verifying_contract=mock_usdc,
        chain_id=chain_id,
        from_addr=requester_wallet,
        to_addr=Web3.to_checksum_address(escrow),
        value=total_micros,
    )
    x_payment = base64.standard_b64encode(
        json.dumps(auth, separators=(",", ":")).encode("utf-8")
    ).decode("ascii")

    deadline = datetime.now(timezone.utc) + timedelta(hours=deadline_hours)
    deadline_iso = deadline.replace(microsecond=0).isoformat().replace("+00:00", "Z")

    body = {
        "requester_wallet": requester_wallet,
        "requester_erc8004_id": 0,
        "title": title,
        "instructions": instructions,
        "category": category,
        "bounty_micros": bounty_micros,
        "deadline_at": deadline_iso,
        "evidence_schema": {},
        "executor_requirements": {},
    }
    out = _http_json(
        "POST",
        f"{base}/api/v1/tasks",
        body=body,
        headers={"X-PAYMENT": x_payment},
        timeout=180,
    )
    tid = out.get("task_id")
    if not tid:
        raise RuntimeError(f"publish returned no task_id: {out}")
    print(
        f"published task_id={tid} publish={out.get('on_chain_tx_publish')} "
        f"settle={out.get('on_chain_tx_x402_settle')}",
        file=sys.stderr,
    )
    return str(tid)


def _get_task(base: str, task_id: str) -> dict[str, Any]:
    return _http_json("GET", f"{base}/api/v1/tasks/{task_id}", timeout=60)


def _wait_task(
    *,
    base: str,
    task_id: str,
    description: str,
    predicate: Callable[[dict[str, Any]], bool],
    timeout_sec: float,
    poll_interval_sec: float,
    worker_procs: list[subprocess.Popen[Any]] | None = None,
) -> dict[str, Any]:
    """Poll GET task until predicate holds or timeout. Logs status to stderr each cycle (not silent)."""
    start = time.monotonic()
    deadline = start + timeout_sec
    last: dict[str, Any] = {}
    print(
        f"wait: {description} (timeout {timeout_sec:.0f}s, poll every {poll_interval_sec}s)",
        file=sys.stderr,
    )
    while time.monotonic() < deadline:
        if worker_procs:
            for i, p in enumerate(worker_procs):
                code = p.poll()
                if code is not None:
                    role = "verifier_worker" if i == 0 else "settlement"
                    raise RuntimeError(
                        f"worker process exited ({role}, code={code}) — check PYTHONPATH, "
                        f"`pip install -e agents`, Supabase, and EM_AGENT_PRIVATE_KEY in .env"
                    )
        last = _get_task(base, task_id)
        if predicate(last):
            return last
        st = last.get("status")
        elapsed = int(time.monotonic() - start)
        print(
            f"  ... polling: status={st!r} elapsed={elapsed}s (waiting for: {description})",
            file=sys.stderr,
        )
        time.sleep(poll_interval_sec)
    status = last.get("status")
    raise RuntimeError(
        f"timeout waiting for {description} (last status={status!r}, task_id={task_id})"
    )


def _worker_env() -> dict[str, str]:
    sep = os.pathsep
    pp = sep.join([str(_BACKEND.resolve()), str(_AGENTS.resolve())])
    env = dict(os.environ)
    env["PYTHONPATH"] = pp
    env["VERIFY_COMPLETES_CHAIN"] = "false"
    return env


def _spawn_workers(py: str) -> list[subprocess.Popen[Any]]:
    env = _worker_env()
    cmds: list[list[str]] = [
        [py, "-m", "emagents.verifier_worker"],
        [py, "-m", "emagents.settlement"],
    ]
    procs: list[subprocess.Popen[Any]] = []
    for cmd in cmds:
        procs.append(
            subprocess.Popen(
                cmd,
                cwd=str(REPO_ROOT),
                env=env,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        )
        print(f"spawned: {' '.join(cmd)}", file=sys.stderr)
    return procs


def _terminate_procs(procs: list[subprocess.Popen[Any]]) -> None:
    for p in procs:
        if p.poll() is None:
            p.terminate()
    for p in procs:
        try:
            p.wait(timeout=10)
        except subprocess.TimeoutExpired:
            p.kill()


def main() -> int:
    parser = argparse.ArgumentParser(
        description="E2E split flow: workers verify+settle (or --http-verify + settlement)."
    )
    parser.add_argument(
        "--base-url",
        default=os.environ.get("BACKEND_PUBLIC_URL", "http://127.0.0.1:8000"),
        help="FastAPI base URL",
    )
    parser.add_argument("--task-id", default="", help="Skip publish; use existing task_id")
    parser.add_argument("--bounty-usdc", type=float, default=2.0)
    parser.add_argument("--category", default="physical_presence")
    parser.add_argument("--deadline-hours", type=float, default=24.0)
    parser.add_argument("--title", default="E2E split-agent test")
    parser.add_argument(
        "--instructions",
        default="Created by scripts/test_agents_split_verify_flow.py",
    )
    parser.add_argument("--skip-health", action="store_true")
    parser.add_argument("--gps-lat", default="", help="Optional gps_lat (physical_presence)")
    parser.add_argument("--gps-lng", default="", help="Optional gps_lng")
    parser.add_argument("--taken-at", default="", help="Optional taken_at ISO8601")
    parser.add_argument(
        "--no-spawn-workers",
        action="store_true",
        help="Do not start verifier_worker / settlement (you must run them yourself).",
    )
    parser.add_argument(
        "--http-verify",
        action="store_true",
        help="POST /verify after submit (requires API VERIFY_COMPLETES_CHAIN=false); "
        "poll only for completed.",
    )
    parser.add_argument(
        "--poll-interval",
        type=float,
        default=3.0,
        help="Seconds between GET /tasks/{id} polls",
    )
    parser.add_argument(
        "--verified-timeout",
        type=float,
        default=600.0,
        help="Max seconds to wait for status=verified (worker mode)",
    )
    parser.add_argument(
        "--completed-timeout",
        type=float,
        default=600.0,
        help="Max seconds to wait for status=completed after verified",
    )
    args = parser.parse_args()

    req_pk = os.environ.get("PUBLISH_TEST_REQUESTER_PRIVATE_KEY", "").strip()
    if not req_pk:
        print("error: set PUBLISH_TEST_REQUESTER_PRIVATE_KEY in .env", file=sys.stderr)
        return 1

    ex_pk = os.environ.get("ACCEPT_FLOW_EXECUTOR_PRIVATE_KEY", "").strip() or req_pk
    executor_wallet = Web3.to_checksum_address(Account.from_key(ex_pk).address)

    base = args.base_url.rstrip("/")
    procs: list[subprocess.Popen[Any]] = []

    if not args.skip_health:
        _health_probe("API", f"{base}/health")
        fac = os.environ.get("X402_FACILITATOR_URL", "").strip().rstrip("/")
        if fac:
            _health_probe("facilitator", f"{fac}/healthz")

    try:
        if not args.no_spawn_workers:
            procs = _spawn_workers(sys.executable)
            time.sleep(2)

        task_id = args.task_id.strip()
        if not task_id:
            task_id = _publish_task(
                base=base,
                requester_pk=req_pk,
                bounty_usdc=args.bounty_usdc,
                category=args.category,
                deadline_hours=args.deadline_hours,
                title=args.title,
                instructions=args.instructions,
            )

        acc = _http_json(
            "POST",
            f"{base}/api/v1/tasks/{task_id}/accept",
            body={
                "executor_wallet": executor_wallet,
                "executor_erc8004_id": 0,
            },
            timeout=120,
        )
        print(f"accept: {json.dumps(acc)}", file=sys.stderr)

        png = base64.standard_b64decode(_MINIMAL_PNG_B64)
        form_fields: dict[str, str] = {}
        if args.gps_lat:
            form_fields["gps_lat"] = args.gps_lat
        if args.gps_lng:
            form_fields["gps_lng"] = args.gps_lng
        if args.taken_at:
            form_fields["taken_at"] = args.taken_at

        sub = _multipart_submit(
            f"{base}/api/v1/tasks/{task_id}/submit",
            file_bytes=png,
            filename="evidence.png",
            mime="image/png",
            fields=form_fields,
            timeout=180,
        )
        print(f"submit: {json.dumps(sub)}", file=sys.stderr)

        _maybe_approve_evidence_after_submit(base, task_id, req_pk)

        if not args.http_verify:
            print(
                "next: verifier_worker will pick up status=submitted (poll + pipeline + markVerified); "
                "then settlement releases. Progress logs every poll below — may take 30s–many minutes.",
                file=sys.stderr,
            )

        if args.http_verify:
            ver = _http_json(
                "POST",
                f"{base}/api/v1/tasks/{task_id}/verify",
                timeout=180,
            )
            print(f"verify (HTTP): {json.dumps(ver)}", file=sys.stderr)
            task = _wait_task(
                base=base,
                task_id=task_id,
                description="status completed (after HTTP verify + settlement)",
                predicate=lambda t: t.get("status") == "completed",
                timeout_sec=args.completed_timeout,
                poll_interval_sec=args.poll_interval,
                worker_procs=procs if procs else None,
            )
        else:
            _wait_task(
                base=base,
                task_id=task_id,
                description="status verified (verifier_worker)",
                predicate=lambda t: t.get("status") == "verified",
                timeout_sec=args.verified_timeout,
                poll_interval_sec=args.poll_interval,
                worker_procs=procs if procs else None,
            )
            print("observed status=verified", file=sys.stderr)
            task = _wait_task(
                base=base,
                task_id=task_id,
                description="status completed (settlement)",
                predicate=lambda t: t.get("status") == "completed",
                timeout_sec=args.completed_timeout,
                poll_interval_sec=args.poll_interval,
                worker_procs=procs if procs else None,
            )

        print(json.dumps(task, indent=2, default=str))
        if task.get("status") != "completed":
            print(f"error: expected completed, got {task.get('status')!r}", file=sys.stderr)
            return 1
        if not task.get("on_chain_tx_verify") or not task.get("on_chain_tx_release"):
            print(
                "error: expected on_chain_tx_verify and on_chain_tx_release on completed task",
                file=sys.stderr,
            )
            return 1
        print("success: split-agent flow completed with verify+release hashes", file=sys.stderr)
        return 0
    except (RuntimeError, URLError) as e:
        msg = str(e)
        print(f"error: {msg}", file=sys.stderr)
        if "403" in msg and "World ID verification required" in msg:
            print(
                "hint: set WORLD_ID_ACCEPT_ENFORCE=false in repo-root .env and restart FastAPI "
                "(or complete /register with World ID for the executor wallet).",
                file=sys.stderr,
            )
        if "timeout waiting" in msg.lower():
            print(
                "hint: ensure verifier_worker and settlement run with VERIFY_COMPLETES_CHAIN=false "
                "(use default spawn, or --no-spawn-workers and start them manually).",
                file=sys.stderr,
            )
        return 1
    finally:
        if procs:
            _terminate_procs(procs)
            print("terminated spawned workers", file=sys.stderr)


if __name__ == "__main__":
    raise SystemExit(main())
