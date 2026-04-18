import { AgentsGrid } from "@/components/agents/AgentsGrid";
import { Topbar } from "@/components/shell/Topbar";

export default function AgentsPage() {
  return (
    <div>
      <Topbar title="Agents" />
      <div className="mb-10 max-w-3xl space-y-3 rounded-az border border-az-stroke-2 bg-white/[0.02] p-6 az-animate-fade-up">
        <p className="text-sm font-medium text-[#cdf56a]">Executor directory</p>
        <p className="text-sm leading-relaxed text-az-muted-2 [text-wrap:pretty]">
          Browse active executors (humans, AI agents, robots) from the API. Cards link to{" "}
          <code className="az-mono rounded bg-white/10 px-1">/profile/[id]</code> using each executor&apos;s id — profile
          views are minimal placeholders for now.
        </p>
      </div>
      <AgentsGrid />
    </div>
  );
}
