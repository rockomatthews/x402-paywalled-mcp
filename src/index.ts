import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";

import { makeQuote, verifyUsdcPaymentTx } from "./payments.js";
import { polymarketEdgeSnapshot, PolymarketEdgeSnapshotArgs } from "./tools/polymarket_edge_snapshot.js";

const TOOL_PRICE_USDC: Record<string, string> = {
  "polymarket.edge_snapshot": process.env.PRICE_EDGE_SNAPSHOT_USDC || "0.25",
};

function isPaidBypassEnabled() {
  return process.env.PAYWALL_DISABLED === "true";
}

function toolQuote(toolName: string) {
  const priceUsdc = TOOL_PRICE_USDC[toolName] || process.env.DEFAULT_PRICE_USDC || "1";
  return makeQuote({
    priceUsdc,
    memo: `x402 tool call: ${toolName}`,
  });
}

async function verifyPaymentOrThrow(toolName: string, input: any) {
  if (isPaidBypassEnabled()) return;

  const txHash = input?.txHash as `0x${string}` | undefined;
  const from = input?.from as `0x${string}` | undefined;
  if (!txHash) {
    const quote = toolQuote(toolName);
    const err: any = new Error("Payment required");
    err.code = 402;
    err.data = { quote };
    throw err;
  }

  const quote = toolQuote(toolName);
  const v = await verifyUsdcPaymentTx({
    txHash,
    to: quote.merchant as `0x${string}`,
    from,
    minAmountUsdc: quote.priceUsdc,
  });

  if (!v.ok) {
    const err: any = new Error("Payment invalid");
    err.code = 402;
    err.data = { quote, reason: v.reason };
    throw err;
  }
}

async function main() {
  const server = new Server(
    {
      name: "x402-paywalled-mcp",
      version: "0.1.0",
    },
    {
      capabilities: {
        tools: {},
      },
    }
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
      tools: [
        {
          name: "polymarket.edge_snapshot",
          description:
            "Paid snapshot of a Polymarket binary market book (YES/NO best bid/ask + sums). Returns a JSON artifact.",
          inputSchema: {
            type: "object",
            properties: {
              marketSlug: { type: "string", description: "Market slug" },
              txHash: { type: "string", description: "Base USDC payment tx hash (required unless PAYWALL_DISABLED=true)" },
              from: { type: "string", description: "Optional payer address to enforce" },
            },
            required: ["marketSlug"],
          },
        },
      ],
    };
  });

  server.setRequestHandler(CallToolRequestSchema, async (req) => {
    const tool = req.params.name;
    const input = (req.params.arguments || {}) as any;

    try {
      if (tool === "polymarket.edge_snapshot") {
        const args = PolymarketEdgeSnapshotArgs.parse({ marketSlug: input.marketSlug });
        await verifyPaymentOrThrow(tool, input);
        const out = await polymarketEdgeSnapshot({ marketSlug: args.marketSlug });
        return { content: [{ type: "text", text: JSON.stringify(out, null, 2) }] };
      }

      return {
        content: [{ type: "text", text: `Unknown tool: ${tool}` }],
        isError: true,
      };
    } catch (e: any) {
      if (e?.code === 402) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  error: "payment_required",
                  quote: e.data?.quote,
                  reason: e.data?.reason || null,
                  howTo:
                    "Pay Base USDC to quote.merchant then retry with {txHash}. You can optionally pass {from} to bind payer.",
                },
                null,
                2
              ),
            },
          ],
          isError: true,
        };
      }

      const msg = e?.message || String(e);
      return { content: [{ type: "text", text: msg }], isError: true };
    }
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});
