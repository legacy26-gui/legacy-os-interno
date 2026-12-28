import Link from "next/link";
import { carteiraDoRelacionamento, DIAS_SEM_CONTATO } from "@/lib/relacionamento/dados";

import { Anel } from "../anel";

export default async function Clientes({ searchParams }: { searchParams: Promise<{ faixa?: string; q?: string }> }) {
  const { faixa, q } = await searchParams;
  let lista = await carteiraDoRelacionamento();
  if (faixa === "atencao") lista = lista.filter((c) => c.saude.faixa === "atencao" || c.saude.faixa === "critica");
  if (faixa === "semcontato") lista = lista.filter((c) => c.diasSemContato === null || c.diasSemContato > DIAS_SEM_CONTATO);
  if (q) lista = lista.filter((c) => c.nome.toLowerCase().includes(q.toLowerCase()) || (c.cidade ?? "").toLowerCase().includes(q.toLowerCase()));
  lista.sort((a, b) => a.saude.nota - b.saude.nota);
  const filtros = [
    { v: undefined, rotulo: "Todos" },
    { v: "atencao", rotulo: "⚠️ Precisam de atenção" },
    { v: "semcontato", rotulo: "🔕 Sem contato recente" },
  ];
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
        <form className="sm:order-last sm:ml-auto"><input name="q" defaultValue={q} placeholder="🔎 Buscar loja ou cidade…" className="w-full px-4 py-3 sm:py-2 rounded-xl border border-border bg-surface text-base sm:text-sm" /></form>
        <div className="flex gap-2 overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0 [scrollbar-width:none]">
        {filtros.map((f) => (
          <Link key={f.rotulo} href={f.v ? `/relacionamento/clientes?faixa=${f.v}` : "/relacionamento/clientes"} className={`shrink-0 px-3.5 py-2.5 sm:py-2 rounded-xl text-sm font-semibold border ${faixa === f.v ? "bg-accent text-accent-foreground border-accent" : "border-border bg-surface"}`}>{f.rotulo}</Link>
        ))}
        </div>
      </div>
      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {lista.map((c) => (
          <Link key={c.id} href={`/relacionamento/clientes/${c.id}`} className="rounded-2xl border border-border bg-surface p-4 flex gap-3 hover:shadow-md hover:-translate-y-0.5 transition-all">
            <Anel nota={c.saude.nota} faixa={c.saude.faixa} />
            <div className="min-w-0 flex-1">
              <p className="font-semibold truncate">{c.nome}</p>
              <p className="text-xs text-foreground-muted truncate">{[c.cidade, c.estado].filter(Boolean).join("/") || "—"} · {c.gestor ?? "sem gestor"}</p>
              <p className="text-xs mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5">
                <span className={c.diasSemContato === null || c.diasSemContato > DIAS_SEM_CONTATO ? "text-amber-600 dark:text-amber-400" : "text-foreground-muted"}>{c.diasSemContato === null ? "nunca contatada" : `contato há ${c.diasSemContato}d`}</span>
                <span className="text-foreground-muted">{c.vendasNoMes} venda(s) no mês</span>
                {c.intervencoesAbertas > 0 && <span className={c.intervencaoAlta ? "text-red-500 font-semibold" : "text-foreground-muted"}>🛠️ {c.intervencoesAbertas}</span>}
                {c.oportunidades > 0 && <span className="text-emerald-600 dark:text-emerald-400">💎 {c.oportunidades}</span>}
              </p>
            </div>
          </Link>
        ))}
      </div>
      {lista.length === 0 && <p className="text-center text-foreground-muted py-8">Nenhuma loja aqui.</p>}
    </div>
  );
}
