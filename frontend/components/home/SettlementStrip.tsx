export function SettlementStrip() {
  const items = [
    { label: "Settlement", value: "opBNB" },
    { label: "Stablecoin", value: "USDC" },
    { label: "Evidence", value: "Greenfield" },
    { label: "Identity", value: "ERC-8004" },
  ];

  return (
    <div className="flex flex-wrap items-center justify-center gap-2 border-y border-az-stroke bg-white/[0.02] px-4 py-3 sm:justify-between sm:gap-3">
      {items.map((row) => (
        <div
          key={row.label}
          className="flex min-w-[140px] flex-1 flex-col rounded-[14px] border border-az-stroke-2 bg-black/25 px-4 py-2.5 sm:min-w-0 sm:flex-none sm:flex-row sm:items-baseline sm:gap-2 sm:py-2"
        >
          <span className="text-[10px] font-semibold uppercase tracking-wide text-az-muted">{row.label}</span>
          <span className="text-[13px] font-bold text-az-text">{row.value}</span>
        </div>
      ))}
    </div>
  );
}
