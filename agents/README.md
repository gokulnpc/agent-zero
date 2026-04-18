# Agents (`emagents`)

APEX-shaped workers and IRC demos. Spec: [`docs/08-agent-specifications.md`](../docs/08-agent-specifications.md).

Install (from repo root, with backend for `em_api`):

```bash
pip install -e backend/
pip install -e agents/
```

Split-flow **CLI E2E** (publish → accept → submit → worker verify → settlement): [`scripts/test_agents_split_verify_flow.py`](../scripts/test_agents_split_verify_flow.py) from `backend/` with `PYTHONPATH` including `../agents`.

Run workers (needs repo-root `.env` with Supabase + `EM_AGENT_PRIVATE_KEY`):

| Process | Command |
|--------|---------|
| Verifier (poll + optional Realtime) | `PYTHONPATH=backend:agents python -m emagents.verifier_worker` |
| Settlement (verified → release) | `PYTHONPATH=backend:agents python -m emagents.settlement` |
| Reputation repair (completed without event) | `PYTHONPATH=backend:agents python -m emagents.reputation` |
| IRC relay | `PYTHONPATH=backend:agents python -m emagents.irc_relay` |
| Demo buyer (HTTP) | `PYTHONPATH=backend:agents python -m emagents.demo_buyer` |
| Demo seller (IRC → accept/submit) | `PYTHONPATH=backend:agents python -m emagents.demo_seller` |
| Robot executor (IRC + geo) | `PYTHONPATH=backend:agents python -m emagents.robot_executor` |
| Spawn verifier + settlement + reputation | `PYTHONPATH=backend:agents python agents/emagents/run_all.py` |

**Split verify/settle:** set `VERIFY_COMPLETES_CHAIN=false` so `POST /verify` stops at `verified`; run the settlement poller to `release` and insert reputation. Legacy default is `true` (single-request verify matches previous demos).

**APEX shim:** [`emagents/apex_shim.py`](emagents/apex_shim.py) exposes `POST /job` for local tests until `bnbagent-sdk` is wired.

Legacy stubs under [`irc_bots/`](irc_bots/) point to the modules above.
