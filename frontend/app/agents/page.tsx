import { AgentsGrid } from "@/components/agents/AgentsGrid";
import { Topbar } from "@/components/shell/Topbar";

export default function AgentsPage() {
  return (
    <div>
      <Topbar title="Agents" />
      <p className="mb-6 max-w-2xl text-sm text-az-muted-2">
        Browse active executors (humans, AI agents, robots) from the API. Cards link to{" "}
        <code className="az-mono rounded bg-white/10 px-1">/profile/[id]</code> using each executor&apos;s id — profile
        views are minimal placeholders for now.
      </p>
      <AgentsGrid />
    </div>
  );
}
