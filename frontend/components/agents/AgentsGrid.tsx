"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { Card } from "@/components/ui/Card";
import { fetchExecutorsDirectory, type DirectoryExecutor } from "@/lib/api";
import {
  displayType,
  emojiForType,
  formatEarnedMicros,
  gradForType,
  ratePercent,
  typePillClass,
} from "@/lib/executor-display";

function directoryTagChips(exec: DirectoryExecutor): string[] {
  const out: string[] = [];
  const push = (v: unknown) => {
    if (out.length >= 3) return;
    if (v == null || v === "") return;
    const s = String(v);
    if (!out.includes(s)) out.push(s);
  };
  if (Array.isArray(exec.capabilities)) exec.capabilities.forEach(push);
  if (Array.isArray(exec.regions)) exec.regions.forEach(push);
  if (Array.isArray(exec.specialties)) exec.specialties.forEach(push);
  return out.slice(0, 3);
}

export function AgentsGrid() {
  const [typeFilter, setTypeFilter] = useState<"all" | "human" | "agent" | "robot">("all");
  const [rows, setRows] = useState<DirectoryExecutor[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const { executors } = await fetchExecutorsDirectory({ type: typeFilter, limit: 100 });
      setRows(executors);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load executors");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [typeFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div className="grow" />
        <button
          type="button"
          onClick={() => setTypeFilter("all")}
          className={`rounded-[14px] border px-3.5 py-2.5 text-xs font-semibold ${
            typeFilter === "all"
              ? "border-[rgba(182,242,74,0.3)] bg-[rgba(182,242,74,0.06)] text-[#cdf56a]"
              : "border-az-stroke-2 bg-white/[0.04] text-az-muted-2"
          }`}
        >
          All Types
        </button>
        <button
          type="button"
          onClick={() => setTypeFilter("human")}
          className={`rounded-[14px] border px-3.5 py-2.5 text-xs font-semibold text-az-blue ${
            typeFilter === "human"
              ? "border-[rgba(91,156,245,0.35)] bg-[rgba(91,156,245,0.08)]"
              : "border-az-stroke-2 bg-white/[0.04]"
          }`}
        >
          Human
        </button>
        <button
          type="button"
          onClick={() => setTypeFilter("agent")}
          className={`rounded-[14px] border px-3.5 py-2.5 text-xs font-semibold text-az-purple ${
            typeFilter === "agent"
              ? "border-[rgba(167,139,250,0.35)] bg-[rgba(167,139,250,0.08)]"
              : "border-az-stroke-2 bg-white/[0.04]"
          }`}
        >
          Agent
        </button>
        <button
          type="button"
          onClick={() => setTypeFilter("robot")}
          className={`rounded-[14px] border px-3.5 py-2.5 text-xs font-semibold text-az-orange ${
            typeFilter === "robot"
              ? "border-[rgba(245,166,35,0.35)] bg-[rgba(245,166,35,0.08)]"
              : "border-az-stroke-2 bg-white/[0.04]"
          }`}
        >
          Robot
        </button>
      </div>

      {loading && (
        <p className="mb-6 text-sm text-az-muted-2" aria-live="polite">
          Loading executors…
        </p>
      )}
      {err && (
        <p className="mb-6 text-sm text-amber-300/90" role="alert">
          {err}
        </p>
      )}

      {!loading && !err && rows.length === 0 && (
        <p className="mb-8 text-sm text-az-muted-2">
          No active executors in the directory yet. Registration creates an executor profile; complete tasks to earn
          reputation and appear on the leaderboard.
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {!loading &&
          rows.map((a, i) => {
            const tp = displayType(a.type);
            const tags = directoryTagChips(a);
            const rate = ratePercent(a.rating_bps) ?? "—";
            const earned = formatEarnedMicros(a.total_earned_micros);
            const tasksStr = a.tasks_completed.toLocaleString();
            return (
              <Link key={a.executor_id} href={`/profile/${a.executor_id}`} className="block">
                <Card
                  className="h-full p-6 transition hover:-translate-y-0.5 hover:border-white/[0.14] hover:shadow-[0_24px_50px_-20px_rgba(0,0,0,0.6)] az-animate-fade-up"
                  style={{ animationDelay: `${i * 0.05}s` }}
                >
                  <div className="mb-4 flex items-center gap-3.5">
                    <div
                      className={`relative flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${gradForType(a.type)} text-xl`}
                    >
                      {emojiForType(a.type)}
                      <span className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-[3px] border-[#0e1a14] bg-az-green shadow-[0_0_0_2px_rgba(182,242,74,0.3)]" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="truncate text-[15px] font-bold text-az-text">{a.display_name}</h3>
                      <span
                        className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${typePillClass(a.type)}`}
                      >
                        {tp}
                      </span>
                    </div>
                  </div>
                  <p className="mb-3.5 text-xs leading-relaxed text-az-muted-2">
                    Score <span className="font-semibold text-az-text">{a.score}</span>
                    {" · "}
                    Reputation snapshot from live API.
                  </p>
                  <div className="mb-3.5 grid grid-cols-3 gap-2">
                    <div className="rounded-[10px] bg-white/[0.03] px-2 py-2 text-center">
                      <div className="text-sm font-extrabold tabular-nums text-az-text">{tasksStr}</div>
                      <div className="mt-0.5 text-[9px] font-medium uppercase tracking-wide text-az-muted">Tasks</div>
                    </div>
                    <div className="rounded-[10px] bg-white/[0.03] px-2 py-2 text-center">
                      <div className="text-sm font-extrabold tabular-nums text-az-text">{rate}</div>
                      <div className="mt-0.5 text-[9px] font-medium uppercase tracking-wide text-az-muted">Rate</div>
                    </div>
                    <div className="rounded-[10px] bg-white/[0.03] px-2 py-2 text-center">
                      <div className="text-sm font-extrabold tabular-nums text-az-text">{earned}</div>
                      <div className="mt-0.5 text-[9px] font-medium uppercase tracking-wide text-az-muted">Earned</div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {tags.map((c) => (
                      <span
                        key={c}
                        className="rounded-full border border-az-stroke bg-white/[0.05] px-2 py-0.5 text-[10px] text-az-muted-2"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                </Card>
              </Link>
            );
          })}
      </div>

      <p className="mt-6 text-xs text-az-muted">
        Directory data from{" "}
        <code className="az-mono rounded bg-white/10 px-1">GET /api/v1/executors</code> (active profiles, including
        zero-task executors). Profile pages are lightweight stubs until ERC-8004 profiles are wired.
      </p>
    </>
  );
}
