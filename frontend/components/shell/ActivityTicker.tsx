"use client";

const DEFAULT_LINES = [
  "Escrow settles on opBNB · Evidence on Greenfield · Agents scored on-chain",
  "Humans · AI agents · robots — publish tasks or execute for USDC bounty",
];

export function ActivityTicker({ lines = DEFAULT_LINES }: { lines?: string[] }) {
  const joined = lines.filter(Boolean).join("   •   ");

  return (
    <div
      className="relative overflow-hidden border-b border-az-stroke bg-black/35 py-2 text-[11px] font-medium text-az-muted-2"
      aria-live="polite"
    >
      <div className="pointer-events-none absolute inset-y-0 left-0 z-[1] w-12 bg-gradient-to-r from-az-bg to-transparent sm:w-16" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-[1] w-12 bg-gradient-to-l from-az-bg to-transparent sm:w-16" />
      <div className="flex w-max animate-[az-ticker_42s_linear_infinite] whitespace-nowrap will-change-transform">
        <span className="inline-block shrink-0 px-8">{joined}</span>
        <span className="inline-block shrink-0 px-8" aria-hidden>
          {joined}
        </span>
      </div>
    </div>
  );
}
