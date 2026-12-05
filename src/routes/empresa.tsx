import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InvestmentWarning, SupportLinks } from "@/components/PulseNavigation";

export const Route = createFileRoute("/empresa")({
  head: () => ({
    meta: [
      { title: "JPLIMATECH | Empresa e Suporte PulseTrade Alert" },
      {
        name: "description",
        content:
          "Informações da JPLIMATECH e canais de suporte do PulseTrade Alert por WhatsApp e e-mail.",
      },
      { property: "og:title", content: "JPLIMATECH | Empresa e Suporte" },
      {
        property: "og:description",
        content: "Conheça o PulseTrade Alert e entre em contato com a JPLIMATECH.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CompanyPage,
});

function CompanyPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
      <Button asChild variant="outline" size="icon">
        <Link to="/" aria-label="Voltar ao monitor">
          <ArrowLeft />
        </Link>
      </Button>
      <p className="mt-8 text-[10px] tracking-[0.16em] text-bull">EMPRESA</p>
      <h1 className="mt-2 font-display text-3xl font-bold">JPLIMATECH</h1>
      <p className="mt-4 max-w-xl text-sm leading-relaxed text-muted-foreground">
        Responsável pelo PulseTrade Alert, uma ferramenta para acompanhar cotações de mercado e
        visualizar sinais de análise técnica com o Setup Didi.
      </p>
      <section className="my-8 border-y border-border py-6">
        <h2 className="mb-4 text-sm font-bold">Fale com a empresa</h2>
        <SupportLinks />
      </section>
      <Button asChild variant="outline" className="mb-6">
        <Link to="/sobre-o-sistema">
          Sobre o Sistema
          <ChevronRight />
        </Link>
      </Button>
      <InvestmentWarning />
    </main>
  );
}
