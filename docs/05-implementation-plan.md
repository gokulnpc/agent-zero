# 05 — Implementation Plan

## Implementation progress

Current phase: **Phase 1 — Solana Rust contract workspace bootstrap**

- [x] Phase 1: Create Solana Rust/Anchor workspace under `contracts/solana`
- [ ] Phase 2: Add SPL token custody + payout/refund transfer logic
- [ ] Phase 3: Migrate backend chain adapter from EVM/web3 to Solana RPC
- [ ] Phase 4: Migrate frontend wallet + transaction flow to Solana stack
- [ ] Phase 5: End-to-end integration tests and deployment pipeline update

Blockers / notes:

- Anchor CLI is not preinstalled in this environment; `cargo check` is used for compile validation.
- Existing backend, frontend, and x402 facilitator remain EVM-coupled and require separate migration phases.

## Phase specifications

### Phase 1 — Solana contract baseline

- Stand up a Rust workspace for Solana contracts.
- Implement escrow lifecycle, reputation, and arbitration state accounts/instructions.
- Add migration documentation and build instructions.

### Phase 2 — Token settlement parity

- Introduce SPL token escrow custody and secure release/refund flows.
- Add CPI-based transfer paths and access controls matching current business semantics.

### Phase 3 — Backend migration

- Replace EVM ABI calls with Solana program/account interactions.
- Update env/config contract identifiers to program IDs and Solana RPC settings.

### Phase 4 — Frontend migration

- Replace EVM wallet/config flows with Solana wallet adapter + transaction building.
- Ensure publish/accept/submit/verify UX remains feature-parity with current behavior.

### Phase 5 — Verification and deployment

- Add integration tests for end-to-end task lifecycle on Solana.
- Add deployment scripts and operator documentation for Solana program rollout.
