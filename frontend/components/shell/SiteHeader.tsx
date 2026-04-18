"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { usePrivy } from "@privy-io/react-auth";

import { AvatarChip } from "@/components/AvatarChip";
import { IconButton } from "@/components/ui/Button";
import {
  IconAgents,
  IconChat,
  IconDashboard,
  IconDisputes,
  IconLeaderboard,
  IconLogout,
  IconMarket,
  IconShield,
  IconTasks,
  IconWallet,
  LogoMark,
} from "@/components/icons/NavIcons";
import { NavBadge } from "@/components/ui/Badge";
import { usePrivyConfigured } from "@/app/providers";

function IconSearch() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.8" />
      <path d="M21 21l-4.35-4.35" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function IconBell() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function HeaderNavLink({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[14px] border border-transparent px-3 py-2 text-[13px] font-medium text-az-muted-2 transition hover:bg-white/[0.03] hover:text-az-text sm:px-3.5 sm:py-[9px] ${
        active ? "az-nav-active text-az-text" : ""
      }`}
    >
      {children}
    </Link>
  );
}

function HeaderLogout() {
  const configured = usePrivyConfigured();
  const { ready, authenticated, logout } = usePrivy();

  if (!configured || !ready || !authenticated) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={() => logout()}
      className="inline-flex items-center gap-1.5 rounded-[14px] px-2 py-1.5 text-[11px] font-medium text-az-muted-2 transition hover:bg-white/[0.04] hover:text-az-text"
    >
      <IconLogout className="h-3.5 w-3.5 shrink-0" />
      Disconnect
    </button>
  );
}

export function SiteHeader({ marketCount }: { marketCount?: number }) {
  const pathname = usePathname();

  const activePrefix = (prefix: string) =>
    prefix === "/"
      ? pathname === "/"
      : pathname === prefix || pathname.startsWith(`${prefix}/`);

  const marketActive =
    pathname === "/tasks" || (pathname.startsWith("/tasks/") && !pathname.startsWith("/tasks/chat"));

  return (
    <header className="sticky top-0 z-40 border-b border-az-stroke bg-az-bg/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <Link href="/" className="flex shrink-0 items-center gap-2.5 py-1">
          <div className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-az-green">
            <LogoMark className="h-[18px] w-[18px]" />
          </div>
          <span className="text-[15px] font-extrabold tracking-wide text-az-text">Agent Zero</span>
        </Link>

        <nav
          className="order-3 flex w-full flex-wrap items-center justify-center gap-0.5 border-t border-az-stroke pt-3 sm:order-none sm:w-auto sm:max-w-[52%] sm:border-0 sm:pt-0 lg:flex-1"
          aria-label="Primary"
        >
          <HeaderNavLink href="/" active={pathname === "/"}>
            <IconDashboard className="h-[16px] w-[16px] shrink-0 opacity-80" />
            Dashboard
          </HeaderNavLink>
          <HeaderNavLink href="/tasks" active={marketActive}>
            <IconMarket className="h-[16px] w-[16px] shrink-0 opacity-80" />
            Market
            {marketCount != null && marketCount > 0 ? (
              <span className="ml-0.5 inline-flex align-middle">
                <NavBadge>{marketCount > 99 ? "99+" : marketCount}</NavBadge>
              </span>
            ) : null}
          </HeaderNavLink>
          <HeaderNavLink href="/tasks/chat" active={pathname === "/tasks/chat"}>
            <IconChat className="h-[16px] w-[16px] shrink-0 opacity-80" />
            Create with AI
          </HeaderNavLink>
          <HeaderNavLink href="/agents" active={activePrefix("/agents")}>
            <IconAgents className="h-[16px] w-[16px] shrink-0 opacity-80" />
            Agents
          </HeaderNavLink>
          <HeaderNavLink href="/leaderboard" active={activePrefix("/leaderboard")}>
            <IconLeaderboard className="h-[16px] w-[16px] shrink-0 opacity-80" />
            Leaderboard
          </HeaderNavLink>
          <HeaderNavLink href="/skill.md" active={false}>
            Docs
          </HeaderNavLink>
        </nav>

        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 sm:gap-2.5">
          <span className="hidden items-center gap-2 rounded-full border border-az-stroke-2 bg-white/[0.03] px-3 py-1.5 text-[11px] font-medium text-az-muted-2 lg:inline-flex">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-az-green opacity-40" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-az-green" />
            </span>
            facilitator online
          </span>
          <IconButton type="button" aria-label="Search" className="hidden sm:flex">
            <IconSearch />
          </IconButton>
          <IconButton type="button" aria-label="Notifications" className="hidden sm:flex">
            <IconBell />
          </IconButton>
          <AvatarChip />
          <Link
            href="/tasks/new"
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-white/20 bg-white px-4 text-[13px] font-bold text-[#0a0a0a] transition hover:bg-white/95"
          >
            Publish task <span aria-hidden>→</span>
          </Link>
        </div>
      </div>

      <div className="border-t border-az-stroke bg-black/20 px-4 py-2 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-2 gap-y-2 sm:gap-x-3">
          <HeaderNavLink href="/my-tasks" active={activePrefix("/my-tasks")}>
            <IconTasks className="h-[15px] w-[15px] opacity-70" />
            My Tasks
          </HeaderNavLink>
          <HeaderNavLink href="/wallet" active={activePrefix("/wallet")}>
            <IconWallet className="h-[15px] w-[15px] opacity-70" />
            Wallet
          </HeaderNavLink>
          <HeaderNavLink href="/disputes" active={activePrefix("/disputes")}>
            <IconDisputes className="h-[15px] w-[15px] opacity-70" />
            Disputes
          </HeaderNavLink>
          <HeaderNavLink href="/register" active={activePrefix("/register")}>
            <IconShield className="h-[15px] w-[15px] opacity-70" />
            Register
          </HeaderNavLink>
          <HeaderNavLink href="/verification" active={activePrefix("/verification")}>
            <IconShield className="h-[15px] w-[15px] opacity-70" />
            Verification
          </HeaderNavLink>
          <div className="ml-auto">
            <HeaderLogout />
          </div>
        </div>
      </div>
    </header>
  );
}
