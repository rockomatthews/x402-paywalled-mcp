import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";

import { startHttpBridge } from "./http.js";
import { paymentErrorResponse, verifyPaymentOrThrow } from "./paywall.js";
import { polymarketEdgeSnapshot, PolymarketEdgeSnapshotArgs } from "./tools/polymarket_edge_snapshot.js";

async function main() {
  // Optional HTTP bridge for non-MCP clients
  startHttpBridge();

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
          content: [{ type: "text", text: JSON.stringify(paymentErrorResponse(e), null, 2) }],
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
