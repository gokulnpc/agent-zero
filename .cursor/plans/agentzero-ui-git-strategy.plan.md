# Agent Zero UI + Git strategy (consolidated)

## Git: ship features via `dev` → `main`

**Decision:** Prefer **merging `dev` into `main`** to ship—not **main → dev**—when `dev` contains all feature work and `main` is the release line.

- If `main` is **behind** `dev`, merging **main → dev** often adds **nothing**; merging **dev → main** brings all commits to production.
- **Integration branches** (e.g. `integrate/main-ui-on-dev`) may be **discarded locally** if the same work exists on **`origin/dev`** / **`origin/main`** on GitHub—verify before deleting.
- Before merging **dev → main**, ensure any fixes you still want (build stubs, IDKit imports, etc.) are **on `dev`** (cherry-pick if needed).

**Suggested commands (when you choose to execute):**

```bash
git fetch origin
git checkout main && git pull origin main
git merge origin/dev   # or: open PR dev → main on GitHub
# resolve conflicts if any, then push main
```

---

## Product: global Agent Zero shell (from design reference)

**Goal:** Replace sidebar-first layout with **global top navigation** (logo “Agent Zero”, Market, Agents, Leaderboard, Docs, facilitator status, Connect, Publish), **activity ticker**, **hero** (serif headline + CTAs + optional stats column), **settlement / chains strip**, and **task browser** (filters + list)—aligned to the reference screenshots.

**Navigation bug to avoid:** Only the **logo** should link to `/` (home). Do **not** wrap the entire header in `<Link href="/">` or nav clicks will always go to the dashboard.

---

## Style source of truth: **`main` branch design system**

**Maintain** the visual language from **`main`** as the default: tokens (`az-*`, borders, radii), [`Card`](frontend/components/ui/Card.tsx), [`BtnPrimary`](frontend/components/ui/Button.tsx), [`PillGroup`](frontend/components/ui/PillGroup.tsx), typography scale, [`Topbar`](frontend/components/shell/Topbar.tsx) spacing conventions, and existing [`Sidebar`](frontend/components/shell/Sidebar.tsx) nav pill patterns until they are deliberately replaced.

When restructuring layout (sidebar → top nav), **re-skin** using those same primitives so the app stays one coherent system—not a mix of “old dashboard” and “new alien screens.”

### Dev-only routes / tabs not present on **`main`** (e.g. AI chat, Create with AI)

If **`dev`** ships features **`main`** never had UI for:

- Implement the screen using **the same patterns as `main`** for analogous flows (forms, lists, CTAs), e.g. [`PostTaskForm`](frontend/app/tasks/new/PostTaskForm.tsx)-style inputs, [`ChatTaskPanel`](frontend/components/tasks/ChatTaskPanel.tsx) wrapped in `Card` + matching section headers as `/tasks/new` or `/tasks`.
- Add **nav entries** (top nav or secondary menu) using the **same link/button styles** as other primary destinations—no one-off typography or colors unless the whole DS updates.
- Intro page shells: hero strip / intro copy should match [`frontend/app/page.tsx`](frontend/app/page.tsx) or [`frontend/app/tasks/chat/page.tsx`](frontend/app/tasks/chat/page.tsx) patterns already on **`dev`**, tightened to **`main`** token usage after merge.

**Rule:** Features come from **`dev`**; **look-and-feel** stays aligned with **`main`** unless you intentionally launch a full redesign token pass.

---

## Implementation order (high level)

1. **Git:** Merge **`dev` → `main`** (or PR) once you intend to ship current features; keep branch hygiene as above.
2. **Shell:** New `SiteHeader` + layout replacing [`AppShell`](frontend/components/shell/AppShell.tsx) / [`Sidebar`](frontend/components/shell/Sidebar.tsx); audit links (logo vs nav items).
3. **Home:** Rebuild [`frontend/app/page.tsx`](frontend/app/page.tsx) with hero + ticker + strip + embedded market section; reuse [`DashboardHome`](frontend/components/dashboard/DashboardHome.tsx) or fold KPIs where they fit the mock.
4. **Inner routes:** Trim duplicate top chrome where the global header replaces [`Topbar`](frontend/components/shell/Topbar.tsx); keep mobile usable.
5. **Changelog / implementation rollup:** Update [`CHANGELOG.md`](CHANGELOG.md) and [`docs/05-implementation-plan.md`](docs/05-implementation-plan.md) per workspace rules when implementation lands (`docs/` may be gitignored locally—use `-f` to commit if required).

---

## Truth vs marketing copy

Reference UI mentions multiple chains/stables; product today is **opBNB-focused**. Decide per string: marketing banner vs accurate labels (e.g. “opBNB” + optional “more chains” without implying live settlement).
