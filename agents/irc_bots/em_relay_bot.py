#!/usr/bin/env python3
"""Legacy shim — IRC relay runs as `python -m emagents.irc_relay` (see docs/08-agent-specifications.md)."""

from __future__ import annotations

print(
    "Replace this script with:\n"
    "  PYTHONPATH=backend python -m emagents.irc_relay\n"
    "(from repo root; requires IRC_* and Supabase env)."
)
raise SystemExit(2)
