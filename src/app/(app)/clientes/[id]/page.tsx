import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { requireModuleAccess } from "@/lib/dal";
import { escopoDaCarteira } from "@/lib/carteira";
import { CLIENT_STATUS_COLORS, CLIENT_STATUS_LABELS } from "@/lib/labels";
import { ABAS_DA_LOJA, abaPedida, abasDaPessoa, enderecoDaLoja, type AbaDaLoja } from "@/lib/loja-abas";
import { estoqueDaFicha } from "@/lib/estoque/da-loja";
import { Voltar } from "@/components/voltar";
import { FichaDoRelacionamento } from "../../relacionamento/clientes/[id]/ficha";
import { AbaAnuncios } from "./abas/anuncios";
import { AbaCadastro } from "./abas/cadastro";
import { EstoqueDaLoja } from "./abas/estoque";
import { AbaResumo } from "./abas/resumo";
import { AbaRotina } from "./abas/rotina";

// A página da loja: tudo dela num endereço só, em abas. Antes eram três telas (a ficha em Lojas, a Gestão de Contas e o
// Relacionamento), e pra saber de uma loja era preciso lembrar em qual delas estava a resposta.

// O botão de regenerar diagnóstico roda a IA nesta rota.
export const maxDuration = 300;

export default async function PaginaDaLoja({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ aba?: string; month?: string }> }) {
  const user = await requireModuleAccess("clientes");
  const [{ id }, { aba: pedida, month }] = await Promise.all([params, searchParams]);

  // findFirst com o recorte junto, e não findUnique: filtrar a LISTA não protege nada — quem tiver o endereço de um cliente de
  // outro gestor chega na ficha digitando. O que não é dele simplesmente não existe (404). As abas confiam nesta conferência.
  const loja = await prisma.client.findFirst({
    where: { id, ...escopoDaCarteira(user) },
    select: { id: true, companyName: true, city: true, state: true, status: true, manager: { select: { name: true } } },
  });
  if (!loja) notFound();

  const abas = abasDaPessoa(user);
  const aba = abaPedida(pedida, abas);
  const onde = [loja.city, loja.state].filter(Boolean).join("/");

  return (
    <div className="flex flex-col gap-6 max-w-[1240px] pb-20 md:pb-0">
      <div>
        <Voltar href="/clientes">Todas as lojas</Voltar>
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{loja.companyName}</h1>
          <span className={`text-xs font-semibold px-2.5 py-1 rounded-lg ${CLIENT_STATUS_COLORS[loja.status]}`}>{CLIENT_STATUS_LABELS[loja.status]}</span>
        </div>
        <p className="text-foreground-muted mt-1">
          {onde && `${onde} · `}
          {loja.manager ? `Gestor: ${loja.manager.name}` : "Sem gestor"}
        </p>
      </div>

      <nav aria-label="Partes da loja" className="flex gap-1 overflow-x-auto border-b border-border -mx-4 px-4 sm:mx-0 sm:px-0 [scrollbar-width:none]">
        {abas.map((a) => (
          <Link
            key={a}
            href={enderecoDaLoja(loja.id, a)}
            scroll={false}
            aria-current={a === aba ? "page" : undefined}
            className={`shrink-0 min-h-11 px-3.5 inline-flex items-center border-b-[3px] text-[15px] font-semibold transition-colors ${
              a === aba ? "border-accent text-foreground" : "border-transparent text-foreground-muted hover:text-foreground"
            }`}
          >
            {ABAS_DA_LOJA[a].rotulo}
          </Link>
        ))}
      </nav>

      {/* A chave faz o "carregando" aparecer a cada troca de aba; sem ela a aba antiga ficaria parada na tela. */}
      <Suspense key={aba} fallback={<p className="py-10 text-center text-sm text-foreground-muted">Carregando…</p>}>
        <Conteudo aba={aba} id={loja.id} month={month} user={user} />
      </Suspense>
    </div>
  );
}

async function Conteudo({ aba, id, month, user }: { aba: AbaDaLoja; id: string; month?: string; user: Awaited<ReturnType<typeof requireModuleAccess>> }) {
  switch (aba) {
    case "anuncios": return <AbaAnuncios id={id} user={user} />;
    case "estoque": return <EstoqueDaLoja estoque={await estoqueDaFicha(id)} />;
    case "rotina": return <AbaRotina id={id} user={user} month={month} />;
    case "relacionamento": return <FichaDoRelacionamento id={id} dentroDaLoja />;
    case "cadastro": return <AbaCadastro id={id} user={user} />;
    default: return <AbaResumo id={id} user={user} />;
  }
}
