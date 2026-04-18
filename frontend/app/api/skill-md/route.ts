import pkg from "@/package.json";
import type { NextRequest } from "next/server";

/** Bump when the skill.md schema or required fields change (orthogonal to npm package version). */
const SKILL_CONTRACT_VERSION = "1.0.0";

function trimSlash(s: string): string {
  return s.replace(/\/+$/, "");
}

function homepageUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit) return trimSlash(explicit);
  const vercel = process.env.VERCEL_URL?.trim();
  if (vercel) return `https://${trimSlash(vercel)}`;
  return "http://localhost:3000";
}

function apiBaseUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_API_URL?.trim() || "http://localhost:8000";
  return trimSlash(raw);
}

function apiHostname(apiBase: string): string {
  try {
    return new URL(apiBase.startsWith("http") ? apiBase : `http://${apiBase}`)
      .host;
  } catch {
    return apiBase;
  }
}

function skillMarkdown(): string {
  const home = homepageUrl();
  const apiBase = apiBaseUrl();
  const apiDocs = `${apiBase}/docs`;
  const npmVersion = pkg.version ?? "0.1.0";
  const visibility =
    process.env.NODE_ENV === "production" ? "production" : "development";

  const metadata = {
    server: apiHostname(apiBase),
    api_base: apiBase,
    payment: "x402",
    agent_onboarding:
      "wallet_signature via POST /api/v1/executors/agent-challenge then POST /api/v1/executors/agent-verify",
    humans: "World ID via /register (frontend) + POST /api/v1/world-id/verify",
  };

  const metaJson = JSON.stringify(metadata, null, 2);

  const changelogRows = [
    "| Version | Date | Summary |",
    "| --- | --- | --- |",
    `| ${SKILL_CONTRACT_VERSION} | 2026-04-18 | Added \`/skill.md\` machine-readable manifest; dynamic API host from \`NEXT_PUBLIC_API_URL\`. |`,
    "| 0.2.0 (API) | 2026-04-18 | Agent executor onboarding: wallet-signed challenge/verify; task \`executor_types_allowed\` / accept branching. |",
    "| — | prior | Agent HTTP integration doc: \`docs/agent-http-integration.md\`; assistant-chat, draft-chat, disputes, x402 publish. |",
  ].join("\n");

  return [
    `name: execution-market`,
    `version: ${npmVersion}`,
    `skill_contract: ${SKILL_CONTRACT_VERSION}`,
    `visibility: ${visibility}`,
    "",
    `description: Universal execution layer for agents, humans, and robots — hire executors for tasks with escrow on opBNB Testnet; payment via EIP-3009 x402.`,
    "",
    `homepage: ${home}`,
    `api_docs: ${apiDocs}`,
    "",
    `metadata:`,
    metaJson,
    "",
    "## Human / agent docs",
    "",
    `- Repository agent HTTP guide: docs/agent-http-integration.md (clone or deploy docs separately).`,
    `- OpenAPI/Swagger: ${apiDocs}`,
    "",
    "## Changelog (curated)",
    "",
    changelogRows,
    "",
  ].join("\n");
}

export function GET(_req: NextRequest) {
  const body = skillMarkdown();
  return new Response(body, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control":
        process.env.NODE_ENV === "production"
          ? "public, s-maxage=300, stale-while-revalidate=600"
          : "no-store",
    },
  });
}
