"""
Conversational assistant: read-only tools (get_task, list_my_tasks), optional task draft,
and pending_actions for client-side mutations (approve, dispute, verify).

Uses Gemini JSON mode; tools execute server-side with wallet-scoped access checks.
"""

from __future__ import annotations

import json
import logging
import urllib.error
import urllib.request
from typing import Any

from em_api.services.task_draft_llm import (
    _generate_content_endpoint,
    _parse_json_object,
    _ssl_context_for_outbound_https,
    validate_task_draft_dict,
)

logger = logging.getLogger(__name__)


def _gemini_json_response(
    *,
    system_instruction: str,
    contents: list[dict[str, Any]],
    api_key: str,
) -> dict[str, Any]:
    """POST generateContent with responseMimeType application/json; return parsed dict."""
    body = json.dumps(
        {
            "systemInstruction": {"parts": [{"text": system_instruction}]},
            "contents": contents,
            "generationConfig": {"responseMimeType": "application/json", "temperature": 0.25},
        }
    ).encode("utf-8")
    req = urllib.request.Request(
        _generate_content_endpoint().format(key=api_key),
        data=body,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    ssl_ctx = _ssl_context_for_outbound_https()
    try:
        with urllib.request.urlopen(req, timeout=90, context=ssl_ctx) as resp:
            raw = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        err_body = e.read().decode("utf-8", errors="replace")[:800]
        logger.warning("gemini assistant HTTP %s: %s", e.code, err_body)
        raise RuntimeError(f"gemini_http_{e.code}") from e

    try:
        text = raw["candidates"][0]["content"]["parts"][0]["text"]
    except (KeyError, IndexError, TypeError):
        raise RuntimeError("gemini_bad_response")
    if not isinstance(text, str):
        raise RuntimeError("gemini_bad_response")
    try:
        parsed = json.loads(text)
    except json.JSONDecodeError:
        parsed = _parse_json_object(text)
    if not isinstance(parsed, dict):
        raise RuntimeError("gemini_unparseable")
    return parsed


def _enrich_task_row(supa: Any, row: dict[str, Any]) -> dict[str, Any]:
    out = dict(row)
    aid = out.get("agent_id")
    if aid:
        ar = supa.table("agents").select("wallet").eq("id", str(aid)).single().execute()
        if ar.data:
            out["requester_wallet"] = ar.data.get("wallet")
    eid = out.get("executor_id")
    if eid:
        er = supa.table("executors").select("wallet").eq("id", str(eid)).single().execute()
        if er.data:
            out["executor_wallet"] = er.data.get("wallet")
    return out


def _compact_task(row: dict[str, Any]) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for k in (
        "task_id",
        "title",
        "status",
        "bounty_micros",
        "deadline_at",
        "updated_at",
        "created_at",
        "requester_wallet",
        "executor_wallet",
    ):
        if k in row:
            out[k] = row[k]
    instr = row.get("instructions")
    if isinstance(instr, str) and instr.strip():
        out["instructions_preview"] = instr.strip()[:600]
    return out


def _tool_get_task(supa: Any, task_id: str, wallet: str) -> dict[str, Any]:
    tid = (task_id or "").strip()
    if not tid.startswith("tk_"):
        return {"error": "invalid_task_id"}
    r = supa.table("tasks").select("*").eq("task_id", tid).single().execute()
    if not r.data:
        return {"error": "not_found"}
    row = _enrich_task_row(supa, dict(r.data))
    wl = wallet.lower().strip()
    rq = (row.get("requester_wallet") or "").lower().strip()
    ex = (row.get("executor_wallet") or "").lower().strip()
    if wl != rq and wl != ex:
        return {"error": "forbidden", "message": "Wallet is not the requester or executor for this task."}
    return {"task": _compact_task(row)}


def _tool_list_my_tasks(supa: Any, wallet: str, limit: int = 20) -> dict[str, Any]:
    w = wallet.lower().strip()
    ar = supa.table("agents").select("id").eq("wallet", w).limit(1).execute()
    if not ar.data:
        return {"tasks": [], "note": "No agent profile for this wallet yet (publish a task first)."}
    aid = ar.data[0]["id"]
    lim = max(1, min(int(limit or 20), 50))
    rows = (
        supa.table("tasks")
        .select("task_id,title,status,bounty_micros,deadline_at,updated_at,created_at")
        .eq("agent_id", aid)
        .order("updated_at", desc=True)
        .limit(lim)
        .execute()
    )
    return {"tasks": rows.data or [], "wallet": w}


def _execute_tool_calls(
    supa: Any,
    wallet: str,
    calls: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for tc in calls:
        name = (tc.get("name") or "").strip()
        args = tc.get("arguments") if isinstance(tc.get("arguments"), dict) else {}
        try:
            if name == "get_task":
                out.append({"name": name, "result": _tool_get_task(supa, str(args.get("task_id", "")), wallet)})
            elif name == "list_my_tasks":
                lim = args.get("limit", 20)
                out.append(
                    {
                        "name": name,
                        "result": _tool_list_my_tasks(supa, wallet, int(lim) if lim is not None else 20),
                    }
                )
            else:
                out.append({"name": name, "result": {"error": "unknown_tool"}})
        except Exception as e:
            out.append({"name": name, "result": {"error": str(e)[:200]}})
    return out


def _filter_pending_actions(supa: Any, wallet: str, actions: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Keep only actions the wallet may perform given current task state."""
    wl = wallet.lower().strip()
    gate = True  # default match API
    try:
        from em_api.config import settings as _s  # noqa: PLC0415

        gate = bool(_s.requester_approval_before_verify)
    except Exception:
        pass

    kept: list[dict[str, Any]] = []
    for a in actions:
        if not isinstance(a, dict):
            continue
        t = (a.get("type") or "").strip().lower().replace("-", "_")
        tid = (a.get("task_id") or "").strip()
        if not tid.startswith("tk_"):
            continue
        tr = supa.table("tasks").select("*").eq("task_id", tid).single().execute()
        if not tr.data:
            continue
        task = _enrich_task_row(supa, dict(tr.data))
        st = str(task.get("status") or "")
        rq = (task.get("requester_wallet") or "").lower().strip()
        ex = (task.get("executor_wallet") or "").lower().strip()
        is_req = wl == rq
        is_exe = wl == ex

        if t == "approve_evidence":
            if gate and st == "awaiting_requester_review" and is_req:
                kept.append({"type": "approve_evidence", "task_id": tid})
        elif t == "open_dispute":
            reason = str(a.get("reason") or "").strip()
            if len(reason) < 3:
                continue
            if st in ("submitted", "verified", "awaiting_requester_review") and (is_req or is_exe):
                kept.append({"type": "open_dispute", "task_id": tid, "reason": reason[:500]})
        elif t in ("verify_release", "verify"):
            if st == "submitted":
                kept.append({"type": "verify_release", "task_id": tid})
        elif t == "accept_task":
            if st == "published" and is_exe:
                kept.append({"type": "accept_task", "task_id": tid})
    return kept


def assistant_chat_turn(
    *,
    messages: list[dict[str, str]],
    requester_wallet: str,
    supa: Any,
    api_key: str,
) -> dict[str, Any]:
    """
    Run assistant with optional tool loop (max one tool round), then validate draft/pending_actions.

    Response keys align with frontend AssistantChatResponse.
    """
    wallet = requester_wallet.strip()
    if not wallet.startswith("0x"):
        raise ValueError("invalid wallet")

    schema = json.dumps(
        {
            "assistant_message": "string",
            "needs_clarification": "boolean",
            "draft": "object|null (task creation — same fields as draft-chat)",
            "tool_calls": "array of {name: get_task|list_my_tasks, arguments: object}",
            "pending_actions": "array of {type: approve_evidence|open_dispute|verify_release|accept_task, task_id, reason?}",
        }
    )

    system_1 = (
        "You are the Execution Market assistant on opBNB Testnet only. Never ask which chain.\n"
        f"The user's wallet (requester context) is: {wallet}\n"
        "When they ask about tasks, status, applicants, deadlines, or mention a tk_ id, use tool_calls:\n"
        "- get_task: arguments {task_id}\n"
        "- list_my_tasks: arguments {limit?: number}\n"
        "When they want to create a market task, fill draft (categories: physical_presence, knowledge_access, "
        "human_authority, agent_to_agent, simple_action) with bounty_usdc, instructions, etc.\n"
        "When they clearly ask to approve evidence, open a dispute, run verify/release, or accept as executor, "
        "add pending_actions with task_id from context or tools — do not invent task ids.\n"
        "open_dispute must include non-empty reason (min 3 chars).\n"
        "Reply with ONLY valid JSON matching: "
        + schema
    )

    contents = []
    for m in messages:
        role = m.get("role", "user")
        content = (m.get("content") or "").strip()
        if not content:
            continue
        if role == "assistant":
            contents.append({"role": "model", "parts": [{"text": content}]})
        else:
            contents.append({"role": "user", "parts": [{"text": content}]})

    if not contents:
        return {
            "assistant_message": "Ask about your tasks (say list my tasks), a task id (tk_…), or describe a new task.",
            "needs_clarification": True,
            "draft": None,
            "pending_actions": [],
        }

    parsed = _gemini_json_response(system_instruction=system_1, contents=contents, api_key=api_key)

    tool_calls = parsed.get("tool_calls")
    if isinstance(tool_calls, list) and tool_calls:
        results = _execute_tool_calls(supa, wallet, [x for x in tool_calls if isinstance(x, dict)])
        follow = (
            "Tool results (JSON):\n"
            + json.dumps(results, default=str)[:12000]
            + "\n\nWrite a concise assistant_message summarizing this for the user. "
            "If they were creating a task, include draft if appropriate. "
            "Include pending_actions only if user intent matches. "
            "Return ONLY JSON: "
            '{"assistant_message":"...","needs_clarification":false,"draft":null,"pending_actions":[]}'
        )
        contents2 = contents + [{"role": "user", "parts": [{"text": follow}]}]
        parsed = _gemini_json_response(
            system_instruction="Summarize tool results; output JSON only with keys assistant_message, needs_clarification, draft, pending_actions.",
            contents=contents2,
            api_key=api_key,
        )

    assistant_message = parsed.get("assistant_message")
    if not isinstance(assistant_message, str) or not assistant_message.strip():
        assistant_message = "I could not produce a reply. Try rephrasing."

    needs_clarification = bool(parsed.get("needs_clarification", False))

    draft_out: dict[str, Any] | None = None
    raw_draft = parsed.get("draft")
    if isinstance(raw_draft, dict):
        vd, err = validate_task_draft_dict(raw_draft)
        if vd is not None:
            draft_out = vd
        elif err:
            logger.debug("assistant draft validation: %s", err)

    pending_raw = parsed.get("pending_actions")
    pending_list: list[dict[str, Any]] = []
    if isinstance(pending_raw, list):
        pending_list = _filter_pending_actions(supa, wallet, [x for x in pending_raw if isinstance(x, dict)])

    return {
        "assistant_message": assistant_message.strip()[:12000],
        "needs_clarification": needs_clarification,
        "draft": draft_out,
        "pending_actions": pending_list,
    }
