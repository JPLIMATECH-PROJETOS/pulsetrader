import { useEffect, useRef } from "react";
import type { MarketSnapshot } from "@/lib/pulsetrade-indicators";

interface PulseChartsProps {
  snapshot: MarketSnapshot | null;
}

export function PulseCharts({ snapshot }: PulseChartsProps) {
  const priceRef = useRef<HTMLCanvasElement | null>(null);
  const didiRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = priceRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const tokens = getComputedStyle(document.documentElement);
    const color = (name: string) => tokens.getPropertyValue(name).trim();

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    if (!snapshot || snapshot.chartPrices.length < 2) return;

    const { chartPrices, mm3, mm8, mm20 } = snapshot;
    const allVals = [...chartPrices, ...mm3, ...mm8, ...mm20];
    const min = Math.min(...allVals);
    const max = Math.max(...allVals);
    const span = max - min || 1;
    const pad = 12;

    const getY = (val: number) => h - pad - ((val - min) / span) * (h - pad * 2);
    const getX = (idx: number) => pad + (idx / (chartPrices.length - 1)) * (w - pad * 2);

    const drawLine = (series: number[], color: string, width: number) => {
      ctx.beginPath();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      series.forEach((p, i) => {
        if (i === 0) ctx.moveTo(getX(i), getY(p));
        else ctx.lineTo(getX(i), getY(p));
      });
      ctx.stroke();
    };

    const area = ctx.createLinearGradient(0, 0, 0, h);
    area.addColorStop(0, color("--chart-area-top"));
    area.addColorStop(1, color("--chart-area-bottom"));
    ctx.beginPath();
    ctx.moveTo(getX(0), h);
    chartPrices.forEach((value, index) => ctx.lineTo(getX(index), getY(value)));
    ctx.lineTo(getX(chartPrices.length - 1), h);
    ctx.closePath();
    ctx.fillStyle = area;
    ctx.fill();
    drawLine(chartPrices, color("--muted-foreground"), 1.2);
    drawLine(mm3, color("--bull"), 2);
    drawLine(mm8, color("--foreground"), 2);
    drawLine(mm20, color("--warn"), 2);
  }, [snapshot]);

  useEffect(() => {
    const canvas = didiRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const tokens = getComputedStyle(document.documentElement);
    const color = (name: string) => tokens.getPropertyValue(name).trim();

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    if (!snapshot || snapshot.didiShortSeries.length < 2) return;

    const { didiShortSeries, didiLongSeries } = snapshot;
    const allVals = [...didiShortSeries, ...didiLongSeries, 0.5, -0.5];
    const maxAbs = Math.max(...allVals.map(Math.abs)) || 1;
    const pad = 10;

    const getY = (val: number) => h / 2 - (val / maxAbs) * (h / 2 - pad);
    const getX = (idx: number) => pad + (idx / (didiShortSeries.length - 1)) * (w - pad * 2);

    ctx.beginPath();
    ctx.strokeStyle = color("--muted-foreground");
    ctx.lineWidth = 1.5;
    ctx.moveTo(pad, h / 2);
    ctx.lineTo(w - pad, h / 2);
    ctx.stroke();

    const drawLine = (series: number[], color: string) => {
      ctx.beginPath();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      series.forEach((v, i) => {
        if (i === 0) ctx.moveTo(getX(i), getY(v));
        else ctx.lineTo(getX(i), getY(v));
      });
      ctx.stroke();
    };

    drawLine(didiShortSeries, color("--info"));
    drawLine(didiLongSeries, color("--didi-long"));
  }, [snapshot]);

  return (
    <section
      aria-label="Gráficos de preço e Didi"
      className="rounded-lg border border-border bg-surface p-3 sm:p-4"
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 text-[9px] text-muted-foreground">
        <h2 className="min-w-0 tracking-[0.12em]">PREÇO + MÉDIAS</h2>
        <span className="shrink-0 font-mono">
          Força {snapshot ? `${snapshot.strengthPct}%` : "--"}
        </span>
      </div>
      <div className="relative mt-2">
        <canvas
          ref={priceRef}
          width={600}
          height={160}
          aria-label="Preço e médias móveis de 3, 8 e 20 observações"
          className="block h-36 w-full sm:h-48"
        />
        {!snapshot && (
          <p className="absolute inset-0 grid place-items-center text-[10px] text-muted-foreground">
            Aguardando cotações reais
          </p>
        )}
      </div>
      <div className="mt-2 flex gap-4 text-[9px] text-muted-foreground">
        <span>
          <span className="mr-1 inline-block h-0.5 w-3 bg-bull" />
          MM3
        </span>
        <span>
          <span className="mr-1 inline-block h-0.5 w-3 bg-foreground" />
          MM8
        </span>
        <span>
          <span className="mr-1 inline-block h-0.5 w-3 bg-warn" />
          MM20
        </span>
      </div>

      <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 text-[9px] text-muted-foreground">
        <h2 className="min-w-0 tracking-[0.12em]">DIDI INDEX</h2>
        <span className="shrink-0 font-mono">
          {snapshot
            ? `${snapshot.didiShort.toFixed(2)} / ${snapshot.didiLong.toFixed(2)}`
            : "-- / --"}
        </span>
      </div>
      <canvas
        ref={didiRef}
        width={600}
        height={115}
        aria-label="Linhas curta e longa do Didi Index"
        className="mt-2 block h-20 w-full sm:h-28"
      />
      <div className="mt-2 flex gap-4 text-[9px] text-muted-foreground">
        <span>
          <span className="mr-1 inline-block h-0.5 w-3 bg-info" />
          CURTA 3/8
        </span>
        <span>
          <span className="mr-1 inline-block h-0.5 w-3 bg-didi-long" />
          LONGA 20/8
        </span>
        <span>
          <span className="mr-1 inline-block h-0.5 w-3 bg-muted-foreground" />
          EIXO 0
        </span>
      </div>
    </section>
  );
}
