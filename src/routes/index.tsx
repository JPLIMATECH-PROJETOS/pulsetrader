import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bell, Moon, Plus, Sun, Trash2 } from "lucide-react";
import { PulseCharts } from "@/components/PulseCharts";
import { Button } from "@/components/ui/button";
import { PulseAlertPopup } from "@/components/PulseAlertPopup";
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
        request: (type: "screen") => Promise<{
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
    <div className="monitor-page bg-background text-foreground">
      {popup && <PulseAlertPopup alert={popup} onClose={hidePopup} />}
      <main className="mx-auto grid w-full max-w-4xl gap-3 px-3.5 pt-3 sm:gap-4 sm:px-6">
        <section aria-label="Ativos do mercado" className="border-b border-border pb-3">
          <div className="mb-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <h1 className="min-w-0 truncate text-[10px] font-semibold tracking-[0.12em] text-muted-foreground">
              MONITOR DE MERCADO
            </h1>
            <span
              className={`max-w-[210px] shrink-0 rounded-full border border-border bg-surface px-2 py-1 text-[9px] font-bold ${connStatus.live ? "text-bull" : "text-warn"}`}
            >
              <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-current" />
              {connStatus.label}
            </span>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-1.5">
            <input
              aria-label="Buscar ou adicionar ativo"
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleAddSymbol();
              }}
              list="marketSymbolsList"
              placeholder="Digite o ativo para adicionar..."
              className="h-9 min-w-0 w-full rounded-lg border border-border bg-surface px-3 text-xs outline-none placeholder:text-muted-foreground focus:border-ring"
            />
            <datalist id="marketSymbolsList">
              {catalog.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </datalist>
            <Button size="sm" onClick={handleAddSymbol} className="h-9 px-2.5 text-[11px]">
              <Plus className="h-3 w-3" />
              Usar
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={handleRemoveAsset}
              className="h-9 px-2.5 text-[11px]"
            >
              Excluir
            </Button>
          </div>
          <div className="mt-1.5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 text-[9px] text-muted-foreground">
            <span className="min-w-0 truncate">{catalogStatus}</span>
            {customAssets.length > 0 && (
              <Button
                variant="link"
                size="sm"
                onClick={handleClearCustomAssets}
                className="h-auto px-0 text-[9px] text-bear"
              >
                Limpar adicionados
              </Button>
            )}
          </div>
          <div className="mt-3 grid gap-2">
            {[
              { name: "B3", assets: B3_ASSETS },
              { name: "CRIPTO", assets: CRYPTO_ASSETS },
              ...(customAssets.length ? [{ name: "MEUS", assets: customAssets }] : []),
            ].map((group) => (
              <div
                key={group.name}
                className="grid grid-cols-[34px_minmax(0,1fr)] items-center gap-1.5"
              >
                <span className="text-[8px] tracking-wide text-muted-foreground">{group.name}</span>
                <div
                  className="flex min-w-0 gap-1.5 overflow-x-auto pb-1"
                  aria-label={`Ativos ${group.name}`}
                >
                  {group.assets.map((asset) => (
                    <Button
                      key={asset.value}
                      size="sm"
                      variant="outline"
                      onClick={() => setSelectedAsset(asset.value)}
                      aria-pressed={selectedAsset === asset.value}
                      className={`h-7 shrink-0 rounded-full px-2.5 text-[10px] ${selectedAsset === asset.value ? "border-bull/40 bg-bull/15 text-bull hover:bg-bull/20" : "bg-surface text-muted-foreground"}`}
                    >
                      {asset.value.replace("B3_", "").replace(/USDT$/, "")}
                    </Button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] gap-1.5">
            <select
              aria-label="Selecionar ativo"
              value={selectedAsset}
              onChange={(e) => setSelectedAsset(e.target.value)}
              className="h-8 min-w-0 w-full rounded-lg border border-border bg-surface px-2 text-[11px] outline-none focus:border-ring"
            >
              <optgroup label="B3 · disponibilidade conforme a fonte">
                {B3_ASSETS.map((a) => (
                  <option key={a.value} value={a.value}>
                    {a.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Cripto · Binance">
                {CRYPTO_ASSETS.map((a) => (
                  <option key={a.value} value={a.value}>
                    {a.label}
                  </option>
                ))}
              </optgroup>
              {customAssets.length > 0 && (
                <optgroup label="Meus ativos">
                  {customAssets.map((a) => (
                    <option key={a.value} value={a.value}>
                      {a.label}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            <Button
              variant="outline"
              size="icon"
              onClick={handleRemoveAsset}
              disabled={!isCustomSelected}
              aria-label="Excluir ativo selecionado"
              title={
                isCustomSelected ? `Excluir ${currentAssetLabel}` : "Ativo padrão (não removível)"
              }
              className="h-8 w-8 border-bear/30 text-bear"
            >
              <Trash2 />
            </Button>
          </div>
        </section>

        <section
          aria-label="Leitura do mercado"
          className="rounded-lg border border-border bg-surface p-3 sm:p-4"
        >
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
            <div className="min-w-0">
              <p className="truncate text-[9px] tracking-[0.1em] text-muted-foreground">
                {selectedAsset.replace("B3_", "")} /{" "}
                {selectedAsset.startsWith("B3_") ? "B3" : "CRIPTO"}
              </p>
              <div className="mt-1 break-words font-mono text-2xl font-bold sm:text-3xl">
                {formattedPrice}
              </div>
            </div>
            <span
              className={`shrink-0 rounded-full px-2 py-1 text-[8px] font-bold sm:text-[10px] ${snapshot?.trend === "UP" ? "bg-bull/10 text-bull" : snapshot?.trend === "DOWN" ? "bg-bear/10 text-bear" : "bg-warn/10 text-warn"}`}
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
          <div role="status" className="mt-2 text-[10px] leading-relaxed text-muted-foreground">
            <p>{marketMessage}</p>
            {lastQuote && (
              <p className="mt-1 font-mono text-[9px]">
                {connStatus.live ? "Consulta / cotação" : "Última cotação"}:{" "}
                {new Date(lastQuote.timestamp).toLocaleString("pt-BR", {
                  timeZone: "America/Sao_Paulo",
                })}{" "}
                · Brasília · {lastQuote.source}
              </p>
            )}
          </div>
          <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <span className="text-[9px] tracking-[0.12em] text-muted-foreground">
              JANELA DE TICKS
            </span>
            <div
              className="flex shrink-0 gap-1 rounded-full bg-card p-0.5"
              role="group"
              aria-label="Janela de ticks"
            >
              {[20, 30, 50].map((value) => (
                <Button
                  key={value}
                  variant="ghost"
                  size="sm"
                  onClick={() => setWindowSize(value)}
                  aria-label={`Janela: ${value} ticks`}
                  aria-pressed={windowSize === value}
                  className={`h-6 rounded-full px-2.5 font-mono text-[10px] ${windowSize === value ? "bg-foreground text-background hover:bg-foreground/90 hover:text-background" : "text-muted-foreground"}`}
                >
                  {value}
                </Button>
              ))}
            </div>
          </div>
          <div className="relative mt-3 h-1.5 rounded-full bg-gradient-to-r from-bull via-warn to-bear">
            {snapshot && (
              <span
                className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-foreground"
                style={{ left: `${Math.min(98, Math.max(2, snapshot.posPct))}%` }}
              />
            )}
          </div>
          <div className="mt-1.5 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1 text-[9px]">
            <span className="min-w-0 break-words text-bull">
              Fundo <strong className="font-mono">{formattedSupport}</strong>
            </span>
            <span className="font-mono text-muted-foreground">
              {snapshot ? `${snapshot.posPct.toFixed(0)}%` : "--"}
            </span>
            <span className="min-w-0 break-words text-right text-bear">
              Topo <strong className="font-mono">{formattedResist}</strong>
            </span>
          </div>
          <div className="mt-3 grid grid-cols-2 divide-x divide-border border-y border-border py-3">
            <div className="min-w-0 pr-3">
              <h2 className="text-[9px] tracking-[0.12em] text-muted-foreground">
                DIDI 3 / 8 / 20
              </h2>
              <p
                className={`mt-1 text-xs font-semibold ${snapshot?.trend === "UP" ? "text-bull" : snapshot?.trend === "DOWN" ? "text-bear" : "text-muted-foreground"}`}
              >
                {snapshot?.trend === "UP"
                  ? "Aberto para ALTA"
                  : snapshot?.trend === "DOWN"
                    ? "Aberto para BAIXA"
                    : snapshot
                      ? "Consolidação"
                      : "Aguardando dados"}
              </p>
              <p className="mt-1 font-mono text-[9px] text-muted-foreground">
                {snapshot
                  ? `${snapshot.didiShort.toFixed(2)} / ${snapshot.didiLong.toFixed(2)}`
                  : "-- / --"}
              </p>
            </div>
            <div className="min-w-0 pl-3">
              <h2 className="text-[9px] tracking-[0.12em] text-muted-foreground">
                TRIX + ESTOCÁSTICO
              </h2>
              <p
                className={`mt-1 text-xs font-semibold ${snapshot ? (snapshot.trixBullish ? "text-bull" : "text-bear") : "text-muted-foreground"}`}
              >
                {snapshot ? `TRIX ${snapshot.trixBullish ? "Alta" : "Baixa"}` : "Aguardando dados"}
              </p>
              <p className="mt-1 font-mono text-[9px] text-muted-foreground">
                Stoch {snapshot ? `${snapshot.stochK.toFixed(0)}%` : "--"}
              </p>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] text-[9px]">
            <span className="tracking-[0.12em] text-muted-foreground">FORÇA DO SINAL</span>
            <span className="font-mono">{snapshot ? `${snapshot.strengthPct}%` : "--"}</span>
          </div>
          <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-card">
            <div
              className="h-full rounded-full bg-info"
              style={{ width: `${snapshot?.strengthPct ?? 0}%` }}
            />
          </div>
        </section>

        <PulseCharts snapshot={snapshot} />

        <section
          aria-label="Histórico de sinais"
          className="rounded-lg border border-border bg-surface p-3 sm:p-4"
        >
          <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <h2 className="min-w-0 text-[9px] tracking-[0.12em] text-muted-foreground">
              SINAIS DE COMPRA E VENDA
            </h2>
            <span className="font-mono text-[10px] text-muted-foreground">
              {logs.filter((entry) => entry.side !== "INFO").length}
            </span>
          </div>
          <div className="flex max-h-64 flex-col gap-2 overflow-y-auto">
            {logs.map((entry) => (
              <div
                key={entry.id}
                className={`rounded-lg border-l-2 bg-card/40 px-3 py-2 text-[10px] ${entry.side === "BUY" ? "border-bull" : entry.side === "SELL" ? "border-bear" : "border-border"}`}
              >
                {entry.title && (
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                    <strong
                      className={`min-w-0 ${entry.side === "BUY" ? "text-bull" : entry.side === "SELL" ? "text-bear" : "text-info"}`}
                    >
                      {entry.title}
                    </strong>
                    <time className="shrink-0 font-mono text-[9px] text-muted-foreground">
                      {entry.time}
                    </time>
                  </div>
                )}
                <p className="mt-0.5 leading-relaxed text-muted-foreground">{entry.message}</p>
              </div>
            ))}
          </div>
        </section>

        <section
          aria-label="Configurações dos alertas"
          className="grid gap-3 border-t border-border pt-3"
        >
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <span className="text-[9px] tracking-[0.12em] text-muted-foreground">CICLO</span>
            <div
              className="flex gap-1 rounded-full bg-surface p-0.5"
              role="group"
              aria-label="Ciclo de atualização"
            >
              {[2500, 5000, 10000].map((value) => (
                <Button
                  key={value}
                  variant="ghost"
                  size="sm"
                  onClick={() => setIntervalMs(value)}
                  aria-pressed={intervalMs === value}
                  aria-label={`Ciclo: ${value / 1000}s`}
                  className={`h-7 rounded-full px-3 font-mono text-[10px] ${intervalMs === value ? "bg-foreground text-background hover:bg-foreground/90 hover:text-background" : "text-muted-foreground"}`}
                >
                  {value / 1000}s
                </Button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-[40px_minmax(0,1fr)] items-center gap-2">
            <span className="text-[9px] tracking-[0.12em] text-muted-foreground">POP-UP</span>
            <div
              className="flex min-w-0 flex-wrap justify-end gap-1"
              role="group"
              aria-label="Duração do pop-up"
            >
              {[3000, 5000, 8000, 12000, 0].map((value) => (
                <Button
                  key={value}
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setPopupDuration(value);
                    try {
                      localStorage.setItem(STORAGE_KEY_POPUP, String(value));
                    } catch {
                      /* Storage can be unavailable. */
                    }
                  }}
                  aria-pressed={popupDuration === value}
                  aria-label={`Pop-up: ${value === 0 ? "Fixo" : `${value / 1000}s`}`}
                  className={`h-7 rounded-full bg-surface px-3 font-mono text-[10px] ${popupDuration === value ? "bg-foreground text-background hover:bg-foreground/90 hover:text-background" : "text-muted-foreground"}`}
                >
                  {value === 0 ? "Fixo" : `${value / 1000}s`}
                </Button>
              ))}
            </div>
          </div>
        </section>
      </main>
      <div className="monitor-dock fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 backdrop-blur-md">
        <div className="mx-auto max-w-4xl px-3.5 pt-2 sm:px-6">
          <div
            className="grid grid-cols-3 gap-2"
            role="group"
            aria-label="Controles fixos do monitor"
          >
            <Button
              variant="outline"
              onClick={handleToggleAlerts}
              aria-pressed={alertsEnabled}
              aria-label={`Alertas: ${alertsEnabled ? "ON" : "OFF"}`}
              className={`h-16 min-w-0 flex-col gap-1 rounded-lg px-1 ${alertsEnabled ? "border-bull/40 bg-bull/10 text-bull hover:bg-bull/15" : "bg-surface text-muted-foreground"}`}
            >
              <Bell className="h-4 w-4 shrink-0" />
              <span className="text-[9px] tracking-[0.1em]">ALERTAS</span>
              <span className="font-mono text-[8px]">{alertsEnabled ? "ON" : "OFF"}</span>
            </Button>
            <Button
              variant="outline"
              onClick={handleToggleBg}
              aria-pressed={bgEnabled}
              aria-label={`2º Plano: ${bgEnabled ? "ON" : "OFF"}`}
              className={`h-16 min-w-0 flex-col gap-1 rounded-lg px-1 ${bgEnabled ? "border-info/40 bg-info/10 text-info hover:bg-info/15" : "bg-surface text-muted-foreground"}`}
            >
              <Moon className="h-4 w-4 shrink-0" />
              <span className="text-[9px] tracking-[0.1em]">2º PLANO</span>
              <span className="font-mono text-[8px]">{bgEnabled ? "ON" : "OFF"}</span>
            </Button>
            <Button
              variant="outline"
              onClick={handleToggleWake}
              aria-pressed={wakeActive}
              aria-label={`Tela: ${wakeActive ? "Acesa" : "Normal"}`}
              className={`h-16 min-w-0 flex-col gap-1 rounded-lg px-1 ${wakeActive ? "border-warn/40 bg-warn/10 text-warn hover:bg-warn/15" : "bg-surface text-muted-foreground"}`}
            >
              <Sun className="h-4 w-4 shrink-0" />
              <span className="text-[9px] tracking-[0.1em]">TELA</span>
              <span className="font-mono text-[8px]">{wakeActive ? "ON" : "OFF"}</span>
            </Button>
          </div>
          <p className="py-1.5 text-center font-mono text-[9px] text-muted-foreground">
            {tickCount} ticks monitorados
          </p>
        </div>
      </div>
      <audio ref={silentAudioRef} loop playsInline />
    </div>
  );
}
