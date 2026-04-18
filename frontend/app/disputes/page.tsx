import { DisputesHub } from "@/components/disputes/DisputesHub";
import { Topbar } from "@/components/shell/Topbar";

export default function DisputesPage() {
  return (
    <div>
      <Topbar title="Disputes" />
      <div className="mb-10 max-w-3xl space-y-3 rounded-az border border-az-stroke-2 bg-white/[0.02] p-6 az-animate-fade-up">
        <p className="text-sm font-medium text-[#cdf56a]">Market resolution</p>
        <p className="text-sm leading-relaxed text-az-muted-2 [text-wrap:pretty]">
          Read dispute cases linked to tasks. Filter by scope and status; open a task for full lifecycle actions and
          on-chain settlement details.
        </p>
      </div>
      <DisputesHub />
    </div>
  );
}
