"""Shared verify pipeline + DB updates for FastAPI routes and Verifier worker."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from em_api.config import Settings
from em_api.constants import REP_COMPLETION_DELTA_SCORE
from em_api.services.chain import ChainService
from em_api.services.verification import run_pipeline


def evidence_dict_from_items(category: str, items: list[dict]) -> dict[str, Any]:
    ordered = sorted(items, key=lambda x: int(x.get("item_index", 0)))
    urls = [str(it.get("greenfield_url", "")) for it in ordered if it.get("greenfield_url")]
    if category == "knowledge_access":
        return {"document_url": urls[0] if urls else None}
    first = ordered[0] if ordered else {}
    lat = first.get("exif_gps_lat")
    lng = first.get("exif_gps_lng")
    ts = first.get("exif_timestamp")
    out: dict[str, Any] = {"photo_urls": urls, "gps_lat": lat, "gps_lng": lng}
    if ts is not None:
        out["taken_at"] = ts if isinstance(ts, str) else str(ts)
    return out


def record_completion_reputation(supa: Any, task_id: str, task: dict[str, Any], release_tx: str) -> None:
    executor_id = task.get("executor_id")
    if not executor_id:
        return
    category = task.get("category") or ""
    bounty_micros = int(task.get("bounty_micros") or 0)
    ex_r = (
        supa.table("executors")
        .select("erc8004_agent_id")
        .eq("id", executor_id)
        .single()
        .execute()
    )
    if not ex_r.data:
        return
    erc = ex_r.data["erc8004_agent_id"]
    existing = (
        supa.table("reputation_events")
        .select("id")
        .eq("source_task_id", task_id)
        .eq("event_type", "completion")
        .limit(1)
        .execute()
    )
    if existing.data:
        return
    supa.table("reputation_events").insert(
        {
            "executor_id": executor_id,
            "erc8004_agent_id": erc,
            "event_type": "completion",
            "delta_score": REP_COMPLETION_DELTA_SCORE,
            "source_task_id": task_id,
            "source_category": category,
            "earned_micros": bounty_micros,
            "on_chain_tx": release_tx or "",
        }
    ).execute()


def process_verify_for_task(
    *,
    supa: Any,
    chain: ChainService,
    settings: Settings,
    task_id: str,
) -> dict[str, Any]:
    """
    Run L1/L2 pipeline, markVerified; optionally release + completed + reputation.
    """
    tr = supa.table("tasks").select("*").eq("task_id", task_id).single().execute()
    if not tr.data:
        return {"ok": False, "error": "task not found"}
    task = tr.data
    st = task.get("status")
    if st in ("verified", "completed"):
        return {"ok": True, "skipped": True, "status": st}

    category = task["category"]

    ev_row = (
        supa.table("evidence")
        .select("id")
        .eq("task_id", task_id)
        .order("submitted_at", desc=True)
        .limit(1)
        .execute()
    )
    if not ev_row.data:
        return {"ok": False, "error": "no evidence to verify"}
    evidence_id = ev_row.data[0]["id"]
    items_r = supa.table("evidence_items").select("*").eq("evidence_id", evidence_id).execute()
    items = items_r.data or []
    ev_dict = evidence_dict_from_items(category, items)

    gemini_key = settings.gemini_api_key.strip() if settings.gemini_api_key else None
    pipeline = run_pipeline(category, ev_dict, gemini_key)
    if not pipeline.passed:
        supa.table("verifications").insert(
            {
                "task_id": task_id,
                "evidence_id": evidence_id,
                "level": pipeline.final_level,
                "passed": False,
                "confidence": None,
                "reason": pipeline.reason,
                "raw": pipeline.details,
            }
        ).execute()
        return {"ok": False, "error": f"verification failed: {pipeline.reason}"}

    txv = chain.mark_verified(task_id)
    chain.wait_for_transaction(txv)
    now = datetime.now(timezone.utc).isoformat()
    level_db = pipeline.final_level if pipeline.final_level in (
        "l1_auto",
        "l2_ai",
        "l3_agent",
        "l4_arbitration",
    ) else "l2_ai"

    if settings.verify_completes_chain:
        txr = chain.release(task_id)
        supa.table("tasks").update(
            {
                "status": "completed",
                "verified_at": now,
                "settled_at": now,
                "on_chain_tx_verify": txv,
                "on_chain_tx_release": txr,
            }
        ).eq("task_id", task_id).execute()
        supa.table("verifications").insert(
            {
                "task_id": task_id,
                "evidence_id": evidence_id,
                "level": level_db,
                "passed": True,
                "confidence": 1.0,
                "reason": pipeline.reason,
                "raw": pipeline.details,
            }
        ).execute()
        record_completion_reputation(supa, task_id, task, txr or "")
        return {
            "ok": True,
            "on_chain_tx_verify": txv,
            "on_chain_tx_release": txr,
        }

    supa.table("tasks").update(
        {
            "status": "verified",
            "verified_at": now,
            "on_chain_tx_verify": txv,
        }
    ).eq("task_id", task_id).execute()
    supa.table("verifications").insert(
        {
            "task_id": task_id,
            "evidence_id": evidence_id,
            "level": level_db,
            "passed": True,
            "confidence": 1.0,
            "reason": pipeline.reason,
            "raw": pipeline.details,
        }
    ).execute()
    return {"ok": True, "on_chain_tx_verify": txv, "on_chain_tx_release": None}
