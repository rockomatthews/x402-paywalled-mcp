export type Market = {
  question: string;
  market_slug: string;
  active: boolean;
  closed: boolean;
  archived: boolean;
  accepting_orders: boolean;
  enable_order_book: boolean;
  tokens: Array<{ token_id: string; outcome: string }>;
};

export async function fetchMarkets(host: string, cursor?: string, limit = 200) {
  const url = new URL("/markets", host);
  url.searchParams.set("limit", String(limit));
  if (cursor) url.searchParams.set("next_cursor", cursor);

  const res = await fetch(url, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`markets fetch failed: ${res.status} ${await res.text()}`);
  return (await res.json()) as { data: Market[]; next_cursor?: string };
}

export async function findMarketBySlug(host: string, slug: string): Promise<Market | null> {
  let cursor: string | undefined;
  const target = slug.toLowerCase();
  for (let i = 0; i < 25; i++) {
    const page = await fetchMarkets(host, cursor, 200);
    cursor = page.next_cursor;
    for (const m of page.data) {
      if (String(m.market_slug || "").toLowerCase() === target) return m;
    }
    if (!cursor) break;
  }
  return null;
}

export type BookLevel = { price: string; size: string };
export type Book = { bids: BookLevel[]; asks: BookLevel[] };

export async function fetchBook(host: string, tokenId: string): Promise<Book> {
  const url = new URL("/book", host);
  url.searchParams.set("token_id", tokenId);

  const res = await fetch(url, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`book fetch failed (${tokenId}): ${res.status} ${await res.text()}`);
  return (await res.json()) as Book;
}

export function bestAsk(book: Book) {
  const top = book.asks?.[0];
  if (!top) return null;
  return { price: Number(top.price), size: Number(top.size) };
}

export function bestBid(book: Book) {
  const top = book.bids?.[0];
  if (!top) return null;
  return { price: Number(top.price), size: Number(top.size) };
}
