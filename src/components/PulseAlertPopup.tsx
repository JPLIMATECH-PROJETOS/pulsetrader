import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InvestmentWarning } from "@/components/PulseNavigation";

interface PulseAlertPopupProps {
  alert: { title: string; message: string; side: "BUY" | "SELL" };
  onClose: () => void;
}

export function PulseAlertPopup({ alert, onClose }: PulseAlertPopupProps) {
  return (
    <div
      role="alert"
      className={`animate-pulse-slide-down fixed top-3 left-1/2 z-50 w-[calc(100%-24px)] max-w-md -translate-x-1/2 rounded-lg border bg-surface p-4 shadow-xl ${alert.side === "BUY" ? "border-bull" : "border-bear"}`}
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <h2 className={`text-sm font-bold ${alert.side === "BUY" ? "text-bull" : "text-bear"}`}>
            {alert.title}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-foreground">{alert.message}</p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label="Fechar alerta"
          className="h-7 w-7 shrink-0"
        >
          <X />
        </Button>
      </div>
      <InvestmentWarning compact />
    </div>
  );
}
