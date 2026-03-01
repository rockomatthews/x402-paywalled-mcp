# x402-paywalled-mcp

An MCP server that **paywalls tool calls** using **Base USDC** (x402-style flow).

## What this is
- Client requests a tool
- Server returns **payment_required** with a quote (merchant address + price)
- Client pays Base USDC
- Client retries with `txHash`
- Server verifies the onchain USDC `Transfer` event and returns the tool result

## Tools (MVP)
- `polymarket.edge_snapshot` — returns best bid/ask for YES/NO for a market slug (JSON artifact)

## Env
Create `.env`:

```bash
MERCHANT_BASE_ADDRESS=0x57585874DBf39B18df1AD2b829F18D6BFc2Ceb4b
BASE_RPC_URL=https://mainnet.base.org
CLOB_HOST=https://clob.polymarket.com
PRICE_EDGE_SNAPSHOT_USDC=0.25

# dev only
PAYWALL_DISABLED=false
```

## Run
```bash
npm i
npm run dev
```

## Optional: HTTP bridge (non-MCP clients)
Set `HTTP_PORT` and run the same server:

```bash
HTTP_PORT=8787 npm run dev
```

Endpoints:
- `GET /health`
- `GET /quote?tool=polymarket.edge_snapshot`
- `POST /tool/polymarket.edge_snapshot` with JSON: `{ marketSlug, txHash?, from? }`

If `txHash` is missing/invalid you’ll get a **402** JSON response with a quote.

## Expected paywall response
If you call a paid tool without `txHash`, the tool returns:

```json
{
  "error": "payment_required",
  "quote": {
    "chain": "base",
    "token": "USDC",
    "tokenAddress": "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    "merchant": "0x…",
    "priceUsdc": "0.25",
    "memo": "x402 tool call: polymarket.edge_snapshot"
  }
}
```

## Next
- Add `security.grade_lite`
- Add replay protection (nonce + one-time txHash binding)
- Add a small hosted HTTP bridge for non-MCP clients
