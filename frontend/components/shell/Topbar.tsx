import type { ReactNode } from "react";

/**
 * Page title row. Global wallet, search, and notifications live in {@link SiteHeader}.
 */
export function Topbar({
  title,
  actions,
}: {
  title: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-7 flex min-w-0 flex-wrap items-center justify-between gap-4">
      <h1 className="min-w-0 text-[22px] font-extrabold tracking-tight text-az-text sm:text-[26px]">{title}</h1>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2.5">{actions}</div> : null}
    </div>
  );
}

/** Title row when the right side is fully custom (e.g. extra filters). */
export function TopbarSimple({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="mb-7 flex min-w-0 flex-wrap items-center justify-between gap-4">
      <h1 className="min-w-0 text-[22px] font-extrabold tracking-tight text-az-text sm:text-[26px]">{title}</h1>
      {children ? <div className="flex shrink-0 flex-wrap items-center gap-2.5">{children}</div> : null}
    </div>
  );
}
