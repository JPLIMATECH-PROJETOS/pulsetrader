import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InvestmentWarning, SupportLinks } from "@/components/PulseNavigation";

export const Route = createFileRoute("/privacidade")({
  head: () => ({
    meta: [
      { title: "Política de Privacidade | PulseTrade Alert · JPLIMATECH" },
      {
        name: "description",
        content:
          "Como o PulseTrade Alert trata dados: sem cadastro, sem venda de informações, com canais de suporte da JPLIMATECH.",
      },
      { property: "og:title", content: "Política de Privacidade | PulseTrade Alert" },
      {
        property: "og:description",
        content:
          "O app não cria conta nem vende dados. Veja o que é usado para funcionar e como falar com a JPLIMATECH.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  const sections: [string, string][] = [
    [
      "Quem é responsável",
      "O PulseTrade Alert é uma ferramenta da JPLIMATECH. Esta página explica, de forma direta, quais informações o app usa para funcionar e com quem você fala se tiver uma dúvida sobre seus dados.",
    ],
    [
      "Não há cadastro",
      "O app não pede e-mail, senha, nome ou telefone para funcionar. Não criamos uma conta em seu nome e não guardamos um histórico pessoal seu em servidor.",
    ],
    [
      "O que fica no seu aparelho",
      "Suas escolhas de ativos, limites de alerta, som, vibração e modo segundo plano ficam gravadas no próprio aparelho. Apagar o app ou limpar os dados do navegador remove essas configurações.",
    ],
    [
      "O que é consultado na internet",
      "Para mostrar cotações reais, o app consulta fontes públicas de mercado: a Binance para criptoativos e a brapi para ações da B3, quando disponíveis. Essas consultas levam apenas o código do ativo e a hora da consulta, não o seu nome. A hospedagem do site pode registrar dados técnicos de acesso, como endereço IP e tipo de aparelho, para manter o serviço no ar.",
    ],
    [
      "Permissões que você escolhe",
      "Notificações, vibração e som são opcionais e só funcionam depois que você autoriza nas configurações do aparelho. Você pode negar ou revogar a qualquer momento, sem perder o uso do app.",
    ],
    [
      "Não vendemos nem compartilhamos seus dados",
      "Não vendemos dados pessoais, não fazemos publicidade direcionada e não repassamos informações de identificação a anunciantes.",
    ],
    [
      "Seus direitos (LGPD)",
      "Pela Lei Geral de Proteção de Dados, você pode pedir acesso, correção ou exclusão de informações associadas a você. Como o app não guarda dados de identificação, o que normalmente podemos fazer é orientar como limpar as informações do seu aparelho.",
    ],
    [
      "Aviso sobre o conteúdo",
      "O PulseTrade Alert é uma ferramenta de acompanhamento e estudo. Não é recomendação de investimento, consultoria, gestão de recursos nem promessa de retorno. As decisões e os resultados são exclusivamente seus.",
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
          <h1 className="font-display text-xl font-bold">Política de Privacidade</h1>
          <p className="text-[10px] tracking-[0.16em] text-muted-foreground">JPLIMATECH</p>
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
        <h2 className="mb-1 font-display font-bold">Falar com a JPLIMATECH</h2>
        <p className="mb-4 text-sm text-muted-foreground">
          Dúvidas sobre privacidade, suporte ou uso do app
        </p>
        <SupportLinks />
      </section>
    </main>
  );
}
