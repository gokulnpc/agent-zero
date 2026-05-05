# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Added a new Solana Rust contract workspace at `contracts/solana` using Anchor.
- Added `agent-zero-solana` program scaffolding that ports task escrow lifecycle state transitions, reputation updates, and arbitration-case state modeling from the existing Solidity contracts.
- Added `contracts/solana/README.md` with build instructions, PDA layout, and migration-next-step guidance.
- Added `docs/05-implementation-plan.md` implementation progress tracker for the Solana migration phases.

### Changed
- Updated root `README.md` and `contracts/README.md` to document dual contract tracks: existing Foundry Solidity contracts and the in-progress Solana Rust migration path.
