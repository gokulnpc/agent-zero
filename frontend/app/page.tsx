import Link from "next/link";

import { HomeHero } from "@/components/home/HomeHero";
import { SettlementStrip } from "@/components/home/SettlementStrip";
import { DashboardHome } from "@/components/dashboard/DashboardHome";
import { Card } from "@/components/ui/Card";
import { TasksMarket, type TaskRow } from "@/components/tasks/TasksMarket";
import { fetchDashboardOverview, fetchTasks } from "@/lib/api";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let overview = null;
  try {
    overview = await fetchDashboardOverview({ volumeRange: "7d" });
  } catch {
    overview = null;
  }

  let tasks: TaskRow[] = [];
  try {
    const data = await fetchTasks();
    tasks = data.tasks as TaskRow[];
  } catch {
    tasks = [];
  }

  const previewTasks = tasks.slice(0, 9);

  return (
    <div>
      <HomeHero overview={overview} />

      <div className="mb-10 az-animate-fade-up" style={{ animationDelay: "0.06s" }}>
        <SettlementStrip />
      </div>

      <section className="mb-12 space-y-5 az-animate-fade-up" style={{ animationDelay: "0.1s" }}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight text-az-text">Market</h2>
            <p className="mt-1 text-sm text-az-muted-2">Open tasks · filter and claim on the full market page</p>
          </div>
          <Link
            href="/tasks"
            className="text-[13px] font-semibold text-[#cdf56a] transition hover:underline"
          >
            View all tasks →
          </Link>
        </div>

        <Card className="p-5 sm:p-6">
          {tasks.length === 0 ? (
            <div className="rounded-[14px] border border-dashed border-az-stroke-2 bg-white/[0.02] px-6 py-16 text-center">
              <p className="text-[15px] font-semibold text-az-text">No open tasks</p>
              <p className="mt-2 text-sm text-az-muted-2">
                Be the first to publish — or point the API at a running backend to load live listings.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Link
                  href="/tasks/new"
                  className="inline-flex h-11 items-center rounded-[14px] bg-az-btn-green px-5 text-[13px] font-bold text-[#0d1a0f] shadow-az-btn-green transition hover:-translate-y-px"
                >
                  Publish task
                </Link>
                <Link
                  href="/tasks/chat"
                  className="inline-flex h-11 items-center rounded-[14px] border border-az-stroke-2 px-5 text-[13px] font-semibold text-az-text transition hover:bg-white/[0.06]"
                >
                  Create with AI
                </Link>
              </div>
            </div>
          ) : (
            <TasksMarket tasks={previewTasks} />
          )}
        </Card>
      </section>

      <DashboardHome />
    </div>
  );
}
