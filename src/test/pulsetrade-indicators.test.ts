import { describe, expect, it } from "vitest";
import {
  analyzePrices,
  formatPrice,
  normalizeSymbol,
} from "@/lib/pulsetrade-indicators";

describe("PulseTrade indicators", () => {
  it("normalizes B3 stocks and crypto symbols", () => {
    expect(normalizeSymbol("petr4")).toBe("B3_PETR4");
    expect(normalizeSymbol("btc")).toBe("BTCUSDT");
    expect(normalizeSymbol("ETHUSDT")).toBe("ETHUSDT");
    expect(normalizeSymbol("B3_WIN")).toBe("B3_WIN");
  });

  it("formats B3 futures and crypto prices with expected precision", () => {
    expect(formatPrice(129500, "B3_WIN")).toContain("pts");
    expect(formatPrice(5785.5, "B3_WDO")).toBe("5785,5 pts");
    expect(formatPrice(0.0000125, "PEPEUSDT")).toBe("0.00001250");
  });

  it("detects bullish breakout with positive Didi Index", () => {
    const rising = Array.from({ length: 25 }, (_, i) => 100 + i * 2);
    const snap = analyzePrices(rising, 20);
    expect(snap).not.toBeNull();
    expect(snap?.trend).toBe("UP");
    expect(snap?.signal).toBe("BUY");
  });
});