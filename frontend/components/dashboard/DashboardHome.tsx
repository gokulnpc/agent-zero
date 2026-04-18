"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import { Card } from "@/components/ui/Card";
import {
  fetchDashboardOverview,
  type DashboardOverview,
  type DashboardVolumeRange,
} from "@/lib/api";
import { PillGroup } from "@/components/ui/PillGroup";

const CAT_STYLE: Record<string, { color: string; bar: string }> = {
  physical_presence: { color: "var(--green-soft)", bar: "var(--green)" },
  knowledge_access: { color: "var(--blue)", bar: "var(--blue)" },
  human_authority: { color: "var(--orange)", bar: "var(--orange)" },
  simple_action: { color: "var(--red)", bar: "var(--red)" },
  digital_physical: { color: "var(--purple)", bar: "var(--purple)" },
};

function formatUsdFromMicros(s: string): string {
  const n = Number(s);
  if (!Number.isFinite(n)) return "—";
  const usd = n / 1_000_000;
  if (usd >= 1_000_000) return `$${(usd / 1_000_000).toFixed(1)}M`;
  if (usd >= 1000) return `$${(usd / 1000).toFixed(1)}K`;
  return `$${usd.toFixed(usd >= 100 ? 0 : 1)}`;
}

function fmtAvgMinutes(m: number | null | undefined): string {
  if (m == null || !Number.isFinite(m)) return "—";
  if (m < 60) return `${m.toFixed(1)}m`;
  return `${(m / 60).toFixed(1)}h`;
}

function relTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  const d = Date.now() - t;
  const m = Math.floor(d / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h} hr ago`;
  const days = Math.floor(h / 24);
  return `${days}d ago`;
}

function fmtBountySigned(micros: string, positive: boolean): string {
  const n = Number(micros);
  if (!Number.isFinite(n)) return "—";
  const v = n / 1_000_000;
  const s = v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${positive ? "+" : "−"}${s} USDC`;
}

function executorEmoji(type: string | null | undefined): string {
  const t = (type || "").toLowerCase();
  if (t === "human") return "👤";
  if (t === "robot") return "🦿";
  if (t === "ai_agent") return "🤖";
  return "🤖";
}

function executorPillClass(type: string | null | undefined): string {
  const t = (type || "").toLowerCase();
  if (t === "human") return "bg-[rgba(91,156,245,0.15)] text-az-blue";
  if (t === "robot") return "bg-[rgba(245,166,35,0.15)] text-az-orange";
  return "bg-[rgba(167,139,250,0.15)] text-az-purple";
}

function StatCard({
  icon,
  label,
  value,
  deltaPct,
  iconBg,
  delay,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  deltaPct: number | null | undefined;
  iconBg: string;
  delay: string;
}) {
  const showDelta = deltaPct != null && Number.isFinite(deltaPct);
  const changeUp = (deltaPct ?? 0) >= 0;
  const changeStr = showDelta ? `${deltaPct! > 0 ? "+" : ""}${deltaPct}%` : "";

  return (
    <div
      className="az-card az-animate-fade-up relative overflow-hidden p-5"
      style={{ animationDelay: delay }}
    >
      <div className={`absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-xl ${iconBg}`}>
        {icon}
      </div>
      <div className="mb-2.5 text-xs font-medium text-az-muted-2">{label}</div>
      <div className="text-[28px] font-extrabold tracking-tight text-az-text [font-variant-numeric:tabular-nums]">
        {value}
      </div>
      {showDelta ? (
        <span
          className={`mt-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
            changeUp ? "bg-[rgba(182,242,74,0.15)] text-[#cdf56a]" : "bg-[rgba(239,74,122,0.15)] text-az-red"
          }`}
        >
          {changeUp ? <ArrowUp /> : <ArrowDown />}
          {changeStr}
        </span>
      ) : null}
    </div>
  );
}

function ArrowUp() {
  return (
    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M12 19V5M5 12l7-7 7 7" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

function ArrowDown() {
  return (
    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M12 5v14M5 12l7 7 7-7" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

function TaskVolumeChart({ points }: { points: { label: string; count: number }[] }) {
  const w = 680;
  const h = 200;
  const pt = 16;
  const pb = 28;
  const pl = 12;
  const pr = 12;
  const innerW = w - pl - pr;
  const innerH = h - pt - pb;
  const n = points.length;

  const { lineD, areaD, lastX, lastY } = useMemo(() => {
    const nn = points.length;
    const mx = Math.max(...points.map((p) => p.count), 1);
    if (nn === 0) {
      return { lineD: "", areaD: "", lastX: 0, lastY: pb + innerH };
    }
    const xs = points.map((_, i) => pl + (nn === 1 ? innerW / 2 : (i / Math.max(nn - 1, 1)) * innerW));
    const ys = points.map((p) => pb + innerH - (p.count / mx) * innerH);
    let line = `M ${xs[0]},${ys[0]}`;
    for (let i = 1; i < nn; i++) {
      line += ` L ${xs[i]},${ys[i]}`;
    }
    const area = `${line} L ${xs[nn - 1]},${pb + innerH} L ${xs[0]},${pb + innerH} Z`;
    return { lineD: line, areaD: area, lastX: xs[nn - 1], lastY: ys[nn - 1] };
  }, [points, innerH, innerW, pb, pl]);

  const labelEvery = n > 14 ? Math.ceil(n / 8) : 1;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-[200px] w-full" aria-hidden>
      <defs>
        <linearGradient id="areaG" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#b6f24a" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#b6f24a" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g stroke="rgba(255,255,255,0.04)" strokeDasharray="3 5">
        <line x1="0" x2={w} y1={pb + innerH * 0.75} y2={pb + innerH * 0.75} />
        <line x1="0" x2={w} y1={pb + innerH * 0.5} y2={pb + innerH * 0.5} />
        <line x1="0" x2={w} y1={pb + innerH * 0.25} y2={pb + innerH * 0.25} />
      </g>
      {areaD ? <path d={areaD} fill="url(#areaG)" /> : null}
      {lineD ? (
        <path d={lineD} fill="none" stroke="#c9f56a" strokeWidth="2.5" strokeLinecap="round" />
      ) : (
        <path
          d={`M ${pl},${pb + innerH} L ${pl + innerW},${pb + innerH}`}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="2"
        />
      )}
      {n > 0 ? (
        <>
          <circle cx={lastX} cy={lastY} r="4" fill="#c9f56a" />
          <circle cx={lastX} cy={lastY} r="8" fill="#c9f56a" fillOpacity="0.25" />
        </>
      ) : null}
      <g fill="var(--muted)" fontSize="10" fontFamily="var(--font-manrope), sans-serif">
        {points.map((p, i) => {
          if (i % labelEvery !== 0 && i !== n - 1) return null;
          const x = pl + (n === 1 ? innerW / 2 : (i / Math.max(n - 1, 1)) * innerW);
          return (
            <text key={`${p.label}-${i}`} x={Math.min(w - 24, Math.max(12, x - 14))} y={h - 6}>
              {p.label}
            </text>
          );
        })}
      </g>
    </svg>
  );
}

function ActivityRow({
  dotClass,
  icon,
  title,
  sub,
  amount,
  positive,
}: {
  dotClass: string;
  icon: ReactNode;
  title: string;
  sub: string;
  amount: string;
  positive: boolean;
}) {
  return (
    <div className="flex items-center gap-3 border-b border-az-stroke py-2.5 last:border-b-0">
      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] ${dotClass}`}>{icon}</div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px] font-semibold text-az-text">{title}</div>
        <div className="text-[11px] text-az-muted">{sub}</div>
      </div>
      <div
        className={`shrink-0 text-right text-[13px] font-semibold [font-variant-numeric:tabular-nums] ${
          positive ? "text-[#cdf56a]" : "text-az-red"
        }`}
      >
        {amount}
      </div>
    </div>
  );
}

function AgentRow({
  emoji,
  name,
  typeDisplay,
  typeClass,
}: {
  emoji: string;
  name: string;
  typeDisplay: string;
  typeClass: string;
}) {
  return (
    <div className="flex items-center gap-2.5 border-b border-az-stroke py-2.5 last:border-b-0">
      <div className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-gradient-to-br from-[#14f195] to-[#9945ff] text-[13px]">
        {emoji}
      </div>
      <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-az-text">{name}</span>
      <span
        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${typeClass}`}
      >
        {typeDisplay}
      </span>
      <span className="h-2 w-2 shrink-0 rounded-full bg-az-green shadow-[0_0_0_3px_rgba(182,242,74,0.2)]" />
    </div>
  );
}

function settlementIcon(category: string | null | undefined) {
  const c = (category || "").toLowerCase();
  const stroke =
    c === "physical_presence"
      ? "var(--green)"
      : c === "knowledge_access"
        ? "var(--blue)"
        : c === "human_authority"
          ? "var(--orange)"
          : c === "simple_action"
            ? "var(--red)"
            : "var(--purple)";
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4">
      <path d="M22 11.08V12a10 10 0 11-5.93-9.14" stroke={stroke} strokeWidth="2" />
      <path d="M22 4L12 14.01l-3-3" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function settlementDot(category: string | null | undefined): string {
  const c = (category || "").toLowerCase();
  if (c === "physical_presence") return "bg-[var(--green-dim)]";
  if (c === "knowledge_access") return "bg-[rgba(91,156,245,0.12)]";
  if (c === "human_authority") return "bg-[rgba(245,166,35,0.12)]";
  if (c === "simple_action") return "bg-[rgba(239,74,122,0.12)]";
  return "bg-[rgba(167,139,250,0.12)]";
}

export function DashboardHome() {
  const [volumeRange, setVolumeRange] = useState<DashboardVolumeRange>("7d");
  const [data, setData] = useState<DashboardOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const o = await fetchDashboardOverview({ volumeRange });
      setData(o);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load dashboard");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [volumeRange]);

  useEffect(() => {
    void load();
  }, [load]);

  const kpis = data?.kpis;

  return (
    <>
      {error ? (
        <p className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200 [text-wrap:pretty]">
          {error}
        </p>
      ) : null}

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          delay="0.05s"
          label="Tasks Completed"
          value={loading ? "…" : (kpis?.tasks_completed ?? 0).toLocaleString()}
          deltaPct={kpis?.tasks_completed_delta_pct ?? null}
          iconBg="bg-[var(--green-dim)]"
          icon={
            <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5">
              <path d="M9 11l3 3L22 4" stroke="var(--green)" strokeWidth="2" strokeLinecap="round" />
              <path
                d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"
                stroke="var(--green)"
                strokeWidth="1.8"
              />
            </svg>
          }
        />
        <StatCard
          delay="0.1s"
          label="Active Agents"
          value={loading ? "…" : (kpis?.active_executors ?? 0).toLocaleString()}
          deltaPct={kpis?.active_executors_delta_pct ?? null}
          iconBg="bg-[rgba(91,156,245,0.12)]"
          icon={
            <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5">
              <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" stroke="var(--blue)" strokeWidth="1.8" />
              <circle cx="9" cy="7" r="4" stroke="var(--blue)" strokeWidth="1.8" />
              <path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" stroke="var(--blue)" strokeWidth="1.8" />
            </svg>
          }
        />
        <StatCard
          delay="0.15s"
          label="Avg Completion"
          value={loading ? "…" : fmtAvgMinutes(kpis?.avg_completion_minutes)}
          deltaPct={kpis?.avg_completion_delta_pct ?? null}
          iconBg="bg-[rgba(167,139,250,0.12)]"
          icon={
            <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5">
              <circle cx="12" cy="12" r="10" stroke="var(--purple)" strokeWidth="1.8" />
              <path d="M12 6v6l4 2" stroke="var(--purple)" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          }
        />
        <StatCard
          delay="0.2s"
          label="USDC Volume (24h)"
          value={loading ? "…" : formatUsdFromMicros(kpis?.usdc_volume_24h_micros ?? "0")}
          deltaPct={kpis?.usdc_volume_24h_delta_pct ?? null}
          iconBg="bg-[rgba(245,166,35,0.12)]"
          icon={
            <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5">
              <path
                d="M12 1v4M12 19v4M4.22 4.22l2.83 2.83M16.95 16.95l2.83 2.83M1 12h4M19 12h4M4.22 19.78l2.83-2.83M16.95 7.05l2.83-2.83"
                stroke="var(--orange)"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          }
        />
      </div>

      <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2 az-animate-fade-up" style={{ animationDelay: "0.25s" }}>
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-[15px] font-bold text-az-text">Task Volume</h3>
            <PillGroup
              initialId="7d"
              options={[
                { id: "24h", label: "24H" },
                { id: "7d", label: "7D" },
                { id: "30d", label: "30D" },
                { id: "all", label: "ALL" },
              ]}
              onChange={(id) => {
                if (id === "24h" || id === "7d" || id === "30d" || id === "all") {
                  setVolumeRange(id);
                }
              }}
            />
          </div>
          <TaskVolumeChart points={data?.task_volume ?? []} />
          <p className="mt-2 text-[11px] text-az-muted">
            Tasks created · range {volumeRange.toUpperCase()} · Supabase snapshot
          </p>
        </Card>

        <Card className="p-5 az-animate-fade-up" style={{ animationDelay: "0.3s" }}>
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-[15px] font-bold text-az-text">By Category</h3>
          </div>
          <div className="pt-1">
            {loading ? (
              <p className="text-sm text-az-muted-2">Loading…</p>
            ) : (data?.category_distribution?.length ?? 0) === 0 ? (
              <p className="text-sm text-az-muted-2">No tasks yet.</p>
            ) : (
              data!.category_distribution.map((row) => {
                const st = CAT_STYLE[row.category] ?? {
                  color: "var(--muted)",
                  bar: "rgba(255,255,255,0.25)",
                };
                return (
                  <div key={row.category} className="flex items-center gap-3 py-2.5">
                    <span className="min-w-[120px] text-xs font-semibold" style={{ color: st.color }}>
                      {row.label}
                    </span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                      <div
                        className="h-full rounded-full transition-[width] duration-500"
                        style={{ width: `${Math.min(row.pct, 100)}%`, background: st.bar }}
                      />
                    </div>
                    <span className="min-w-[36px] text-right text-xs text-az-muted-2 [font-variant-numeric:tabular-nums]">
                      {row.pct.toFixed(1)}%
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-5 az-animate-fade-up" style={{ animationDelay: "0.35s" }}>
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-[15px] font-bold text-az-text">Recent Settlements</h3>
            <Link href="/tasks" className="text-xs font-semibold text-[#cdf56a] hover:underline">
              See all →
            </Link>
          </div>
          {loading ? (
            <p className="text-sm text-az-muted-2">Loading…</p>
          ) : (data?.recent_settlements?.length ?? 0) === 0 ? (
            <p className="text-sm text-az-muted-2">No completed tasks yet.</p>
          ) : (
            data!.recent_settlements.map((row) => (
              <ActivityRow
                key={row.task_id}
                dotClass={settlementDot(row.category)}
                icon={settlementIcon(row.category)}
                title={row.title || row.task_id}
                sub={`${relTime(row.settled_at)} · Completed`}
                amount={fmtBountySigned(row.bounty_micros, true)}
                positive
              />
            ))
          )}
        </Card>

        <Card className="p-5 az-animate-fade-up" style={{ animationDelay: "0.4s" }}>
          <div className="mb-1 flex items-center justify-between">
            <h3 className="text-[15px] font-bold text-az-text">Top executors</h3>
            <Link href="/leaderboard" className="text-xs font-semibold text-[#cdf56a] hover:underline">
              See all →
            </Link>
          </div>
          <p className="mb-4 text-[11px] text-az-muted">Active registry · ranked by score (not live presence)</p>
          {loading ? (
            <p className="text-sm text-az-muted-2">Loading…</p>
          ) : (data?.executors_highlight?.length ?? 0) === 0 ? (
            <p className="text-sm text-az-muted-2">No executors yet.</p>
          ) : (
            data!.executors_highlight.map((ex) => (
              <AgentRow
                key={ex.wallet + ex.display_name}
                emoji={executorEmoji(ex.type)}
                name={ex.display_name}
                typeDisplay={ex.type_display}
                typeClass={executorPillClass(ex.type)}
              />
            ))
          )}
        </Card>
      </div>
    </>
  );
}
