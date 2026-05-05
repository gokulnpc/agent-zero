# Solana contracts (Rust / Anchor)

This directory contains the Solana-native contract migration for Agent Zero.

It ports the core on-chain responsibilities from Solidity to a single Anchor
program:

- escrow task lifecycle state machine (`publish -> accept -> submit -> verify -> release`)
- dispute/refund/cancel status transitions
- reputation updates for ERC-8004 agent IDs
- arbitration case scaffolding

## Layout

```text
contracts/solana
├── Anchor.toml
├── Cargo.toml
└── programs/
    └── agent-zero-solana/
        ├── Cargo.toml
        └── src/lib.rs
```

## Build

From repository root:

```bash
cargo check --manifest-path contracts/solana/Cargo.toml
```

If Anchor CLI is installed locally:

```bash
cd contracts/solana
anchor build
```

## Program model

The program uses PDAs for persistent state:

- `config`: `[b"config"]`
- `task`: `[b"task", task_id]`
- `reputation`: `[b"reputation", agent_erc8004_id_le_bytes]`
- `case`: `[b"case", task_id]`

### Notes on migration scope

This first migration focuses on preserving lifecycle semantics and role gating.
It does **not** yet include SPL token transfer plumbing for bounty custody.
Token movement should be added in the next phase via `anchor-spl` token account
constraints and CPI calls.

## Next integration steps

1. Add SPL token escrow accounts and payout/refund transfer CPIs.
2. Replace backend `web3.py` calls with Solana RPC + Anchor client account
   reads/writes.
3. Replace EVM x402/EIP-3009 payment assumptions with a Solana-compatible
   payment authorization model.
4. Update frontend wallet/transaction flows from wagmi/viem to Solana adapters.
