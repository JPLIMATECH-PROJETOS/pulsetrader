import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Activity, ChevronRight, Info, Mail, Menu, MessageCircle, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

export function SupportLinks() {
  return (
    <div className="grid gap-2">
      <Button
        asChild
        variant="outline"
        className="h-auto justify-start border-bull/30 bg-bull/10 px-4 py-3 text-bull"
      >
        <a href="https://wa.me/5521991847409" target="_blank" rel="noopener noreferrer">
          <MessageCircle />
          <span className="text-left">
            WhatsApp<span className="block text-xs font-normal">(21) 99184-7409</span>
          </span>
        </a>
      </Button>
      <Button asChild variant="outline" className="h-auto justify-start px-4 py-3">
        <a href="mailto:jplimasuporte@gmail.com">
          <Mail className="text-info" />
          <span className="min-w-0 text-left">
            E-mail
            <span className="block break-all text-xs font-normal text-muted-foreground">
              jplimasuporte@gmail.com
            </span>
          </span>
        </a>
      </Button>
    </div>
  );
}

export function InvestmentWarning() {
  return (
    <div className="flex gap-3 rounded-lg border border-warn/30 bg-warn/10 p-4 text-xs leading-relaxed">
      <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-warn" />
      <div>
        <strong className="mb-1 block text-warn">AVISO DE RISCO</strong>Os sinais de compra e venda
        são leituras técnicas, não uma sugestão ou recomendação de investimento. Decida com sua
        própria análise e gestão de risco. Operações no mercado financeiro podem causar perdas.
      </div>
    </div>
  );
}

export function PulseNavigation() {
  const [open, setOpen] = useState(false);
  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-3.5 py-4 sm:px-6">
        <Link to="/" className="flex min-w-0 items-center gap-3">
          <Activity className="h-7 w-7 shrink-0 text-bull" />
          <div>
            <span className="block font-display text-lg font-bold">PulseTrade Alert</span>
            <span className="block text-[10px] tracking-[0.16em] text-muted-foreground">
              JPLIMATECH · SETUP DIDI
            </span>
          </div>
        </Link>
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              aria-label="Abrir menu da empresa"
              title="Empresa e informações"
            >
              <Menu />
            </Button>
          </SheetTrigger>
          <SheetContent className="flex w-full max-w-[390px] flex-col overflow-y-auto bg-surface sm:max-w-[390px]">
            <SheetHeader className="border-b border-border pb-5 text-left">
              <SheetTitle className="font-display">PulseTrade Alert</SheetTitle>
              <SheetDescription className="text-[10px] tracking-[0.16em]">
                SETUP DIDI
              </SheetDescription>
            </SheetHeader>
            <nav aria-label="Empresa e sistema" className="grid gap-3 pt-4">
              <Link
                to="/empresa"
                onClick={() => setOpen(false)}
                className="rounded-lg border border-border bg-card/40 p-4"
              >
                <span className="block text-[10px] tracking-[0.16em] text-muted-foreground">
                  EMPRESA
                </span>
                <span className="mt-1 flex items-center justify-between font-display font-bold">
                  JPLIMATECH
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </span>
              </Link>
              <Link
                to="/sobre-o-sistema"
                onClick={() => setOpen(false)}
                className="flex items-center gap-3 rounded-lg border border-border bg-card/40 p-4"
              >
                <Info className="h-5 w-5 text-info" />
                <span className="flex-1 text-sm font-semibold">
                  Sobre o Sistema
                  <span className="block text-xs font-normal text-muted-foreground">
                    Indicadores, dados ao vivo e avisos
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </Link>
            </nav>
            <div className="mt-5">
              <h2 className="mb-2 text-[10px] tracking-[0.16em] text-muted-foreground">SUPORTE</h2>
              <SupportLinks />
            </div>
            <div className="mt-4">
              <InvestmentWarning />
            </div>
            <p className="mt-auto pt-8 text-[10px] leading-relaxed text-muted-foreground">
              © 2026 JPLIMATECH · Ferramenta de análise técnica, sem recomendação de investimento.
            </p>
          </SheetContent>
        </Sheet>
      </div>
    </header>
  );
}
