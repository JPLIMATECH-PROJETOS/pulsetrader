import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InvestmentWarning, SupportLinks } from "@/components/PulseNavigation";

export const Route = createFileRoute("/sobre-o-sistema")({
  head: () => ({
    meta: [
      { title: "Sobre o Sistema | PulseTrade Alert · JPLIMATECH" },
      {
        name: "description",
        content:
          "Entenda os indicadores Didi Index, as fontes reais de cotação e as limitações dos sinais do PulseTrade Alert.",
      },
      { property: "og:title", content: "Sobre o Sistema | PulseTrade Alert" },
      {
        property: "og:description",
        content:
          "Indicadores técnicos, fontes de mercado e avisos de risco da ferramenta JPLIMATECH.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SystemPage,
});

function SystemPage() {
  const sections = [
    [
      "O que é",
      "O PulseTrade Alert acompanha cotações reais e apresenta leituras de análise técnica. Os sinais identificam condições do Setup Didi e não representam ordens de compra ou venda, garantia de resultado ou recomendação de investimento.",
    ],
    [
      "Como o sinal é calculado",
      "As médias simples de 3, 8 e 20 observações formam as linhas do Didi Index. Um sinal de compra ocorre no rompimento da máxima da janela anterior com a linha curta acima de zero e a longa abaixo. Um sinal de venda ocorre no rompimento da mínima com a condição inversa. São necessárias pelo menos 15 observações. TRIX e Estocástico são informações complementares; não são filtros de confirmação dos alertas.",
    ],
    [
      "Observações e indicadores",
      "A janela usa as últimas cotações recebidas, não candles de um período fixo. O TRIX compara uma tripla média exponencial de 9 observações com sua linha de sinal de 4; o Estocástico considera os últimos 8 preços. A força exibida é uma escala da distância entre as linhas do Didi, não uma probabilidade de acerto.",
    ],
    [
      "Dados reais, sem simulação",
      "Cripto é consultada diretamente na Binance. Ações da B3 são consultadas na brapi, quando disponíveis sem autorização adicional. WIN, WDO e IBOV precisam de uma fonte específica habilitada: não substituímos contratos por outros índices ou taxas de câmbio. Nenhum preço é gerado ou simulado.",
    ],
    [
      "Mercado fechado e indisponibilidade",
      "Nos fins de semana, a B3 é indicada como fechada. Quando disponível, a última cotação real é exibida com data e horário, sem gerar sinais. Em dias úteis, o horário da cotação ajuda a identificar dados defasados, mas não confirma sozinho a abertura da sessão ou feriados. Dados com mais de 90 segundos são apresentados como defasados e não geram sinais. Cripto negocia 24 horas, inclusive aos fins de semana, salvo interrupções da fonte.",
    ],
    [
      "Limitações",
      "Fontes públicas da B3 podem ter atraso ou exigir um plano autorizado. A atualização da consulta não garante uma nova negociação nem dados em tempo real. Se a fonte falhar, o app informa sem cotação e tenta novamente; nunca troca por simulação. Alertas, vibração e execução em segundo plano dependem das permissões e restrições do aparelho.",
    ],
  ];
  return (
    <main className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
      <div className="mb-6 flex items-center gap-3">
        <Button asChild variant="outline" size="icon">
          <Link to="/" aria-label="Voltar ao monitor">
            <ArrowLeft />
          </Link>
        </Button>
        <div>
          <h1 className="font-display text-xl font-bold">Sobre o Sistema</h1>
          <p className="text-[10px] tracking-[0.16em] text-muted-foreground">PULSETRADE ALERT</p>
        </div>
      </div>
      <div className="divide-y divide-border">
        {sections.map(([title, text]) => (
          <section key={title} className="py-5 first:pt-0">
            <h2 className="mb-2 text-sm font-bold">{title}</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">{text}</p>
          </section>
        ))}
      </div>
      <InvestmentWarning />
      <section className="mt-6 border-t border-border pt-5">
        <h2 className="mb-1 font-display font-bold">JPLIMATECH</h2>
        <p className="mb-4 text-sm text-muted-foreground">Suporte do PulseTrade Alert</p>
        <SupportLinks />
      </section>
    </main>
  );
}
