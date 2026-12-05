import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchMarketQuote, isB3Weekend, quoteState } from "@/lib/pulsetrade-market";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("real market data rules", () => {
  it("marks B3 closed on weekends in Brasília, including UTC day boundaries", () => {
    expect(isB3Weekend(new Date("2026-12-05T19:49:00Z"))).toBe(true);
    expect(isB3Weekend(new Date("2026-12-06T12:00:00Z"))).toBe(true);
    expect(isB3Weekend(new Date("2026-12-05T01:00:00Z"))).toBe(false);
    expect(isB3Weekend(new Date("2026-12-07T12:00:00Z"))).toBe(false);
  });

  it("does not classify closed or stale B3 quotes as live", () => {
    const now = new Date("2026-12-05T19:49:00Z");
    const quote = { price: 41.78, timestamp: now.getTime(), source: "brapi" as const };
    expect(quoteState("B3_PETR4", quote, now)).toBe("CLOSED");
    const monday = new Date("2026-12-07T14:00:00Z");
    expect(quoteState("B3_PETR4", { ...quote, timestamp: monday.getTime() - 90_001 }, monday)).toBe(
      "DELAYED",
    );
    expect(quoteState("B3_PETR4", { ...quote, timestamp: monday.getTime() }, monday)).toBe("LIVE");
  });

  it("keeps cryptocurrency live on weekends with a fresh real quote", () => {
    const now = new Date("2026-12-05T19:49:00Z");
    expect(
      quoteState("BTCUSDT", { price: 42847.83, timestamp: now.getTime(), source: "Binance" }, now),
    ).toBe("LIVE");
  });

  it.each(["B3_WIN", "B3_WDO", "B3_IBOV"])(
    "does not substitute another instrument for %s",
    async (symbol) => {
      const fetchMock = vi.fn();
      vi.stubGlobal("fetch", fetchMock);
      await expect(fetchMarketQuote(symbol)).rejects.toThrow("não usamos ativos substitutos");
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("returns the exact price supplied by Binance", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ price: "42847.83000000" })));
    vi.stubGlobal("fetch", fetchMock);
    const quote = await fetchMarketQuote("BTCUSDT");
    expect(quote.price).toBe(42847.83);
    expect(quote.source).toBe("Binance");
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "https://api.binance.com/api/v3/ticker/price?symbol=BTCUSDT",
    );
  });

  it("preserves the B3 source timestamp instead of presenting an old quote as current", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(
            JSON.stringify({
              results: [
                {
                  symbol: "PETR4",
                  regularMarketPrice: 41.78,
                  regularMarketTime: "2026-12-04T21:00:00.000Z",
                },
              ],
            }),
          ),
        ),
    );
    expect(await fetchMarketQuote("B3_PETR4")).toEqual({
      price: 41.78,
      timestamp: Date.parse("2026-12-04T21:00:00.000Z"),
      source: "brapi",
    });
  });

  it("never generates a simulated price after a source failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    await expect(fetchMarketQuote("BTCUSDT")).rejects.toThrow("Binance não respondeu");
    await expect(fetchMarketQuote("B3_PETR4")).rejects.toThrow("brapi não respondeu");
  });

  it("reports provider authorization failures instead of simulating B3", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 401 })));
    await expect(fetchMarketQuote("B3_VALE3")).rejects.toThrow("brapi exige acesso autorizado");
  });

  it.each(["NaN", "0", "-2", "Infinity", ""])("rejects invalid source price %s", async (price) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ price }))));
    await expect(fetchMarketQuote("BTCUSDT")).rejects.toThrow("cotação inválida");
  });
});
