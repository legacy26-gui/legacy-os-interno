import Link from "next/link";
import { Suspense } from "react";
import { requireModuleAccess } from "@/lib/dal";
import { Aprovar } from "./aprovar";
import { Feito } from "./feito";
import { Grupos } from "./grupos";
import { LeituraDosAnuncios } from "./leitura";
import { Limites } from "./limites";

// IA: tudo que ela faz ou quer fazer, num lugar só. A ordem das abas é a ordem da pergunta: o que ela quer de mim, como
// estão os anúncios, o que falar pra loja, o que ela já fez — e, só pro dono, até onde ela pode ir.
// Ela trabalha nos bastidores: quem fala com a loja é a gestora (Guilherme, 30/12/2026).

export const metadata = { title: "IA" };
export const dynamic = "force-dynamic";
// "Preparar anúncio" baixa as fotos do carro e cria o rascunho na Meta.
export const maxDuration = 300;

const ABAS = { aprovar: "Esperando você", anuncios: "Como estão os anúncios", grupos: "Mensagens prontas", feito: "O que ela já fez", limites: "Limites" } as const;
type Aba = keyof typeof ABAS;

export default async function PaginaDaIA({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const user = await requireModuleAccess("gestao-contas");
  const { aba: pedida } = await searchParams;
  // Limites é só do dono: gerente e gestor de tráfego não veem nem pelo endereço.
  const abas = (Object.keys(ABAS) as Aba[]).filter((a) => a !== "limites" || user.role === "ADMIN");
  const aba = abas.find((a) => a === pedida) ?? "aprovar";

  return (
    <div className="flex flex-col gap-6 max-w-4xl pb-20 md:pb-0">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">IA</h1>
        <p className="text-foreground-muted mt-1">Ela olha as lojas e sugere. Quem decide é você.</p>
      </div>
      <nav aria-label="Partes da IA" className="flex gap-1 overflow-x-auto border-b border-border -mx-4 px-4 sm:mx-0 sm:px-0 [scrollbar-width:none]">
        {abas.map((a) => (
          <Link
            key={a}
            href={a === "aprovar" ? "/ia" : `/ia?aba=${a}`}
            scroll={false}
            aria-current={a === aba ? "page" : undefined}
            className={`shrink-0 min-h-11 px-3.5 inline-flex items-center border-b-[3px] text-[15px] font-semibold transition-colors ${
              a === aba ? "border-accent text-foreground" : "border-transparent text-foreground-muted hover:text-foreground"
            }`}
          >
            {ABAS[a]}
          </Link>
        ))}
      </nav>
      <Suspense key={aba} fallback={<p className="py-10 text-center text-sm text-foreground-muted">Olhando as lojas…</p>}>
        {aba === "aprovar" ? <Aprovar user={user} /> : aba === "anuncios" ? <LeituraDosAnuncios user={user} /> : aba === "feito" ? <Feito user={user} /> : aba === "grupos" ? <Grupos user={user} /> : <Limites />}
      </Suspense>
    </div>
  );
}
