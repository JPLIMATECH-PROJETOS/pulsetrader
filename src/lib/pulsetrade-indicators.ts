export interface AssetOption {
  value: string;
  label: string;
}

export const B3_ASSETS: AssetOption[] = [
  { value: "B3_WIN", label: "WINFUT / WIN$ (Mini Índice)" },
  { value: "B3_WDO", label: "WDOFUT / WDO$ (Mini Dólar)" },
  { value: "B3_IBOV", label: "IBOV (Índice Bovespa)" },
  { value: "B3_PETR4", label: "PETR4.SA (Petrobras PN)" },
  { value: "B3_VALE3", label: "VALE3.SA (Vale ON)" },
  { value: "B3_ITUB4", label: "ITUB4.SA (Itaú Unibanco)" },
  { value: "B3_BBDC4", label: "BBDC4.SA (Bradesco)" },
  { value: "B3_BBAS3", label: "BBAS3.SA (Banco do Brasil)" },
  { value: "B3_WEGE3", label: "WEGE3.SA (WEG)" },
  { value: "B3_MGLU3", label: "MGLU3.SA (Magazine Luiza)" },
];

export const CRYPTO_ASSETS: AssetOption[] = [
  { value: "PEPEUSDT", label: "PEPE / USDT" },
  { value: "MUBARAKUSDT", label: "MUBARAK / USDT" },
  { value: "BTCUSDT", label: "BTC / USDT" },
  { value: "ETHUSDT", label: "ETH / USDT" },
  { value: "SOLUSDT", label: "SOL / USDT" },
];

export function normalizeSymbol(rawInput: string): string {
  let clean = rawInput.trim().toUpperCase().replace(/\s+/g, "");
  if (!clean) return "";
  const isQuotePair =
    (clean.endsWith("USDT") && clean.length > 4) ||
    (clean.endsWith("BRL") && clean.length > 3) ||
    (clean.endsWith("BTC") && clean.length > 3);
  if (!clean.startsWith("B3_") && !isQuotePair) {
    if (/^[A-Z]{4}[0-9]{1,2}$/.test(clean)) {
      clean = `B3_${clean}`;
    } else {
      clean = `${clean}USDT`;
    }
  }
  return clean;
}

export function formatCustomLabel(symbol: string): string {
  return symbol.startsWith("B3_")
    ? `${symbol.replace("B3_", "")} (B3 Mercado)`
    : `${symbol.replace("USDT", " / USDT")} (Binance)`;
}

export function getDecimals(price: number, symbol: string): number {
  if (symbol === "B3_WIN" || symbol === "B3_IBOV") return 0;
  if (symbol === "B3_WDO") return 1;
  if (price === 0) return 2;
  if (price < 0.0001) return 8;
  if (price < 0.01) return 6;
  if (price < 1) return 5;
  return 2;
}

export function formatPrice(val: number, symbol: string): string {
  if (symbol === "B3_WIN" || symbol === "B3_IBOV") {
    return `${Math.round(val).toLocaleString("pt-BR")} pts`;
  }
  if (symbol === "B3_WDO") {
    return `${val.toFixed(1).replace(".", ",")} pts`;
  }
  return val.toFixed(getDecimals(val, symbol));
}

export function calcSMA(data: number[], period: number): number[] {
  const res: number[] = [];
  for (let i = 0; i < data.length; i++) {
    const start = i < period - 1 ? 0 : i - period + 1;
    const slice = data.slice(start, i + 1);
    const sum = slice.reduce((a, b) => a + b, 0);
    res.push(slice.length > 0 ? sum / slice.length : 0);
  }
  return res;
}

export function calcEMA(data: number[], period: number): number[] {
  const first = data[0];
  if (first === undefined) return [];
  const k = 2 / (period + 1);
  const ema: number[] = [first];
  for (let i = 1; i < data.length; i++) {
    const cur = data[i] ?? first;
    const prev = ema[i - 1] ?? first;
    ema.push(cur * k + prev * (1 - k));
  }
  return ema;
}

export function calcStochastic(prices: number[], period = 8): number {
  if (prices.length < period) return 50;
  const slice = prices.slice(-period);
  const low = Math.min(...slice);
  const high = Math.max(...slice);
  const last = prices[prices.length - 1] ?? low;
  if (high === low) return 50;
  return ((last - low) / (high - low)) * 100;
}

export function calcTRIX(prices: number[]): { trix: number; signal: number } {
  if (prices.length < 15) return { trix: 0, signal: 0 };
  const e1 = calcEMA(prices, 9);
  const e2 = calcEMA(e1, 9);
  const e3 = calcEMA(e2, 9);
  const trixArr: number[] = [0];
  for (let i = 1; i < e3.length; i++) {
    const cur = e3[i] ?? 0;
    const prev = e3[i - 1] ?? 1;
    trixArr.push(prev !== 0 ? ((cur - prev) / prev) * 10000 : 0);
  }
  const sigArr = calcEMA(trixArr, 4);
  return {
    trix: trixArr[trixArr.length - 1] ?? 0,
    signal: sigArr[sigArr.length - 1] ?? 0,
  };
}

export interface MarketSnapshot {
  price: number;
  low: number;
  high: number;
  posPct: number;
  didiShort: number;
  didiLong: number;
  strengthPct: number;
  stochK: number;
  trixBullish: boolean;
  trend: "UP" | "DOWN" | "NEUTRAL";
  signal: "BUY" | "SELL" | null;
  chartPrices: number[];
  mm3: number[];
  mm8: number[];
  mm20: number[];
  didiShortSeries: number[];
  didiLongSeries: number[];
}

export function analyzePrices(prices: number[], winSize: number): MarketSnapshot | null {
  const price = prices[prices.length - 1];
  if (price === undefined) return null;

  const pastSlice = prices.slice(-winSize - 1, -1);
  if (pastSlice.length < 5) return null;

  const pastLow = Math.min(...pastSlice);
  const pastHigh = Math.max(...pastSlice);
  const currentSlice = prices.slice(-winSize);
  const low = Math.min(...currentSlice);
  const high = Math.max(...currentSlice);
  const range = high - low || price * 0.0001;
  const posPct = ((price - low) / range) * 100;

  const mm3All = calcSMA(prices, 3);
  const mm8All = calcSMA(prices, 8);
  const mm20All = calcSMA(prices, 20);

  const didiShortAll = mm3All.map((v, i) => {
    const base = mm8All[i] || 1;
    return (v / base - 1) * 1000;
  });
  const didiLongAll = mm20All.map((v, i) => {
    const base = mm8All[i] || 1;
    return (v / base - 1) * 1000;
  });

  const curShort = didiShortAll[didiShortAll.length - 1] ?? 0;
  const curLong = didiLongAll[didiLongAll.length - 1] ?? 0;
  const spreadDidi = Math.abs(curShort - curLong);
  const strengthPct = Math.min(100, Math.max(5, Math.round(spreadDidi * 35)));
  const stochK = calcStochastic(prices, 8);
  const trixData = calcTRIX(prices);
  const trixBullish = trixData.trix >= trixData.signal;

  let trend: "UP" | "DOWN" | "NEUTRAL" = "NEUTRAL";
  if (curShort > 0 && curLong < 0) trend = "UP";
  else if (curShort < 0 && curLong > 0) trend = "DOWN";

  let signal: "BUY" | "SELL" | null = null;
  if (prices.length >= 15) {
    if (price >= pastHigh && trend === "UP") signal = "BUY";
    else if (price <= pastLow && trend === "DOWN") signal = "SELL";
  }

  return {
    price,
    low,
    high,
    posPct,
    didiShort: curShort,
    didiLong: curLong,
    strengthPct,
    stochK,
    trixBullish,
    trend,
    signal,
    chartPrices: currentSlice,
    mm3: mm3All.slice(-winSize),
    mm8: mm8All.slice(-winSize),
    mm20: mm20All.slice(-winSize),
    didiShortSeries: didiShortAll.slice(-winSize),
    didiLongSeries: didiLongAll.slice(-winSize),
  };
}