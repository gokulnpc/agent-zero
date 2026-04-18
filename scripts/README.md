# Scripts

## FastAPI E2E helpers

From repo root, with **`backend`** venv active and **`PYTHONPATH=.`** pointing at **`backend`** (see each script’s header):

- **`test_manual_review_prep_flow.py`** — x402 publish → accept → multipart evidence submit; prints **`GET /api/v1/tasks/{id}`** and a frontend URL for manual **approve / dispute / verify** (stops before those steps). Env matches **`test_accept_submit_verify_flow.py`** (`PUBLISH_TEST_REQUESTER_PRIVATE_KEY`, optional **`ACCEPT_FLOW_EXECUTOR_PRIVATE_KEY`**, **`MOCK_USDC_ADDRESS`**, **`EM_ESCROW_ADDRESS`**).

## Greenfield (BNB testnet)

1. `npm install`
2. Set `DEPLOYER_PRIVATE_KEY` and Greenfield tBNB in repo root `.env` (see root `.env.example`).
3. Create buckets once: `npm run setup-greenfield-buckets`
4. Upload a file: `npm run upload-greenfield -- --file ./image.png --task-id tk_abc123`

With `USE_GREENFIELD_UPLOAD=true`, the FastAPI `POST /api/v1/tasks/{id}/submit` (multipart file) runs `upload-greenfield.ts` and uses the returned public URL + SHA-256 for `submitEvidence`.

## Contracts

After `cd ../contracts && forge build`: `npm run deploy-contracts`
