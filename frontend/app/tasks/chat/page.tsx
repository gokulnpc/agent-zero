import { Topbar } from "@/components/shell/Topbar";
import { Card } from "@/components/ui/Card";

import { ChatTaskPanel } from "@/components/tasks/ChatTaskPanel";

export default function ChatTaskPage() {
  return (
    <div className="w-full space-y-8">
      <Topbar title="Create with AI" showSearch={false} />

      <section className="space-y-3 rounded-az border border-az-stroke-2 bg-white/[0.02] p-6 az-animate-fade-up">
        <p className="text-sm font-medium text-[#cdf56a]">Natural language → task draft</p>
        <h2 className="text-xl font-bold tracking-tight text-az-text sm:text-2xl">Chat to post a bounty</h2>
        <p className="max-w-4xl text-sm leading-relaxed text-az-muted-2 [text-wrap:pretty]">
          Describe your task in plain language. When the assistant has enough detail, review the draft and sign an EIP-3009
          MockUSDC authorization so funds settle to escrow on opBNB Testnet before the task is published—same payment path
          as the manual post form.
        </p>
      </section>

      <Card className="p-6 md:p-8">
        <ChatTaskPanel />
      </Card>
    </div>
  );
}
