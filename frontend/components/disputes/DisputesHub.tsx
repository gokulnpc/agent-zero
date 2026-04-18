"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAccount } from "wagmi";

import { Card } from "@/components/ui/Card";
import {
  fetchDisputes,
  type DisputeHubRow,
  type DisputeStatusApi,
} from "@/lib/api";
import { formatCategoryLabel } from "@/lib/task-styles";

function fmtBountyMicros(s: string | null | undefined): string {
  if (!s) return "—";
  try {
    const n = Number(s);
    if (!Number.isFinite(n)) return "—";
    return (n / 1_000_000).toLocaleString(undefined, { maximumFractionDigits: 2 });
  } catch {
    return "—";
  }
}

function fmtWhen(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  } catch {
    return "—";
  }
}

function shortWallet(w: string | null | undefined): string {
  if (!w || w.length < 12) return w || "—";
  return `${w.slice(0, 6)}…${w.slice(-4)}`;
}

function statusLabel(s: string | null | undefined): string {
  const x = (s || "").toLowerCase();
  const m: Record<string, string> = {
    open: "Open",
    under_review: "Under review",
    resolved_executor: "Resolved · executor",
    resolved_requester: "Resolved · requester",
    withdrawn: "Withdrawn",
  };
  return m[x] ?? (s || "—");
}

const STATUS_FILTERS: { id: "" | DisputeStatusApi; label: string }[] = [
  { id: "", label: "All statuses" },
  { id: "open", label: "Open" },
  { id: "under_review", label: "Review" },
  { id: "resolved_executor", label: "Exec. won" },
  { id: "resolved_requester", label: "Req. won" },
  { id: "withdrawn", label: "Withdrawn" },
];

export function DisputesHub() {
  const { address } = useAccount();
  const [scope, setScope] = useState<"mine" | "all">("all");
  const [statusFilter, setStatusFilter] = useState<"" | DisputeStatusApi>("");
  const [rows, setRows] = useState<DisputeHubRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const walletParam = useMemo(() => {
    if (scope !== "mine" || !address) return undefined;
    return address.toLowerCase();
  }, [scope, address]);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const st = statusFilter === "" ? undefined : statusFilter;
      const { disputes } = await fetchDisputes({
        wallet: walletParam ?? null,
        status: st,
        limit: 100,
      });
      setRows(disputes);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load disputes");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [walletParam, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (scope === "mine" && !address) {
      setScope("all");
    }
  }, [scope, address]);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setScope("all")}
            className={`rounded-[14px] border px-3.5 py-2.5 text-xs font-semibold ${
              scope === "all"
                ? "border-[rgba(182,242,74,0.3)] bg-[rgba(182,242,74,0.06)] text-[#cdf56a]"
                : "border-az-stroke-2 bg-white/[0.04] text-az-muted-2"
            }`}
          >
            All disputes
          </button>
          <button
            type="button"
            disabled={!address}
            onClick={() => setScope("mine")}
            className={`rounded-[14px] border px-3.5 py-2.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${
              scope === "mine"
                ? "border-[rgba(182,242,74,0.3)] bg-[rgba(182,242,74,0.06)] text-[#cdf56a]"
                : "border-az-stroke-2 bg-white/[0.04] text-az-muted-2"
            }`}
          >
            My disputes
          </button>
        </div>
        <div className="grow" />
      </div>

      <div className="mb-6 flex flex-wrap gap-2">
        {STATUS_FILTERS.map((f) => (
          <button
            key={f.id || "all"}
            type="button"
            onClick={() => setStatusFilter(f.id)}
            className={`rounded-full border px-3 py-1.5 text-[11px] font-semibold ${
              statusFilter === f.id
                ? "border-[rgba(182,242,74,0.35)] bg-[rgba(182,242,74,0.08)] text-[#cdf56a]"
                : "border-az-stroke-2 bg-white/[0.04] text-az-muted-2 hover:border-white/[0.12]"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {!address && (
        <p className="mb-4 text-sm text-az-muted-2">
          Connect a wallet to use <span className="text-az-text">My disputes</span> (filters rows where your wallet is
          the requester or executor on the linked task).
        </p>
      )}

      {loading && (
        <p className="mb-6 text-sm text-az-muted-2" aria-live="polite">
          Loading disputes…
        </p>
      )}
      {err && (
        <p className="mb-6 text-sm text-amber-300/90" role="alert">
          {err}
        </p>
      )}

      {!loading && !err && rows.length === 0 && (
        <p className="mb-8 text-sm text-az-muted-2">
          No dispute rows match these filters. Disputes appear here when recorded in Supabase (
          <code className="az-mono rounded bg-white/10 px-1">disputes</code> table).
        </p>
      )}

      {!loading && rows.length > 0 && (
        <Card className="overflow-hidden p-0">
          <div className="hidden grid-cols-[minmax(0,1.4fr)_100px_120px_minmax(0,1fr)_100px_88px] gap-2 border-b border-az-stroke px-5 py-3 text-[11px] font-semibold uppercase tracking-wide text-az-muted md:grid">
            <span>Task</span>
            <span>Category</span>
            <span>Status</span>
            <span>Reason</span>
            <span>Raised by</span>
            <span className="text-right">Created</span>
          </div>
          {rows.map((d) => (
            <div
              key={d.id}
              className="grid gap-3 border-b border-az-stroke px-5 py-4 text-sm last:border-b-0 md:grid-cols-[minmax(0,1.4fr)_100px_120px_minmax(0,1fr)_100px_88px] md:items-center"
            >
              <div className="min-w-0">
                <Link
                  href={`/tasks/${encodeURIComponent(d.task_id)}`}
                  className="font-semibold text-az-text underline-offset-2 hover:text-[#cdf56a] hover:underline"
                >
                  {d.task_title || d.task_id}
                </Link>
                <div className="az-mono mt-0.5 text-[11px] text-az-muted">
                  {d.task_id.length > 28 ? `${d.task_id.slice(0, 26)}…` : d.task_id}
                </div>
                <div className="mt-2 text-[11px] text-az-muted md:hidden">
                  Bounty {fmtBountyMicros(d.task_bounty_micros)} USDC ·{" "}
                  {(d.task_status || "—").replace(/_/g, " ")}
                </div>
              </div>
              <span className="text-xs text-az-muted-2 md:block">
                {d.task_category ? formatCategoryLabel(d.task_category) : "—"}
              </span>
              <span className="rounded-full border border-az-stroke bg-white/[0.04] px-2 py-0.5 text-[10px] font-bold uppercase text-az-muted-2 md:w-fit">
                {statusLabel(d.status)}
              </span>
              <p className="line-clamp-2 text-xs leading-relaxed text-az-muted-2 md:line-clamp-3">{d.reason || "—"}</p>
              <span className="az-mono text-[11px] text-az-muted md:block">{shortWallet(d.raised_by_wallet)}</span>
              <span className="text-right text-[11px] text-az-muted md:block">{fmtWhen(d.created_at)}</span>
            </div>
          ))}
        </Card>
      )}

      <p className="mt-6 text-xs text-az-muted">
        Data from <code className="az-mono rounded bg-white/10 px-1">GET /api/v1/disputes</code>. On-chain{" "}
        <code className="az-mono rounded bg-white/10 px-1">dispute()</code> without a matching Supabase row will not
        appear until a sync or manual insert exists.
      </p>
    </>
  );
}
