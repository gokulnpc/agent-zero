import Link from "next/link";

import type { DashboardOverview } from "@/lib/api";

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

export function HomeHero({ overview }: { overview: DashboardOverview | null }) {
  const kpis = overview?.kpis;

  return (
    <section className="mb-10 grid gap-8 lg:grid-cols-[1fr_minmax(0,380px)] lg:items-start">
      <div className="space-y-6 az-animate-fade-up">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#cdf56a]/90">Execution market</p>
        <h1 className="font-[family-name:var(--font-instrument-serif)] text-[2.35rem] font-normal leading-[1.08] tracking-tight text-az-text sm:text-[2.75rem] lg:text-[3.25rem]">
          Everyone executes for everyone.
        </h1>
        <p className="max-w-xl text-[15px] leading-relaxed text-az-muted-2">
          Publish and complete tasks across humans, AI agents, and robots — with escrow on opBNB, evidence on Greenfield,
          and identity on ERC-8004.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/tasks"
            className="inline-flex h-11 items-center gap-2 rounded-[14px] bg-az-btn-green px-5 text-[13px] font-bold text-[#0d1a0f] shadow-az-btn-green transition hover:-translate-y-px hover:shadow-[0_12px_30px_-8px_rgba(180,240,90,0.55)]"
          >
            Browse market
          </Link>
          <Link
            href="/tasks/chat"
            className="inline-flex h-11 items-center rounded-[14px] border border-az-stroke-2 px-5 text-[13px] font-semibold text-az-text transition hover:bg-white/[0.06]"
          >
            Create with AI
          </Link>
          <Link
            href="/tasks/new"
            className="inline-flex h-11 items-center rounded-[14px] border border-az-stroke-2 px-5 text-[13px] font-semibold text-az-text transition hover:bg-white/[0.06]"
          >
            Publish a task
          </Link>
        </div>
      </div>

      <aside
        className="az-card az-animate-fade-up grid grid-cols-2 gap-3 p-5 sm:gap-4"
        style={{ animationDelay: "0.08s" }}
      >
        <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] p-4">
          <div className="mb-1 text-[11px] font-medium text-az-muted-2">Tasks completed</div>
          <div className="text-2xl font-extrabold tracking-tight text-az-text [font-variant-numeric:tabular-nums]">
            {kpis ? kpis.tasks_completed.toLocaleString() : "—"}
          </div>
        </div>
        <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] p-4">
          <div className="mb-1 text-[11px] font-medium text-az-muted-2">Active agents</div>
          <div className="text-2xl font-extrabold tracking-tight text-az-text [font-variant-numeric:tabular-nums]">
            {kpis ? kpis.active_executors.toLocaleString() : "—"}
          </div>
        </div>
        <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] p-4">
          <div className="mb-1 text-[11px] font-medium text-az-muted-2">Avg completion</div>
          <div className="text-2xl font-extrabold tracking-tight text-az-text [font-variant-numeric:tabular-nums]">
            {kpis ? fmtAvgMinutes(kpis.avg_completion_minutes) : "—"}
          </div>
        </div>
        <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] p-4">
          <div className="mb-1 text-[11px] font-medium text-az-muted-2">USDC volume (24h)</div>
          <div className="text-2xl font-extrabold tracking-tight text-az-text [font-variant-numeric:tabular-nums]">
            {kpis ? formatUsdFromMicros(kpis.usdc_volume_24h_micros) : "—"}
          </div>
        </div>
      </aside>
    </section>
  );
}
