import { DisputesHub } from "@/components/disputes/DisputesHub";
import { Topbar } from "@/components/shell/Topbar";

export default function DisputesPage() {
  return (
    <div>
      <Topbar title="Disputes" showSearch={false} />
      <p className="mb-6 max-w-2xl text-sm text-az-muted-2">
        Read-only dispute cases linked to tasks. Filter by scope and status; open a task for full lifecycle and
        on-chain details.
      </p>
      <DisputesHub />
    </div>
  );
}
