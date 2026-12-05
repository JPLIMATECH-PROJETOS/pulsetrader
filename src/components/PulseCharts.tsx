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

    drawLine(chartPrices, "rgba(248, 250, 252, 0.55)", 1.8);
    drawLine(mm3, "#10b981", 2);
    drawLine(mm8, "#f8fafc", 2);
    drawLine(mm20, "#f59e0b", 2);
  }, [snapshot]);

  useEffect(() => {
    const canvas = didiRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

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
    ctx.strokeStyle = "rgba(148, 163, 184, 0.65)";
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

    drawLine(didiShortSeries, "#38bdf8");
    drawLine(didiLongSeries, "#facc15");
  }, [snapshot]);

  return (
    <div className="mt-3 rounded-xl border border-border bg-surface p-2">
      <div className="flex items-center justify-between px-1 pb-1 text-[11px] text-muted-foreground">
        <span>
          Preço + Médias (<span className="text-bull">MM3</span> |{" "}
          <span className="text-foreground">MM8</span> | <span className="text-warn">MM20</span>)
        </span>
        <span className="font-mono">Força: {snapshot ? `${snapshot.strengthPct}%` : "0%"}</span>
      </div>
      <canvas
        ref={priceRef}
        width={600}
        height={160}
        className="block h-36 w-full border-b border-dashed border-border sm:h-44 lg:h-52"
      />

      <div className="mt-1.5 flex items-center justify-between px-1 pb-1 text-[11px] text-muted-foreground">
        <span>
          Didi Index (<span className="text-info">Curta 3/8</span> |{" "}
          <span className="text-didi-long">Longa 20/8</span> | Eixo 0)
        </span>
        <span className="font-mono">
          {snapshot
            ? `Azul: ${snapshot.didiShort.toFixed(2)} | Amar: ${snapshot.didiLong.toFixed(2)}`
            : "0.00 | 0.00"}
        </span>
      </div>
      <canvas
        ref={didiRef}
        width={600}
        height={115}
        className="mt-1 block h-28 w-full sm:h-32 lg:h-36"
      />
    </div>
  );
}