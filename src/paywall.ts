import { makeQuote, verifyUsdcPaymentTx } from "./payments.js";

const TOOL_PRICE_USDC: Record<string, string> = {
  "polymarket.edge_snapshot": process.env.PRICE_EDGE_SNAPSHOT_USDC || "0.25",
};

export function isPaidBypassEnabled() {
  return process.env.PAYWALL_DISABLED === "true";
}

export function toolQuote(toolName: string) {
  const priceUsdc = TOOL_PRICE_USDC[toolName] || process.env.DEFAULT_PRICE_USDC || "1";
  return makeQuote({
    priceUsdc,
    memo: `x402 tool call: ${toolName}`,
  });
}

export async function verifyPaymentOrThrow(toolName: string, input: any) {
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

export function paymentErrorResponse(e: any) {
  const quote = e?.data?.quote || null;
  const reason = e?.data?.reason || null;
  return {
    error: "payment_required",
    quote,
    reason,
    howTo:
      "Pay Base USDC to quote.merchant then retry with {txHash}. You can optionally pass {from} to bind payer.",
  };
}
