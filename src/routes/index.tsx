import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Trash2, X } from "lucide-react";
import { PulseCharts } from "@/components/PulseCharts";
import { Button } from "@/components/ui/button";
import { InvestmentWarning } from "@/components/PulseNavigation";
import {
  fetchMarketQuote,
  isB3Weekend,
  quoteState,
  type MarketQuote,
} from "@/lib/pulsetrade-market";
import { createSilentWavUrl, playAlertTone, stopAllAudio } from "@/lib/pulsetrade-audio";
import {
  B3_ASSETS,
  CRYPTO_ASSETS,
  analyzePrices,
  formatCustomLabel,
  formatPrice,
  normalizeSymbol,
  type AssetOption,
  type MarketSnapshot,
} from "@/lib/pulsetrade-indicators";

const STORAGE_KEY_ASSET = "pulsetrade_last_asset";
const STORAGE_KEY_CUSTOM = "pulsetrade_custom_assets";
const STORAGE_KEY_POPUP = "pulsetrade_popup_duration";

interface AlertLogEntry {
  id: string;
  time: string;
  title: string;
  message: string;
  side: "BUY" | "SELL" | "INFO";
}

interface PopupState {
  title: string;
  message: string;
  side: "BUY" | "SELL";
}

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "PulseTrade Alert - Mercado Completo & Didi Index" },
      {
        name: "description",
        content:
          "Monitoramento em tempo real de B3 e Cripto com Didi Index, TRIX, Estocástico e alertas móveis.",
      },
      { property: "og:title", content: "PulseTrade Alert - Mercado Completo & Didi Index" },
      {
        property: "og:description",
        content:
          "Monitoramento em tempo real de B3 e Cripto com Didi Index, TRIX, Estocástico e alertas móveis.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const [selectedAsset, setSelectedAsset] = useState("B3_WIN");
  const [customAssets, setCustomAssets] = useState<AssetOption[]>([]);
  const [catalog, setCatalog] = useState<AssetOption[]>(B3_ASSETS);
  const [catalogStatus, setCatalogStatus] = useState("Carregando lista do mercado...");
  const [searchInput, setSearchInput] = useState("");
  const [windowSize, setWindowSize] = useState(30);
  const [intervalMs, setIntervalMs] = useState(2500);
  const [popupDuration, setPopupDuration] = useState(5000);
  const [alertsEnabled, setAlertsEnabled] = useState(false);
  const [bgEnabled, setBgEnabled] = useState(false);
  const [wakeActive, setWakeActive] = useState(false);
  const [connStatus, setConnStatus] = useState<{ label: string; live: boolean }>({
    label: "CONECTANDO",
    live: true,
  });
  const [tickCount, setTickCount] = useState(0);
  const [snapshot, setSnapshot] = useState<MarketSnapshot | null>(null);
  const [lastQuote, setLastQuote] = useState<MarketQuote | null>(null);
  const [marketMessage, setMarketMessage] = useState("Consultando a fonte de mercado...");
  const [popup, setPopup] = useState<PopupState | null>(null);
  const [logs, setLogs] = useState<AlertLogEntry[]>([
    {
      id: "init",
      time: "",
      title: "",
      message: "Nenhum sinal registrado nesta sessão.",
      side: "INFO",
    },
  ]);

  const pricesRef = useRef<number[]>([]);
  const requestVersionRef = useRef(0);
  const inFlightRef = useRef<number | null>(null);
  const lastB3TimestampRef = useRef(0);
  const lastSignalTimeRef = useRef(0);
  const popupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const silentAudioRef = useRef<HTMLAudioElement | null>(null);
  const alertsEnabledRef = useRef(alertsEnabled);
  const bgEnabledRef = useRef(bgEnabled);
  const popupDurationRef = useRef(popupDuration);
  const windowSizeRef = useRef(windowSize);
  const selectedAssetRef = useRef(selectedAsset);

  alertsEnabledRef.current = alertsEnabled;
  bgEnabledRef.current = bgEnabled;
  popupDurationRef.current = popupDuration;
  windowSizeRef.current = windowSize;
  selectedAssetRef.current = selectedAsset;

  const allAssets = useMemo(
    () => [...B3_ASSETS, ...CRYPTO_ASSETS, ...customAssets],
    [customAssets],
  );

  const currentAssetLabel = useMemo(
    () => allAssets.find((a) => a.value === selectedAsset)?.label ?? selectedAsset,
    [allAssets, selectedAsset],
  );

  const isCustomSelected = useMemo(
    () => customAssets.some((a) => a.value === selectedAsset),
    [customAssets, selectedAsset],
  );

  // Restore saved preferences on client mount
  useEffect(() => {
    try {
      const savedCustoms = JSON.parse(
        localStorage.getItem(STORAGE_KEY_CUSTOM) || "[]",
      ) as AssetOption[];
      if (Array.isArray(savedCustoms) && savedCustoms.length > 0) {
        setCustomAssets(savedCustoms);
      }
      const lastAsset = localStorage.getItem(STORAGE_KEY_ASSET);
      if (lastAsset) setSelectedAsset(lastAsset);
      const savedPopup = localStorage.getItem(STORAGE_KEY_POPUP);
      if (savedPopup !== null) {
        const parsed = Number.parseInt(savedPopup, 10);
        if (!Number.isNaN(parsed)) setPopupDuration(parsed);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  // Initialize silent audio for background mode
  useEffect(() => {
    const audio = silentAudioRef.current;
    if (!audio) return;
    const url = createSilentWavUrl();
    audio.src = url;
    audio.volume = 0.01;
    return () => {
      URL.revokeObjectURL(url);
    };
  }, []);

  // Load market catalog from Binance
  useEffect(() => {
    let cancelled = false;
    fetch("https://api.binance.com/api/v3/exchangeInfo")
      .then((res) => {
        if (!res.ok) throw new Error("Falha catálogo");
        return res.json() as Promise<{
          symbols: Array<{ status: string; quoteAsset: string; baseAsset: string; symbol: string }>;
        }>;
      })
      .then((data) => {
        if (cancelled) return;
        const pairs: AssetOption[] = data.symbols
          .filter(
            (s) => s.status === "TRADING" && (s.quoteAsset === "USDT" || s.quoteAsset === "BRL"),
          )
          .map((s) => ({ value: s.symbol, label: `${s.baseAsset} / ${s.quoteAsset} (Binance)` }));
        setCatalog([...B3_ASSETS, ...pairs]);
        setCatalogStatus(`${pairs.length + B3_ASSETS.length} ativos`);
      })
      .catch(() => {
        if (!cancelled) setCatalogStatus("Catálogo offline");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const hidePopup = useCallback(() => {
    setPopup(null);
    if (popupTimerRef.current) {
      clearTimeout(popupTimerRef.current);
      popupTimerRef.current = null;
    }
  }, []);

  const triggerAlert = useCallback(
    (title: string, message: string, side: "BUY" | "SELL") => {
      const now = Date.now();
      if (now - lastSignalTimeRef.current < 5000) return;
      lastSignalTimeRef.current = now;

      const timeStr = new Date().toLocaleTimeString("pt-BR");
      setLogs((prev) => [
        { id: `${now}-${Math.random()}`, time: timeStr, title, message, side },
        ...prev.slice(0, 49),
      ]);

      if (!alertsEnabledRef.current) return;

      if (popupTimerRef.current) clearTimeout(popupTimerRef.current);
      setPopup({ title, message, side });
      if (popupDurationRef.current > 0) {
        popupTimerRef.current = setTimeout(hidePopup, popupDurationRef.current);
      }

      playAlertTone(side);
      if ("vibrate" in navigator) {
        navigator.vibrate(side === "BUY" ? [150, 80, 150] : [300, 100, 300]);
      }
      if ("Notification" in window && Notification.permission === "granted") {
        new Notification(title, { body: message });
      }
    },
    [hidePopup],
  );

  const stopBackgroundMode = useCallback(() => {
    const audio = silentAudioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    setBgEnabled(false);
  }, []);

  const updateMediaSession = useCallback(
    (priceText: string) => {
      if (!("mediaSession" in navigator) || !bgEnabledRef.current) return;
      const shortName = selectedAssetRef.current.replace("B3_", "");
      navigator.mediaSession.metadata = new MediaMetadata({
        title: `${shortName}: ${priceText}`,
        artist: "PulseTrade - Setup Didi Index",
        album: "Toque Pause para desligar",
      });
      navigator.mediaSession.setActionHandler("pause", stopBackgroundMode);
      navigator.mediaSession.setActionHandler("stop", stopBackgroundMode);
    },
    [stopBackgroundMode],
  );

  const processTick = useCallback(
    (price: number) => {
      setTickCount((c) => c + 1);
      const nextPrices = [...pricesRef.current, price];
      if (nextPrices.length > 150) nextPrices.shift();
      pricesRef.current = nextPrices;

      const result = analyzePrices(nextPrices, windowSizeRef.current);
      if (!result) return;

      setSnapshot(result);
      const symbol = selectedAssetRef.current;
      const formatted = formatPrice(result.price, symbol);
      updateMediaSession(formatted);

      if (result.signal) {
        const shortName = symbol.replace("B3_", "");
        if (result.signal === "BUY") {
          triggerAlert(
            `SINAL DE COMPRA (${shortName})`,
            `Rompimento de Resistência em ${formatted} com Didi Index favorável de Alta (Força: ${result.strengthPct}%)`,
            "BUY",
          );
        } else {
          triggerAlert(
            `SINAL DE VENDA (${shortName})`,
            `Rompimento de Suporte em ${formatted} com Didi Index favorável de Baixa (Força: ${result.strengthPct}%)`,
            "SELL",
          );
        }
      }
    },
    [triggerAlert, updateMediaSession],
  );

  const fetchPrice = useCallback(async () => {
    const symbol = selectedAssetRef.current;
    const version = requestVersionRef.current;
    if (inFlightRef.current === version) return;
    inFlightRef.current = version;
    const closed = symbol.startsWith("B3_") && isB3Weekend(new Date());
    if (closed) setConnStatus({ label: "B3 · MERCADO FECHADO", live: false });
    try {
      const quote = await fetchMarketQuote(symbol);
      if (version !== requestVersionRef.current || symbol !== selectedAssetRef.current) return;
      setLastQuote(quote);
      const state = quoteState(symbol, quote, new Date());
      if (state !== "LIVE") {
        pricesRef.current = [];
        lastB3TimestampRef.current = 0;
        setSnapshot(null);
        hidePopup();
        setConnStatus({
          label: state === "CLOSED" ? "B3 · MERCADO FECHADO" : "COTAÇÃO DEFASADA",
          live: false,
        });
        setMarketMessage(
          state === "CLOSED"
            ? "A B3 não negocia aos fins de semana. Última cotação real disponível abaixo; sinais suspensos."
            : "A fonte retornou uma cotação com mais de 90 segundos. Pode haver atraso ou sessão encerrada; sinais suspensos.",
        );
        return;
      }
      setConnStatus({
        label: quote.source === "Binance" ? "BINANCE · AO VIVO" : "B3 · COTAÇÃO RECENTE",
        live: true,
      });
      setMarketMessage(
        quote.source === "Binance"
          ? "Mercado cripto · negociação 24 horas. Fonte: Binance."
          : "Fonte: brapi. O horário da cotação é informado abaixo; a fonte pública pode ter atraso.",
      );
      if (quote.source === "brapi" && quote.timestamp === lastB3TimestampRef.current) return;
      if (quote.source === "brapi") lastB3TimestampRef.current = quote.timestamp;
      processTick(quote.price);
    } catch (error) {
      if (version !== requestVersionRef.current || symbol !== selectedAssetRef.current) return;
      pricesRef.current = [];
      lastB3TimestampRef.current = 0;
      setSnapshot(null);
      setLastQuote(null);
      hidePopup();
      setConnStatus({ label: closed ? "B3 · MERCADO FECHADO" : "SEM COTAÇÃO", live: false });
      setMarketMessage(
        `${closed ? "A B3 não negocia aos fins de semana. " : ""}${error instanceof Error ? error.message : "A fonte de mercado está indisponível."}`,
      );
    } finally {
      if (inFlightRef.current === version) inFlightRef.current = null;
    }
  }, [processTick, hidePopup]);

  // Reset series when asset changes and start polling loop
  useEffect(() => {
    requestVersionRef.current += 1;
    pricesRef.current = [];
    lastB3TimestampRef.current = 0;
    lastSignalTimeRef.current = 0;
    setTickCount(0);
    setSnapshot(null);
    setLastQuote(null);
    hidePopup();
    setConnStatus({ label: "CONSULTANDO", live: false });
    setMarketMessage("Consultando a fonte de mercado...");

    try {
      localStorage.setItem(STORAGE_KEY_ASSET, selectedAsset);
    } catch {
      // ignore
    }
    void fetchPrice();
    return () => {
      requestVersionRef.current += 1;
    };
  }, [selectedAsset, fetchPrice, hidePopup]);

  useEffect(() => {
    const id = setInterval(() => {
      void fetchPrice();
    }, intervalMs);
    return () => clearInterval(id);
  }, [intervalMs, fetchPrice]);

  const persistCustomAssets = (next: AssetOption[]) => {
    setCustomAssets(next);
    try {
      localStorage.setItem(STORAGE_KEY_CUSTOM, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleAddSymbol = () => {
    const clean = normalizeSymbol(searchInput);
    if (!clean) return;
    if (!allAssets.some((a) => a.value === clean)) {
      persistCustomAssets([...customAssets, { value: clean, label: formatCustomLabel(clean) }]);
    }
    setSelectedAsset(clean);
    setSearchInput("");
  };

  const handleRemoveAsset = () => {
    const typedRaw = searchInput.trim();
    let target: AssetOption | undefined;
    if (typedRaw) {
      const normalized = normalizeSymbol(typedRaw);
      const upperRaw = typedRaw.toUpperCase();
      target = customAssets.find(
        (a) =>
          a.value === normalized ||
          a.value === upperRaw ||
          a.label.toUpperCase().includes(upperRaw),
      );
    }
    if (!target) {
      target = customAssets.find((a) => a.value === selectedAsset);
    }
    if (!target) {
      setLogs((prev) => [
        {
          id: `${Date.now()}`,
          time: new Date().toLocaleTimeString("pt-BR"),
          title: "Aviso",
          message: 'Selecione um ativo da seção "Ativos Adicionados do Mercado" para excluir.',
          side: "INFO",
        },
        ...prev.slice(0, 49),
      ]);
      return;
    }

    const next = customAssets.filter((a) => a.value !== target.value);
    persistCustomAssets(next);
    setSearchInput("");
    if (selectedAsset === target.value) {
      setSelectedAsset(next[0]?.value ?? "B3_WIN");
    }
    setLogs((prev) => [
      {
        id: `${Date.now()}`,
        time: new Date().toLocaleTimeString("pt-BR"),
        title: "Ativo removido",
        message: target.label,
        side: "INFO",
      },
      ...prev.slice(0, 49),
    ]);
  };

  const handleClearCustomAssets = () => {
    persistCustomAssets([]);
    if (isCustomSelected) setSelectedAsset("B3_WIN");
  };

  const handleToggleAlerts = async () => {
    if (!alertsEnabled) {
      setAlertsEnabled(true);
      if ("Notification" in window && Notification.permission !== "granted") {
        try {
          await Notification.requestPermission();
        } catch {
          // ignore
        }
      }
      playAlertTone("BUY");
    } else {
      setAlertsEnabled(false);
      stopAllAudio();
      hidePopup();
    }
  };

  const handleToggleBg = async () => {
    if (bgEnabled) {
      stopBackgroundMode();
      return;
    }
    try {
      await silentAudioRef.current?.play();
      setBgEnabled(true);
      if (snapshot) updateMediaSession(formatPrice(snapshot.price, selectedAsset));
    } catch {
      setLogs((prev) => [
        {
          id: `${Date.now()}`,
          time: new Date().toLocaleTimeString("pt-BR"),
          title: "2º Plano",
          message: "Toque na tela e tente novamente para ativar o modo em 2º plano.",
          side: "INFO",
        },
        ...prev.slice(0, 49),
      ]);
    }
  };

  const handleToggleWake = async () => {
    const nav = navigator as Navigator & {
      wakeLock?: {
        request: (
          type: "screen",
        ) => Promise<{
          release: () => Promise<void>;
          addEventListener: (e: string, cb: () => void) => void;
        }>;
      };
    };
    if (!nav.wakeLock) {
      setLogs((prev) => [
        {
          id: `${Date.now()}`,
          time: new Date().toLocaleTimeString("pt-BR"),
          title: "Tela Sempre Acesa",
          message: "Seu navegador não suporta bloqueio de tela.",
          side: "INFO",
        },
        ...prev.slice(0, 49),
      ]);
      return;
    }
    if (!wakeLockRef.current) {
      try {
        const lock = await nav.wakeLock.request("screen");
        wakeLockRef.current = lock;
        setWakeActive(true);
        lock.addEventListener("release", () => {
          wakeLockRef.current = null;
          setWakeActive(false);
        });
      } catch {
        // ignore
      }
    } else {
      await wakeLockRef.current.release();
      wakeLockRef.current = null;
      setWakeActive(false);
    }
  };

  const formattedPrice = lastQuote ? formatPrice(lastQuote.price, selectedAsset) : "--";
  const formattedSupport = snapshot ? formatPrice(snapshot.low, selectedAsset) : "--";
  const formattedResist = snapshot ? formatPrice(snapshot.high, selectedAsset) : "--";

  return (
    <div className="min-h-screen bg-background px-3.5 py-3.5 text-foreground sm:px-6 sm:py-5">
      {popup && (
        <div
          role="alert"
          className={`animate-pulse-slide-down fixed top-3.5 left-1/2 z-50 flex w-[calc(100%-28px)] max-w-md -translate-x-1/2 items-start justify-between gap-2.5 rounded-2xl border-2 px-4 py-3.5 shadow-2xl ${
            popup.side === "BUY"
              ? "border-bull bg-bull-foreground text-foreground"
              : "border-bear bg-destructive text-destructive-foreground"
          }`}
        >
          <div>
            <div className="text-sm font-extrabold">{popup.title}</div>
            <div className="mt-0.5 text-xs opacity-95">{popup.message}</div>
          </div>
          <Button
            type="button"
            onClick={hidePopup}
            aria-label="Fechar alerta"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-background/30 text-foreground"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      )}

      <div className="mx-auto flex w-full max-w-6xl flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xs font-semibold tracking-wide text-muted-foreground">
            MONITOR DE MERCADO
          </h1>
          <span
            className={`rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-semibold ${
              connStatus.live ? "text-bull" : "text-warn"
            }`}
          >
            {connStatus.label}
          </span>
        </div>

        <InvestmentWarning />

        <main className="grid grid-cols-1 gap-3 lg:grid-cols-12 lg:items-start">
          {/* Main Market & Chart Column (Desktop left, Mobile second) */}
          <section className="order-2 rounded-2xl border border-border bg-card p-3.5 sm:p-4 lg:order-1 lg:col-span-7">
            <div className="text-xs text-muted-foreground">{currentAssetLabel}</div>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <div className="font-mono text-3xl font-bold sm:text-4xl">{formattedPrice}</div>
              <span
                className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                  snapshot?.trend === "UP"
                    ? "bg-bull/15 text-bull"
                    : snapshot?.trend === "DOWN"
                      ? "bg-bear/15 text-bear"
                      : "bg-warn/15 text-warn"
                }`}
              >
                {snapshot?.trend === "UP"
                  ? "TENDÊNCIA DE ALTA"
                  : snapshot?.trend === "DOWN"
                    ? "TENDÊNCIA DE BAIXA"
                    : snapshot
                      ? "LATERAL"
                      : "AGUARDANDO"}
              </span>
            </div>

            <div
              role="status"
              className="mt-3 border-l-2 border-info pl-3 text-xs leading-relaxed text-muted-foreground"
            >
              <p>{marketMessage}</p>
              {lastQuote && (
                <p className="mt-1 font-mono text-[10px]">
                  {connStatus.live ? "Consulta / cotação" : "Última cotação"}:{" "}
                  {new Date(lastQuote.timestamp).toLocaleString("pt-BR", {
                    timeZone: "America/Sao_Paulo",
                  })}{" "}
                  · Brasília · {lastQuote.source}
                </p>
              )}
              {!snapshot && connStatus.live && (
                <p className="mt-1">Coletando observações reais para calcular os indicadores.</p>
              )}
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-border bg-background px-2.5 py-2 text-xs">
                <span className="block text-muted-foreground">Didi Index (3 / 8 / 20)</span>
                <span
                  className={`mt-0.5 block font-bold ${
                    snapshot?.trend === "UP"
                      ? "text-bull"
                      : snapshot?.trend === "DOWN"
                        ? "text-bear"
                        : "text-warn"
                  }`}
                >
                  {snapshot?.trend === "UP"
                    ? "Didi Aberto para ALTA"
                    : snapshot?.trend === "DOWN"
                      ? "Didi Aberto para BAIXA"
                      : snapshot
                        ? "Consolidação / Embolado"
                        : "Aguardando dados..."}
                </span>
              </div>
              <div className="rounded-lg border border-border bg-background px-2.5 py-2 text-xs">
                <span className="block text-muted-foreground">TRIX & Estocástico</span>
                <span
                  className={`mt-0.5 block font-bold ${
                    snapshot
                      ? snapshot.trixBullish
                        ? "text-bull"
                        : "text-bear"
                      : "text-muted-foreground"
                  }`}
                >
                  {snapshot
                    ? `TRIX ${snapshot.trixBullish ? "Alta" : "Baixa"} | Stoch ${snapshot.stochK.toFixed(0)}%`
                    : "--"}
                </span>
              </div>
            </div>

            <div className="mt-2.5 mb-1.5 h-2 overflow-hidden rounded-full border border-border bg-background">
              <div
                className="h-full bg-gradient-to-r from-bull via-warn to-bear transition-all duration-300"
                style={{
                  width: `${snapshot ? Math.min(100, Math.max(4, snapshot.posPct)) : 0}%`,
                }}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Fundo: <strong className="font-mono text-bull">{formattedSupport}</strong>
              </span>
              <span className="font-mono">
                {snapshot ? `${snapshot.posPct.toFixed(0)}% do canal` : "--"}
              </span>
              <span>
                Topo: <strong className="font-mono text-bear">{formattedResist}</strong>
              </span>
            </div>

            <PulseCharts snapshot={snapshot} />
          </section>

          {/* Controls & History Column (Desktop right, Mobile first + third) */}
          <div className="order-1 flex flex-col gap-3 lg:order-2 lg:col-span-5">
            <section className="rounded-2xl border border-border bg-card p-3.5 sm:p-4">
              <div className="mb-2 grid grid-cols-[1fr_auto_auto] gap-1.5">
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleAddSymbol();
                  }}
                  list="marketSymbolsList"
                  placeholder="Digite o ativo para adicionar..."
                  className="w-full rounded-xl border border-border bg-background px-2.5 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-ring"
                />
                <datalist id="marketSymbolsList">
                  {catalog.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </datalist>
                <Button
                  type="button"
                  onClick={handleAddSymbol}
                  className="rounded-xl bg-primary px-3 py-2.5 text-sm font-bold text-primary-foreground transition-opacity hover:opacity-90"
                >
                  + Usar
                </Button>
                <Button
                  type="button"
                  onClick={handleRemoveAsset}
                  className="rounded-xl bg-destructive px-3 py-2.5 text-sm font-bold text-destructive-foreground transition-opacity hover:opacity-90"
                >
                  Excluir
                </Button>
              </div>

              <div className="grid grid-cols-[1fr_auto_1fr] gap-1.5">
                <select
                  aria-label="Selecionar ativo"
                  value={selectedAsset}
                  onChange={(e) => setSelectedAsset(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-2.5 py-2.5 text-xs text-foreground outline-none sm:text-sm"
                >
                  <optgroup label="B3 · disponibilidade conforme a fonte">
                    {B3_ASSETS.map((a) => (
                      <option key={a.value} value={a.value}>
                        {a.label}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Cripto Principais (Binance)">
                    {CRYPTO_ASSETS.map((a) => (
                      <option key={a.value} value={a.value}>
                        {a.label}
                      </option>
                    ))}
                  </optgroup>
                  {customAssets.length > 0 && (
                    <optgroup label="Ativos Adicionados do Mercado">
                      {customAssets.map((a) => (
                        <option key={a.value} value={a.value}>
                          {a.label}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>

                <Button
                  type="button"
                  onClick={handleRemoveAsset}
                  disabled={!isCustomSelected}
                  aria-label="Excluir ativo selecionado"
                  title={
                    isCustomSelected
                      ? `Excluir ${currentAssetLabel}`
                      : "Ativo padrão (não removível)"
                  }
                  className={`flex items-center justify-center rounded-xl border px-2.5 py-2.5 transition-colors ${
                    isCustomSelected
                      ? "border-bear bg-bear/20 text-bear hover:bg-bear hover:text-bear-foreground"
                      : "cursor-not-allowed border-border bg-card text-muted-foreground opacity-50"
                  }`}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>

                <select
                  aria-label="Janela de ticks"
                  value={windowSize}
                  onChange={(e) => setWindowSize(Number(e.target.value))}
                  className="w-full rounded-xl border border-border bg-background px-2.5 py-2.5 text-xs text-foreground outline-none sm:text-sm"
                >
                  <option value={20}>Janela: 20 ticks (Curto)</option>
                  <option value={30}>Janela: 30 ticks (Médio)</option>
                  <option value={50}>Janela: 50 ticks (Longo)</option>
                </select>
              </div>

              <div className="mt-2 grid grid-cols-3 gap-1.5">
                <select
                  aria-label="Ciclo de atualização"
                  value={intervalMs}
                  onChange={(e) => setIntervalMs(Number(e.target.value))}
                  className="w-full rounded-xl border border-border bg-background px-2 py-2.5 text-xs text-foreground outline-none"
                >
                  <option value={2500}>Ciclo: 2.5s</option>
                  <option value={5000}>Ciclo: 5s</option>
                  <option value={10000}>Ciclo: 10s</option>
                </select>

                <select
                  aria-label="Duração do pop-up"
                  value={popupDuration}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setPopupDuration(val);
                    try {
                      localStorage.setItem(STORAGE_KEY_POPUP, String(val));
                    } catch {
                      // ignore
                    }
                  }}
                  className="w-full rounded-xl border border-border bg-background px-2 py-2.5 text-xs text-foreground outline-none"
                >
                  <option value={3000}>Pop-up: 3s</option>
                  <option value={5000}>Pop-up: 5s</option>
                  <option value={8000}>Pop-up: 8s</option>
                  <option value={12000}>Pop-up: 12s</option>
                  <option value={0}>Pop-up: Fixo</option>
                </select>

                <Button
                  type="button"
                  onClick={handleToggleWake}
                  className={`rounded-xl border px-2 py-2.5 text-xs font-semibold transition-colors ${
                    wakeActive
                      ? "border-bull bg-bull/15 text-bull"
                      : "border-border bg-background text-foreground"
                  }`}
                >
                  {wakeActive ? "Tela: Acesa" : "Tela: Normal"}
                </Button>
              </div>

              <div className="mt-2 grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  onClick={handleToggleAlerts}
                  className={`rounded-xl border px-3 py-2.5 text-sm font-bold transition-colors ${
                    alertsEnabled
                      ? "border-bull bg-bull text-bull-foreground"
                      : "border-border bg-secondary text-secondary-foreground"
                  }`}
                >
                  {alertsEnabled ? "Alertas: ON" : "Alertas: OFF"}
                </Button>
                <Button
                  type="button"
                  onClick={handleToggleBg}
                  className={`rounded-xl border px-3 py-2.5 text-sm font-bold transition-colors ${
                    bgEnabled
                      ? "border-bg-mode bg-bg-mode text-bg-mode-foreground"
                      : "border-border bg-background text-foreground"
                  }`}
                >
                  {bgEnabled ? "2º Plano: ON" : "2º Plano: OFF"}
                </Button>
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>{catalogStatus}</span>
                {customAssets.length > 0 && (
                  <Button
                    type="button"
                    onClick={handleClearCustomAssets}
                    className="font-bold text-bear underline"
                  >
                    Limpar adicionados
                  </Button>
                )}
                <span className="font-mono">Ticks: {tickCount}</span>
              </div>
            </section>

            <section className="rounded-2xl border border-border bg-card p-3.5 sm:p-4">
              <h2 className="mb-2 text-xs font-bold tracking-wide text-muted-foreground">
                SINAIS E HISTÓRICO DE ALERTAS
              </h2>
              <div className="flex max-h-48 flex-col gap-1.5 overflow-y-auto text-xs lg:max-h-72">
                {logs.map((entry) => (
                  <div
                    key={entry.id}
                    className={`rounded-lg border-l-4 px-3 py-2 ${
                      entry.side === "BUY"
                        ? "border-bull bg-bull/15 text-bull"
                        : entry.side === "SELL"
                          ? "border-bear bg-bear/15 text-bear"
                          : "border-info bg-background text-foreground"
                    }`}
                  >
                    {entry.title && (
                      <div className="font-bold">
                        {entry.time ? `[${entry.time}] ` : ""}
                        {entry.title}
                      </div>
                    )}
                    <div>{entry.message}</div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </main>
      </div>

      <audio ref={silentAudioRef} loop playsInline />
    </div>
  );
}
