import path from "path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@worldcoin/idkit", "@worldcoin/idkit-core", "@worldcoin/idkit-server"],
  // Monorepo: avoid wrong workspace root when multiple lockfiles exist (see Next.js warning).
  outputFileTracingRoot: path.join(process.cwd(), ".."),
  webpack: (config) => {
    // @wagmi/core tempo connectors use `import("accounts")` (optional peer). Webpack must resolve it.
    config.resolve.alias = {
      ...config.resolve.alias,
      accounts: path.join(process.cwd(), "lib/wagmi-stub-accounts.mjs"),
    };
    return config;
  },
  async rewrites() {
    return [{ source: "/skill.md", destination: "/api/skill-md" }];
  },
};

export default nextConfig;
