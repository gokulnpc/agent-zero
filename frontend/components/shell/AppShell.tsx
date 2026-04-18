import type { ReactNode } from "react";

import { ActivityTicker } from "@/components/shell/ActivityTicker";
import { SiteHeader } from "@/components/shell/SiteHeader";
import { fetchTasks } from "@/lib/api";

export async function AppShell({ children }: { children: ReactNode }) {
  let marketCount: number | undefined;
  try {
    const data = await fetchTasks();
    marketCount = data.tasks.length;
  } catch {
    marketCount = undefined;
  }

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader marketCount={marketCount} />
      <ActivityTicker />
      <div className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-6 sm:px-6 sm:py-7 lg:px-8">{children}</div>
    </div>
  );
}
