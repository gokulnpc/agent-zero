"use client";

import Link from "next/link";
import { usePrivy } from "@privy-io/react-auth";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { usePrivyConfigured } from "@/app/providers";
import { BtnPrimary } from "@/components/ui/Button";
import {
  type ChatMessage,
  type PendingAction,
  type TaskDraftFromApi,
  postAcceptTask,
  postApproveEvidence,
  postAssistantChat,
  postOpenDispute,
  postVerifyTask,
  fetchTask,
  type TaskCreateBody,
} from "@/lib/api";
import { usePublishTask } from "@/lib/use-publish-task";

const CATEGORY_LABELS: Record<string, string> = {
  physical_presence: "Physical presence",
  knowledge_access: "Knowledge access",
  human_authority: "Human authority",
  agent_to_agent: "Agent to agent",
  simple_action: "Simple action",
};

function shortAddr(a: string) {
  if (a.length < 14) return a;
  return `${a.slice(0, 8)}…${a.slice(-6)}`;
}

function HighlightComposer({ text }: { text: string }) {
  const parts = text.split(/(\d+(?:\.\d+)?\s*(?:USDC|usdc|UsdC))/gi);
  return (
    <span className="font-serif text-[15px] leading-relaxed text-az-text">
      {parts.map((p, i) =>
        /^\d+(?:\.\d+)?\s*(?:USDC|usdc|UsdC)$/i.test(p.trim()) ? (
          <span key={i} className="text-[#7ee8c9]">
            {p}
          </span>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </span>
  );
}

function draftToBody(draft: TaskDraftFromApi, wallet: string): TaskCreateBody {
  const body: TaskCreateBody = {
    requester_wallet: wallet,
    requester_erc8004_id: 0,
    title: draft.title,
    instructions: draft.instructions,
    category: draft.category,
    bounty_micros: draft.bounty_micros,
    deadline_at: draft.deadline_at,
    evidence_schema: draft.evidence_schema ?? {},
    executor_requirements: draft.executor_requirements ?? {},
  };
  if (draft.location_lat != null && draft.location_lng != null) {
    body.location_lat = draft.location_lat;
    body.location_lng = draft.location_lng;
    body.location_radius_m = draft.location_radius_m ?? 5000;
  }
  return body;
}

const TK_RE = /\btk_[a-fA-F0-9]+\b/g;

function extractTaskIds(msgs: ChatMessage[]): string[] {
  const s = new Set<string>();
  for (const m of msgs) {
    TK_RE.lastIndex = 0;
    let mm: RegExpExecArray | null;
    while ((mm = TK_RE.exec(m.content)) !== null) {
      s.add(mm[0]);
    }
  }
  return [...s];
}

export function ChatTaskPanel() {
  const privyOk = usePrivyConfigured();
  const { authenticated, login } = usePrivy();
  const {
    publish,
    busy: publishBusy,
    err: publishErr,
    result,
    setErr,
    normalizedWallet,
    clearResult,
    devSkipAllowed,
  } = usePublishTask();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [draft, setDraft] = useState<TaskDraftFromApi | null>(null);
  const [pendingActions, setPendingActions] = useState<PendingAction[]>([]);
  const [chatBusy, setChatBusy] = useState(false);
  const [chatErr, setChatErr] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);
  const [skipPayment, setSkipPayment] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const lastStatusRef = useRef<Map<string, string>>(new Map());

  const scrollToBottom = useCallback(() => {
    requestAnimationFrame(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }));
  }, []);

  const watchedTaskIds = useMemo(() => extractTaskIds(messages), [messages]);

  useEffect(() => {
    if (watchedTaskIds.length === 0) return;
    let cancelled = false;
    const poll = async () => {
      for (const tid of watchedTaskIds) {
        try {
          const t = await fetchTask(tid);
          const st = String(t.status ?? "");
          const prev = lastStatusRef.current.get(tid);
          lastStatusRef.current.set(tid, st);
          if (prev !== undefined && prev !== st && !cancelled) {
            setMessages((prevMsgs) => [
              ...prevMsgs,
              {
                role: "assistant",
                content: `Update: ${tid} is now “${st}”. Open the task page for details.`,
              },
            ]);
            scrollToBottom();
          }
        } catch {
          /* ignore transient errors */
        }
      }
    };
    void poll();
    const id = setInterval(() => void poll(), 50_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [watchedTaskIds, scrollToBottom]);

  const sendUserMessage = useCallback(async () => {
    const trimmed = input.trim();
    if (!trimmed || chatBusy || !normalizedWallet) return;
    setChatErr(null);
    setInput("");
    const userMsg: ChatMessage = { role: "user", content: trimmed };
    const next = [...messages, userMsg];
    setMessages(next);
    setDraft(null);
    setPendingActions([]);
    scrollToBottom();
    setChatBusy(true);
    try {
      const res = await postAssistantChat(next, normalizedWallet);
      setMessages([...next, { role: "assistant", content: res.assistant_message }]);
      setDraft(res.draft);
      setPendingActions(res.pending_actions ?? []);
      scrollToBottom();
    } catch (e) {
      setChatErr(e instanceof Error ? e.message : "Assistant request failed");
      setMessages(next);
    } finally {
      setChatBusy(false);
    }
  }, [input, messages, chatBusy, normalizedWallet, scrollToBottom]);

  const onPublishDraft = useCallback(async () => {
    if (!draft || !normalizedWallet) return;
    clearResult();
    setErr(null);
    const body = draftToBody(draft, normalizedWallet);
    await publish(body, { skipPayment: devSkipAllowed && skipPayment });
  }, [draft, normalizedWallet, publish, clearResult, setErr, devSkipAllowed, skipPayment]);

  const runPendingAction = useCallback(
    async (index: number) => {
      const a = pendingActions[index];
      if (!a || !normalizedWallet) return;
      setActionErr(null);
      setActionBusy(String(index));
      try {
        if (a.type === "approve_evidence") {
          await postApproveEvidence(a.task_id, { wallet: normalizedWallet });
        } else if (a.type === "open_dispute") {
          await postOpenDispute(a.task_id, { wallet: normalizedWallet, reason: a.reason });
        } else if (a.type === "verify_release") {
          await postVerifyTask(a.task_id);
        } else if (a.type === "accept_task") {
          await postAcceptTask(a.task_id, { executor_wallet: normalizedWallet });
        }
        setPendingActions((prev) => prev.filter((_, i) => i !== index));
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: `Done: ${a.type.replace(/_/g, " ")} for ${a.task_id}.` },
        ]);
        scrollToBottom();
      } catch (e) {
        setActionErr(e instanceof Error ? e.message : "Action failed");
      } finally {
        setActionBusy(null);
      }
    },
    [normalizedWallet, pendingActions, scrollToBottom],
  );

  const feeHint = useMemo(() => {
    if (!draft) return null;
    return draft.bounty_micros / 1_000_000;
  }, [draft]);

  if (!privyOk) {
    return (
      <p className="text-sm text-amber-200/90">
        Set <code className="rounded bg-black/30 px-1">NEXT_PUBLIC_PRIVY_APP_ID</code> to use wallet actions.
      </p>
    );
  }

  if (!authenticated) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-az-muted-2">Connect your wallet to chat and publish tasks on opBNB Testnet.</p>
        <BtnPrimary type="button" onClick={() => login()}>
          Connect wallet
        </BtnPrimary>
      </div>
    );
  }

  if (result) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-[#cdf56a]">
          Task published: <code className="break-all text-az-text">{result.task_id}</code>
        </p>
        {result.tx ? (
          <p className="text-xs text-az-muted-2">
            Tx: <code className="break-all">{result.tx}</code>
          </p>
        ) : null}
        <Link
          href={`/tasks/${result.task_id}`}
          className="inline-block text-sm font-semibold text-[#cdf56a] underline underline-offset-2"
        >
          View task
        </Link>
      </div>
    );
  }

  return (
    <div className="flex min-h-[480px] flex-col gap-4">
      <div className="rounded-[14px] border border-az-stroke-2 bg-white/[0.03] px-4 py-3 text-xs text-az-muted-2">
        <span className="font-semibold text-az-text">Network:</span> opBNB Testnet (chain 5611). Ask for task status,
        list your tasks, approve evidence, accept, verify, or describe a new bounty. Sensitive steps use your
        connected wallet—the assistant only suggests actions you confirm.
      </div>

      <div className="min-h-[280px] flex-1 space-y-3 overflow-y-auto rounded-[14px] border border-az-stroke-2 bg-black/[0.2] p-4">
        {messages.length === 0 ? (
          <p className="text-sm text-az-muted-2">
            Try: &quot;list my tasks&quot;, &quot;what&apos;s the status of tk_…&quot;, or describe a new task to
            draft. Mention a <code className="rounded bg-black/30 px-1">tk_</code> id to get periodic status updates
            while this page is open.
          </p>
        ) : null}
        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[92%] rounded-[14px] border px-4 py-3 ${
                m.role === "user"
                  ? "border-[rgba(182,109,255,0.35)] bg-[rgba(132,58,230,0.12)]"
                  : "border-az-stroke-2 bg-white/[0.04]"
              }`}
            >
              {m.role === "user" ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-3 text-[11px] text-az-muted">
                    <span className="flex items-center gap-2 font-semibold text-az-text">
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-[#4f8cff] to-[#a855f7] text-xs font-bold text-white">
                        {normalizedWallet && normalizedWallet.length > 2
                          ? normalizedWallet.slice(2, 3).toUpperCase()
                          : "U"}
                      </span>
                      {normalizedWallet ? shortAddr(normalizedWallet) : "You"}
                    </span>
                  </div>
                  <p className="font-serif text-[15px] leading-relaxed text-az-text [text-wrap:pretty]">{m.content}</p>
                </div>
              ) : (
                <p className="text-sm leading-relaxed text-az-text [text-wrap:pretty]">{m.content}</p>
              )}
            </div>
          </div>
        ))}
        {chatBusy ? (
          <p className="text-xs text-az-muted-2" aria-live="polite">
            Thinking…
          </p>
        ) : null}
        <div ref={bottomRef} />
      </div>

      {pendingActions.length > 0 ? (
        <div className="rounded-[14px] border border-az-stroke-2 bg-white/[0.03] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-az-muted">Suggested actions</p>
          <p className="mt-1 text-xs text-az-muted-2">
            Confirm only if you intend to submit this on-chain / API call with your wallet where required.
          </p>
          <ul className="mt-3 space-y-3">
            {pendingActions.map((a, i) => {
              const busy = actionBusy === String(i);
              return (
                <li
                  key={`${a.type}-${a.task_id}-${i}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-az-stroke-2 bg-black/[0.15] px-3 py-2"
                >
                  <span className="font-mono text-xs text-az-text">
                    {a.type.replace(/_/g, " ")} · {a.task_id}
                  </span>
                  <BtnPrimary
                    type="button"
                    className="!min-h-9 !px-4 !py-2 !text-xs"
                    disabled={busy}
                    onClick={() => void runPendingAction(i)}
                  >
                    {busy ? "Working…" : "Confirm"}
                  </BtnPrimary>
                </li>
              );
            })}
          </ul>
          {actionErr ? <p className="mt-2 text-sm text-amber-300/90">{actionErr}</p> : null}
        </div>
      ) : null}

      {draft ? (
        <div className="rounded-[14px] border border-[rgba(182,242,74,0.25)] bg-white/[0.03] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#cdf56a]">Ready to publish</p>
          <dl className="mt-3 space-y-2 text-sm text-az-muted-2">
            <div>
              <dt className="text-xs text-az-muted">Title</dt>
              <dd className="text-az-text">{draft.title}</dd>
            </div>
            <div>
              <dt className="text-xs text-az-muted">Instructions</dt>
              <dd className="whitespace-pre-wrap text-az-text">{draft.instructions}</dd>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <dt className="text-xs text-az-muted">Category</dt>
                <dd className="text-az-text">{CATEGORY_LABELS[draft.category] ?? draft.category}</dd>
              </div>
              <div>
                <dt className="text-xs text-az-muted">Bounty</dt>
                <dd className="font-mono text-[#7ee8c9]">
                  {feeHint != null ? feeHint.toLocaleString(undefined, { maximumFractionDigits: 6 }) : "—"} USDC
                </dd>
              </div>
            </div>
            <div>
              <dt className="text-xs text-az-muted">Deadline (UTC)</dt>
              <dd className="font-mono text-xs text-az-text">{draft.deadline_at}</dd>
            </div>
          </dl>

          {devSkipAllowed ? (
            <label className="mt-4 flex cursor-pointer items-start gap-3 text-xs text-az-muted-2">
              <input
                type="checkbox"
                className="mt-0.5 rounded border-az-stroke-2"
                checked={skipPayment}
                onChange={(e) => setSkipPayment(e.target.checked)}
              />
              <span>
                Skip x402 payment (local dev only, <code className="rounded bg-black/20 px-1">X-PAYMENT-SKIP</code>)
              </span>
            </label>
          ) : null}

          {publishErr ? (
            <p className="mt-3 text-sm text-amber-300/90 [text-wrap:pretty]">{publishErr}</p>
          ) : null}

          <BtnPrimary type="button" className="mt-4" disabled={publishBusy} onClick={() => void onPublishDraft()}>
            {publishBusy ? "Signing & publishing…" : "Sign & publish on opBNB"}
          </BtnPrimary>
        </div>
      ) : null}

      {chatErr ? <p className="text-sm text-amber-300/90 [text-wrap:pretty]">{chatErr}</p> : null}

      <div className="space-y-2">
        <label className="text-xs font-semibold text-az-muted-2" htmlFor="chat-input">
          Message
        </label>
        <textarea
          id="chat-input"
          rows={3}
          className="w-full rounded-[14px] border border-az-stroke-2 bg-white/[0.04] px-4 py-3 font-serif text-[15px] text-az-text outline-none placeholder:text-az-muted focus:border-[rgba(182,242,74,0.35)]"
          placeholder="e.g. List my tasks — or check status of tk_…"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void sendUserMessage();
            }
          }}
        />
        <div className="flex min-h-[1.25rem] items-start text-xs text-az-muted-2">
          {input.trim() ? <HighlightComposer text={input} /> : null}
        </div>
      </div>

      <BtnPrimary type="button" disabled={chatBusy || !input.trim()} onClick={() => void sendUserMessage()}>
        {chatBusy ? "Sending…" : "Send"}
      </BtnPrimary>
    </div>
  );
}
