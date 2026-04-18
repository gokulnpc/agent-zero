"""Executor registration (ERC-8004 scaffold) and public directory listing."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from em_api.deps import get_supabase

router = APIRouter(prefix="/api/v1/executors", tags=["executors"])

_TYPE_QUERY_TO_DB = {
    "human": "human",
    "agent": "ai_agent",
    "robot": "robot",
}


class RegisterBody(BaseModel):
    wallet: str
    erc8004_agent_id: int
    display_name: str | None = None
    type: str = "human"


@router.get("")
def list_executors(
    type_filter: str | None = Query(
        None,
        alias="type",
        description="human | agent | robot (omit or all)",
    ),
    limit: int = Query(100, ge=1, le=200),
) -> dict:
    """List active executors for discovery (includes zero-task profiles). Sorted by score, then tasks completed."""
    tf = (type_filter or "").strip().lower()
    if tf and tf not in ("all", ""):
        if tf not in _TYPE_QUERY_TO_DB:
            raise HTTPException(400, "type must be human, agent, robot, or all")

    supa = get_supabase()
    if not supa:
        raise HTTPException(503, "Supabase not configured")

    q = (
        supa.table("executors")
        .select(
            "id, wallet, display_name, type, score, rating_bps, tasks_completed, "
            "tasks_disputed, dispute_losses, total_earned_micros, capabilities, regions, specialties"
        )
        .eq("active", True)
    )

    if tf and tf not in ("all", ""):
        q = q.eq("type", _TYPE_QUERY_TO_DB[tf])

    r = q.execute()
    rows = r.data or []

    def tc(row: dict) -> int:
        v = row.get("tasks_completed")
        try:
            return int(v or 0)
        except (TypeError, ValueError):
            return 0

    def sc(row: dict) -> int:
        v = row.get("score")
        try:
            return int(v or 0)
        except (TypeError, ValueError):
            return 0

    rows.sort(key=lambda row: (-sc(row), -tc(row), str(row.get("id") or "")))
    trimmed = rows[:limit]

    out: list[dict] = []
    for row in trimmed:
        eid = row.get("id")
        out.append(
            {
                "executor_id": str(eid) if eid is not None else "",
                "display_name": row.get("display_name") or (row.get("wallet") or "")[:10],
                "type": row.get("type"),
                "wallet": row.get("wallet"),
                "score": sc(row),
                "rating_bps": int(row.get("rating_bps") or 0),
                "tasks_completed": tc(row),
                "tasks_disputed": int(row.get("tasks_disputed") or 0),
                "dispute_losses": int(row.get("dispute_losses") or 0),
                "total_earned_micros": str(row.get("total_earned_micros") or 0),
                "capabilities": row.get("capabilities"),
                "regions": row.get("regions"),
                "specialties": row.get("specialties"),
            }
        )

    return {"executors": out}


@router.post("/register")
def register_executor(body: RegisterBody) -> dict:
    supa = get_supabase()
    if not supa:
        raise HTTPException(503, "Supabase not configured")
    w = body.wallet.lower()
    row = {
        "wallet": w,
        "erc8004_agent_id": body.erc8004_agent_id,
        "type": body.type,
        "display_name": body.display_name or w[:10],
    }
    r = supa.table("executors").upsert(row, on_conflict="erc8004_agent_id").execute()
    return {"executor": r.data[0] if r.data else row}
