/**
 * Webpack resolves `import("accounts")` from @wagmi/core/tempo even when Tempo is unused.
 * Optional peer `accounts` (tempoxyz) is not installed; this stub satisfies the bundler.
 * If you add Tempo: `pnpm add accounts` and remove the alias in next.config.ts.
 */
export default {};
