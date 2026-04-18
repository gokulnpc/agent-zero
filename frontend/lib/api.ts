import { getApiBase } from "@/lib/api-base";
import { ESCROW_FEE_BPS } from "@/lib/constants";
import type { TaskApiRecord } from "@/lib/task-types";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

/** Basis points charged by deployed EMEscrow — use for EIP-3009 totals (fallback: `ESCROW_FEE_BPS`). */
export async function getEscrowFeeBps(): Promise<number> {
  const r = await fetch(`${getApiBase()}/api/v1/tasks/escrow-fee-bps`, { cache: "no-store" });
  if (!r.ok) return ESCROW_FEE_BPS;
  const j = (await r.json()) as { fee_bps?: unknown };
  return typeof j.fee_bps === "number" && j.fee_bps >= 0 && j.fee_bps <= 10_000 ? j.fee_bps : ESCROW_FEE_BPS;
}

/** Parse FastAPI `{ "detail": "..." }` (or validation array) for display. */
export function parseFastApiDetail(body: string): string {
  const t = body.trim();
  if (!t) return "Request failed";
  try {
    const j = JSON.parse(t) as { detail?: unknown };
    if (typeof j.detail === "string") return j.detail;
    if (Array.isArray(j.detail)) {
      return j.detail
        .map((x) =>
          typeof x === "object" && x !== null && "msg" in x
            ? String((x as { msg: unknown }).msg)
            : String(x),
        )
        .join("; ");
    }
  } catch {
    /* plain text */
  }
  return t;
}

export type TaskCreateBody = {
  requester_wallet: string;
  requester_erc8004_id: number;
  title: string;
  instructions: string;
  category: string;
  bounty_micros: number;
  deadline_at: string;
  evidence_schema?: Record<string, unknown>;
  executor_requirements?: Record<string, unknown>;
  location_lat?: number;
  location_lng?: number;
  location_radius_m?: number;
};

export type ChatMessage = { role: "user" | "assistant"; content: string };

export type TaskDraftFromApi = {
  title: string;
  instructions: string;
  category: string;
  bounty_micros: number;
  deadline_at: string;
  evidence_schema?: Record<string, unknown>;
  executor_requirements?: Record<string, unknown>;
  location_lat?: number;
  location_lng?: number;
  location_radius_m?: number;
};

export type DraftChatResponse = {
  assistant_message: string;
  draft: TaskDraftFromApi | null;
  needs_clarification: boolean;
};

export async function postDraftChat(messages: ChatMessage[]): Promise<DraftChatResponse> {
  const r = await fetch(`${getApiBase()}/api/v1/tasks/draft-chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages }),
  });
  const text = await r.text();
  if (!r.ok) {
    throw new Error(parseFastApiDetail(text) || `${r.status} ${r.statusText}`);
  }
  return JSON.parse(text) as DraftChatResponse;
}

/** Server-validated mutations the UI should confirm and execute via existing REST + wallet. */
export type PendingAction =
  | { type: "approve_evidence"; task_id: string }
  | { type: "open_dispute"; task_id: string; reason: string }
  | { type: "verify_release"; task_id: string }
  | { type: "accept_task"; task_id: string };

export type AssistantChatResponse = {
  assistant_message: string;
  needs_clarification: boolean;
  draft: TaskDraftFromApi | null;
  pending_actions: PendingAction[];
};

export async function postAssistantChat(
  messages: ChatMessage[],
  requester_wallet: string,
): Promise<AssistantChatResponse> {
  const r = await fetch(`${getApiBase()}/api/v1/tasks/assistant-chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages, requester_wallet }),
  });
  const text = await r.text();
  if (!r.ok) {
    throw new Error(parseFastApiDetail(text) || `${r.status} ${r.statusText}`);
  }
  return JSON.parse(text) as AssistantChatResponse;
}

export async function postAcceptTask(
  taskId: string,
  body: { executor_wallet: string; executor_erc8004_id?: number },
): Promise<unknown> {
  const r = await fetch(`${getApiBase()}/api/v1/tasks/${encodeURIComponent(taskId)}/accept`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      executor_wallet: body.executor_wallet,
      executor_erc8004_id: body.executor_erc8004_id ?? 0,
    }),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(parseFastApiDetail(text) || `${r.status} ${r.statusText}`);
  return JSON.parse(text) as unknown;
}

export async function postVerifyTask(taskId: string): Promise<unknown> {
  const r = await fetch(`${getApiBase()}/api/v1/tasks/${encodeURIComponent(taskId)}/verify`, {
    method: "POST",
  });
  const text = await r.text();
  if (!r.ok) throw new Error(parseFastApiDetail(text) || `${r.status} ${r.statusText}`);
  return JSON.parse(text) as unknown;
}

export type CreateTaskResponse = {
  task_id: string;
  on_chain_tx_publish?: string;
  on_chain_tx_x402_settle?: string;
};

export async function createTask(
  body: TaskCreateBody,
  opts?: { xPayment?: string; xPaymentSkip?: boolean },
): Promise<CreateTaskResponse> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (opts?.xPayment) headers["X-PAYMENT"] = opts.xPayment;
  if (opts?.xPaymentSkip) headers["X-PAYMENT-SKIP"] = "1";

  const r = await fetch(`${getApiBase()}/api/v1/tasks`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  const text = await r.text();
  if (!r.ok) {
    throw new Error(parseFastApiDetail(text) || `${r.status} ${r.statusText}`);
  }
  return JSON.parse(text) as CreateTaskResponse;
}

export async function fetchTasks() {
  const r = await fetch(`${API_BASE}/api/v1/tasks`, { next: { revalidate: 15 } });
  if (!r.ok) throw new Error("failed to load tasks");
  return r.json() as Promise<{ tasks: unknown[] }>;
}

export async function fetchTask(id: string): Promise<TaskApiRecord> {
  const r = await fetch(`${API_BASE}/api/v1/tasks/${id}`, { cache: "no-store" });
  if (!r.ok) throw new Error("task not found");
  return r.json() as Promise<TaskApiRecord>;
}

/** Requester-only: advance awaiting_requester_review → submitted so POST /verify can run. */
export async function postApproveEvidence(
  taskId: string,
  body: { wallet: string },
): Promise<{ task_id: string; status: string; evidence_approved_at?: string }> {
  const r = await fetch(`${getApiBase()}/api/v1/tasks/${encodeURIComponent(taskId)}/approve-evidence`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ wallet: body.wallet.trim().toLowerCase() }),
  });
  const text = await r.text();
  if (!r.ok) {
    throw new Error(parseFastApiDetail(text) || `${r.status} ${r.statusText}`);
  }
  return JSON.parse(text) as { task_id: string; status: string; evidence_approved_at?: string };
}

export type LeaderboardExecutor = {
  rank: number;
  executor_id: string;
  display_name: string;
  type: string;
  wallet: string | null;
  score: number;
  rating_bps: number;
  tasks_completed: number;
  tasks_disputed: number;
  dispute_losses: number;
  total_earned_micros: string;
};

export async function fetchLeaderboard(opts?: {
  type?: "all" | "human" | "agent" | "robot";
  limit?: number;
}): Promise<{ executors: LeaderboardExecutor[] }> {
  const params = new URLSearchParams();
  const t = opts?.type;
  if (t && t !== "all") params.set("type", t);
  if (opts?.limit != null) params.set("limit", String(opts.limit));
  const qs = params.toString();
  const url = `${getApiBase()}/api/v1/leaderboard${qs ? `?${qs}` : ""}`;
  const r = await fetch(url, { cache: "no-store" });
  const text = await r.text();
  if (!r.ok) {
    throw new Error(parseFastApiDetail(text) || `${r.status} ${r.statusText}`);
  }
  return JSON.parse(text) as { executors: LeaderboardExecutor[] };
}

/** Active executors for /agents (includes zero-task profiles). */
export type DirectoryExecutor = {
  executor_id: string;
  display_name: string;
  type: string;
  wallet: string | null;
  score: number;
  rating_bps: number;
  tasks_completed: number;
  tasks_disputed: number;
  dispute_losses: number;
  total_earned_micros: string;
  capabilities: string[] | null;
  regions: string[] | null;
  specialties: string[] | null;
};

export async function fetchExecutorsDirectory(opts?: {
  type?: "all" | "human" | "agent" | "robot";
  limit?: number;
}): Promise<{ executors: DirectoryExecutor[] }> {
  const params = new URLSearchParams();
  const t = opts?.type;
  if (t && t !== "all") params.set("type", t);
  if (opts?.limit != null) params.set("limit", String(opts.limit));
  const qs = params.toString();
  const url = `${getApiBase()}/api/v1/executors${qs ? `?${qs}` : ""}`;
  const r = await fetch(url, { cache: "no-store" });
  const text = await r.text();
  if (!r.ok) {
    throw new Error(parseFastApiDetail(text) || `${r.status} ${r.statusText}`);
  }
  return JSON.parse(text) as { executors: DirectoryExecutor[] };
}

export type DisputeStatusApi =
  | "open"
  | "under_review"
  | "resolved_executor"
  | "resolved_requester"
  | "withdrawn";

export type DisputeHubRow = {
  id: string;
  task_id: string;
  raised_by: string | null;
  raised_by_wallet: string | null;
  reason: string | null;
  status: string | null;
  arbitration_case_id: string | null;
  resolution: string | null;
  resolved_at: string | null;
  created_at: string | null;
  task_title: string | null;
  task_status: string | null;
  task_bounty_micros: string | null;
  task_category: string | null;
};

export type OpenDisputeBody = {
  wallet: string;
  reason: string;
};

export type OpenDisputeResponse = {
  task_id: string;
  on_chain_tx_dispute?: string;
  dispute_id?: string | null;
  raised_by?: string | null;
};

/** POST /api/v1/tasks/:id/dispute — participant wallet + reason; agent broadcasts on-chain. */
export async function postOpenDispute(taskId: string, body: OpenDisputeBody): Promise<OpenDisputeResponse> {
  const r = await fetch(`${getApiBase()}/api/v1/tasks/${encodeURIComponent(taskId)}/dispute`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      wallet: body.wallet.trim().toLowerCase(),
      reason: body.reason.trim(),
    }),
  });
  const text = await r.text();
  if (!r.ok) {
    throw new Error(parseFastApiDetail(text) || `${r.status} ${r.statusText}`);
  }
  return JSON.parse(text) as OpenDisputeResponse;
}

export async function fetchDisputes(opts?: {
  wallet?: string | null;
  status?: DisputeStatusApi | "" | null;
  limit?: number;
}): Promise<{ disputes: DisputeHubRow[] }> {
  const params = new URLSearchParams();
  if (opts?.wallet?.trim()) params.set("wallet", opts.wallet.trim().toLowerCase());
  if (opts?.status) params.set("status", opts.status);
  if (opts?.limit != null) params.set("limit", String(opts.limit));
  const qs = params.toString();
  const url = `${getApiBase()}/api/v1/disputes${qs ? `?${qs}` : ""}`;
  const r = await fetch(url, { cache: "no-store" });
  const text = await r.text();
  if (!r.ok) {
    throw new Error(parseFastApiDetail(text) || `${r.status} ${r.statusText}`);
  }
  return JSON.parse(text) as { disputes: DisputeHubRow[] };
}

export type WalletActivityItem = {
  id: string;
  task_id: string;
  title: string;
  status?: string;
  role: string;
  kind: string;
  bucket: "spent" | "earned" | "escrow";
  tx_hash: string;
  occurred_at: string | null;
};

export async function fetchWalletActivity(
  wallet: string,
  opts?: { limit?: number },
): Promise<{ wallet: string; items: WalletActivityItem[] }> {
  const params = new URLSearchParams();
  params.set("wallet", wallet);
  if (opts?.limit != null) params.set("limit", String(opts.limit));
  const r = await fetch(`${getApiBase()}/api/v1/wallet/activity?${params}`, { cache: "no-store" });
  const text = await r.text();
  if (!r.ok) {
    throw new Error(parseFastApiDetail(text) || `${r.status} ${r.statusText}`);
  }
  return JSON.parse(text) as { wallet: string; items: WalletActivityItem[] };
}

export async function fetchWalletEscrowLocked(wallet: string): Promise<{
  wallet: string;
  locked_micros: string;
  task_count: number;
}> {
  const params = new URLSearchParams();
  params.set("wallet", wallet);
  const r = await fetch(`${getApiBase()}/api/v1/wallet/escrow-locked?${params}`, { cache: "no-store" });
  const text = await r.text();
  if (!r.ok) {
    throw new Error(parseFastApiDetail(text) || `${r.status} ${r.statusText}`);
  }
  return JSON.parse(text) as { wallet: string; locked_micros: string; task_count: number };
}

export type DashboardVolumeRange = "24h" | "7d" | "30d" | "all";

export type DashboardOverview = {
  kpis: {
    tasks_completed: number;
    tasks_completed_delta_pct: number | null;
    active_executors: number;
    active_executors_delta_pct: number | null;
    avg_completion_minutes: number | null;
    avg_completion_delta_pct: number | null;
    usdc_volume_24h_micros: string;
    usdc_volume_24h_delta_pct: number | null;
  };
  task_volume: { date: string; label: string; count: number }[];
  volume_range: DashboardVolumeRange;
  category_distribution: { category: string; label: string; count: number; pct: number }[];
  recent_settlements: {
    task_id: string;
    title: string;
    settled_at: string | null;
    bounty_micros: string;
    category: string | null;
  }[];
  executors_highlight: {
    display_name: string;
    type: string | null;
    type_display: string;
    wallet: string;
  }[];
};

export async function fetchDashboardOverview(opts?: {
  volumeRange?: DashboardVolumeRange;
}): Promise<DashboardOverview> {
  const params = new URLSearchParams();
  const vr = opts?.volumeRange ?? "7d";
  params.set("volume_range", vr);
  const r = await fetch(`${getApiBase()}/api/v1/dashboard/overview?${params}`, { cache: "no-store" });
  const text = await r.text();
  if (!r.ok) {
    throw new Error(parseFastApiDetail(text) || `${r.status} ${r.statusText}`);
  }
  return JSON.parse(text) as DashboardOverview;
}
