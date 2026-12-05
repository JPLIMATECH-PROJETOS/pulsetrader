export interface MarketQuote {
  price: number;
  timestamp: number;
  source: "Binance" | "brapi";
}

export function isB3Weekend(date: Date): boolean {
  const weekday = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    weekday: "short",
  }).format(date);
  return weekday === "Sat" || weekday === "Sun";
}

export function quoteState(
  symbol: string,
  quote: MarketQuote,
  now: Date,
): "LIVE" | "DELAYED" | "CLOSED" {
  if (symbol.startsWith("B3_") && isB3Weekend(now)) return "CLOSED";
  return now.getTime() - quote.timestamp > 90_000 ? "DELAYED" : "LIVE";
}

function validPrice(value: unknown): number {
  const price = typeof value === "string" ? Number(value) : value;
  if (typeof price !== "number" || !Number.isFinite(price) || price <= 0) {
    throw new Error("A fonte retornou uma cotação inválida.");
  }
  return price;
}

export async function fetchMarketQuote(symbol: string): Promise<MarketQuote> {
  const isB3 = symbol.startsWith("B3_");
  if (["B3_WIN", "B3_WDO", "B3_IBOV"].includes(symbol)) {
    throw new Error(
      "Cotação B3 indisponível para este ativo. É necessário conectar um serviço que forneça este índice ou contrato real; não usamos ativos substitutos.",
    );
  }
  const source = isB3 ? "brapi" : "Binance";
  const url = isB3
    ? `https://brapi.dev/api/quote/${encodeURIComponent(symbol.slice(3))}`
    : `https://api.binance.com/api/v3/ticker/price?symbol=${encodeURIComponent(symbol)}`;
  let response: Response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(12_000) });
  } catch {
    throw new Error(`${source} não respondeu. Sem cotação; tentaremos novamente no próximo ciclo.`);
  }
  if (!response.ok) {
    if (isB3 && [401, 403].includes(response.status)) {
      throw new Error(
        "brapi exige acesso autorizado para este ativo. Sem cotação até conectar uma fonte habilitada.",
      );
    }
    throw new Error(
      `${source}: cotação indisponível (HTTP ${response.status}). Tentaremos novamente no próximo ciclo.`,
    );
  }
  const data = (await response.json()) as {
    price?: unknown;
    results?: Array<{ symbol?: string; regularMarketPrice?: unknown; regularMarketTime?: string }>;
  };
  if (!isB3) return { price: validPrice(data.price), timestamp: Date.now(), source: "Binance" };
  const result = data.results?.[0];
  const timestamp = result?.regularMarketTime ? Date.parse(result.regularMarketTime) : NaN;
  if (result?.symbol !== symbol.slice(3) || !Number.isFinite(timestamp)) {
    throw new Error("brapi não retornou o ativo e o horário de cotação esperados.");
  }
  return { price: validPrice(result.regularMarketPrice), timestamp, source: "brapi" };
}
