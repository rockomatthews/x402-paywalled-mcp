import { z } from "zod";
import { bestAsk, bestBid, fetchBook, findMarketBySlug } from "../polymarket";

export const PolymarketEdgeSnapshotArgs = z.object({
  marketSlug: z.string().min(3),
});

export async function polymarketEdgeSnapshot(opts: { marketSlug: string }) {
  const host = process.env.CLOB_HOST || "https://clob.polymarket.com";
  const m = await findMarketBySlug(host, opts.marketSlug);
  if (!m) throw new Error(`market not found for slug: ${opts.marketSlug}`);

  const yes = m.tokens.find((t) => t.outcome.toUpperCase() === "YES");
  const no = m.tokens.find((t) => t.outcome.toUpperCase() === "NO");
  if (!yes || !no) throw new Error("expected YES/NO binary market");

  const [yesBook, noBook] = await Promise.all([fetchBook(host, yes.token_id), fetchBook(host, no.token_id)]);

  const yesAsk = bestAsk(yesBook);
  const yesBid = bestBid(yesBook);
  const noAsk = bestAsk(noBook);
  const noBid = bestBid(noBook);

  const sumAsk = yesAsk && noAsk ? yesAsk.price + noAsk.price : null;
  const sumBid = yesBid && noBid ? yesBid.price + noBid.price : null;

  return {
    market: {
      slug: m.market_slug,
      question: m.question,
    },
    yes: { bestAsk: yesAsk, bestBid: yesBid },
    no: { bestAsk: noAsk, bestBid: noBid },
    sums: { yesAskPlusNoAsk: sumAsk, yesBidPlusNoBid: sumBid },
    note:
      "This is a snapshot artifact. Edge interpretation depends on fees, depth, and execution latency. Alerts-first recommended.",
  };
}
