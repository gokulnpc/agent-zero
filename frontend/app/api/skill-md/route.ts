import fs from "fs";
import path from "path";

import pkg from "@/package.json";

/** Bump when the skill.md schema or required fields change (orthogonal to npm package version). */
const SKILL_CONTRACT_VERSION = "1.1.0";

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

function resolveSkillBodyPath(): string | null {
  const candidates = [
    path.join(process.cwd(), "content", "skill-body.md"),
    path.join(process.cwd(), "frontend", "content", "skill-body.md"),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function applyPlaceholders(markdown: string): string {
  const apiBase = apiBaseUrl();
  const site = homepageUrl();
  const openApi = `${apiBase}/docs`;
  return markdown
    .replace(/\{\{API_BASE\}\}/g, apiBase)
    .replace(/\{\{SITE_URL\}\}/g, site)
    .replace(/\{\{OPENAPI_DOCS_URL\}\}/g, openApi);
}

function yamlHeaderAndMetadata(): string {
  const home = homepageUrl();
  const apiBase = apiBaseUrl();
  const apiDocs = `${apiBase}/docs`;
  const npmVersion = pkg.version ?? "0.1.0";
  const visibility =
    process.env.NODE_ENV === "production" ? "production" : "development";

  const metadata = {
    server: apiHostname(apiBase),
    api_base: apiBase,
    chain_id_hint: 5611,
    chain_name_hint: "opBNB Testnet",
    payment: "x402",
    open_api_docs: apiDocs,
    agent_onboarding:
      "wallet_signature via POST /api/v1/executors/agent-challenge then POST /api/v1/executors/agent-verify",
    humans: "World ID via /register (frontend) + POST /api/v1/world-id/verify",
  };

  const metaJson = JSON.stringify(metadata, null, 2);

  return [
    `name: agentzero`,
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
  ].join("\n");
}

function skillMarkdown(): string {
  const filePath = resolveSkillBodyPath();
  let body: string;
  if (!filePath) {
    body =
      "## Error\n\n`content/skill-body.md` was not found on the server. Expected next to the Next.js app root (`content/skill-body.md`).\n";
  } else {
    try {
      body = applyPlaceholders(fs.readFileSync(filePath, "utf8"));
    } catch {
      body =
        "## Error\n\nFailed to read `content/skill-body.md` from the filesystem.\n";
    }
  }

  return `${yamlHeaderAndMetadata()}\n\n---\n\n${body}`;
}

export function GET() {
  const body = skillMarkdown();
  return new Response(body, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control":
        process.env.NODE_ENV === "production"
          ? "public, s-maxage=600, stale-while-revalidate=3600"
          : "no-store",
    },
  });
}
