import http from "node:http";

import { polymarketEdgeSnapshot, PolymarketEdgeSnapshotArgs } from "./tools/polymarket_edge_snapshot.js";
import { paymentErrorResponse, toolQuote, verifyPaymentOrThrow } from "./paywall.js";

function readJson(req: http.IncomingMessage): Promise<any> {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (e) {
        reject(new Error("Invalid JSON"));
      }
    });
  });
}

function send(res: http.ServerResponse, status: number, body: any) {
  const payload = JSON.stringify(body, null, 2);
  res.statusCode = status;
  res.setHeader("content-type", "application/json");
  res.end(payload);
}

export function startHttpBridge() {
  const port = Number(process.env.HTTP_PORT || "0");
  if (!port) return null;

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

      if (req.method === "GET" && url.pathname === "/health") {
        return send(res, 200, { ok: true });
      }

      if (req.method === "GET" && url.pathname === "/quote") {
        const tool = url.searchParams.get("tool") || "";
        if (!tool) return send(res, 400, { error: "Missing tool" });
        return send(res, 200, { ok: true, quote: toolQuote(tool) });
      }

      // POST /tool/polymarket.edge_snapshot
      if (req.method === "POST" && url.pathname === "/tool/polymarket.edge_snapshot") {
        const body = await readJson(req);
        const args = PolymarketEdgeSnapshotArgs.parse({ marketSlug: body.marketSlug });
        await verifyPaymentOrThrow("polymarket.edge_snapshot", body);
        const out = await polymarketEdgeSnapshot({ marketSlug: args.marketSlug });
        return send(res, 200, { ok: true, result: out });
      }

      return send(res, 404, { error: "Not found" });
    } catch (e: any) {
      if (e?.code === 402) {
        return send(res, 402, paymentErrorResponse(e));
      }
      if (e?.name === "ZodError") {
        return send(res, 400, { error: "Invalid input", details: e.issues });
      }
      return send(res, 500, { error: e?.message || "Server error" });
    }
  });

  server.listen(port, () => {
    // eslint-disable-next-line no-console
    console.error(`[http] bridge listening on :${port}`);
  });

  return server;
}
