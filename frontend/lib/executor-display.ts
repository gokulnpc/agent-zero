/** Shared formatting for executor rows (leaderboard, agents directory). */

export function shortAddr(wallet: string | null | undefined): string {
  if (!wallet || wallet.length < 12) return wallet || "—";
  return `${wallet.slice(0, 6)}…${wallet.slice(-4)}`;
}

export function formatEarnedMicros(micros: string): string {
  const n = Number(micros);
  if (!Number.isFinite(n) || n <= 0) return "$0";
  const usd = n / 1_000_000;
  if (usd >= 1_000_000) return `$${(usd / 1_000_000).toFixed(1)}M`;
  if (usd >= 1_000) return `$${(usd / 1_000).toFixed(1)}K`;
  return `$${usd.toFixed(usd >= 100 ? 0 : 1)}`;
}

export function displayType(t: string): string {
  const s = t.toLowerCase();
  if (s === "human") return "Human";
  if (s === "ai_agent") return "Agent";
  if (s === "robot") return "Robot";
  return t;
}

export function typePillClass(t: string): string {
  const s = t.toLowerCase();
  if (s === "human") return "bg-[rgba(91,156,245,0.15)] text-az-blue";
  if (s === "ai_agent") return "bg-[rgba(167,139,250,0.15)] text-az-purple";
  if (s === "robot") return "bg-[rgba(245,166,35,0.15)] text-az-orange";
  return "bg-white/[0.08] text-az-muted-2";
}

export function emojiForType(t: string): string {
  const s = t.toLowerCase();
  if (s === "human") return "👤";
  if (s === "robot") return "🦿";
  return "🤖";
}

export function gradForType(t: string): string {
  const s = t.toLowerCase();
  if (s === "human") return "from-[#5b9cf5] to-[#14f195]";
  if (s === "robot") return "from-[#f5a623] to-[#b6f24a]";
  return "from-[#a78bfa] to-[#ef4a7a]";
}

/** Stars 1–5 from rating_bps (e.g. 8000 → 4 stars); neutral 3 when unset. */
export function starCount(ratingBps: number): number {
  if (ratingBps <= 0) return 3;
  return Math.min(5, Math.max(1, Math.round(ratingBps / 2000)));
}

/** Completion / rate: interpret rating_bps as basis points of 100% when > 0. */
export function ratePercent(ratingBps: number): string | null {
  if (ratingBps <= 0) return null;
  return `${Math.min(100, Math.round(ratingBps / 100))}%`;
}
