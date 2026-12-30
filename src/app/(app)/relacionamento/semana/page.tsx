import Link from "next/link";
import { CalendarPlus, ChevronRight, FileText, Printer } from "lucide-react";
import { visitasDaSemana, type VisitaDaSemana } from "@/lib/relacionamento/dossie";
import { NovoRegistro } from "../componentes";
import { opcoes } from "../servidor";

export const metadata = { title: "Visitas da semana" };

const FUSO = "America/Sao_Paulo";
const dia = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: FUSO, weekday: "long", day: "numeric", month: "long" });
const curto = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit" });
const hora = (d: Date) => d.toLocaleTimeString("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit" });

// O planejamento da semana de quem visita: marcou a visita, o documento da loja já está pronto pra abrir.
export default async function SemanaPage({ searchParams }: { searchParams: Promise<{ semana?: string }> }) {
  const proxima = (await searchParams).semana === "proxima";
  const [{ de, ate, visitas }, op] = await Promise.all([visitasDaSemana(proxima ? 1 : 0), opcoes()]);
  const dias = new Map<string, VisitaDaSemana[]>();
  for (const v of visitas) dias.set(dia(v.quando), [...(dias.get(dia(v.quando)) ?? []), v]);

  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-border bg-surface p-1" role="group" aria-label="Semana">
          {[["Esta semana", "/relacionamento/semana", !proxima], ["Próxima semana", "/relacionamento/semana?semana=proxima", proxima]].map(([nome, href, ativa]) => (
            <Link key={String(href)} href={String(href)} aria-current={ativa ? "page" : undefined} className={`min-h-10 px-4 inline-flex items-center rounded-lg text-sm font-semibold ${ativa ? "bg-foreground text-background" : "text-foreground-muted hover:text-foreground"}`}>
              {nome}
            </Link>
          ))}
        </div>
        <NovoRegistro tipos={["visita"]} clientes={op.clientes} pessoas={op.pessoas} rotuloDoBotao="Marcar visita" />
      </div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">{visitas.length === 0 ? "Nenhuma visita marcada" : `${visitas.length} ${visitas.length === 1 ? "visita" : "visitas"}`}</h2>
          <p className="text-sm text-foreground-muted">De {curto(de)} a {curto(new Date(ate.getTime() - 1))}</p>
        </div>
        {visitas.length > 0 && (
          <Link href={`/relacionamento/documentos?semana=${proxima ? "proxima" : "atual"}`} target="_blank" className="min-h-11 px-5 rounded-xl inline-flex items-center gap-2 font-semibold bg-accent text-accent-foreground hover:brightness-105">
            <Printer size={17} aria-hidden /> Abrir todos os documentos
          </Link>
        )}
      </div>

      {visitas.length === 0 ? (
        <section className="rounded-2xl border border-border bg-surface p-10 text-center">
          <CalendarPlus size={32} className="mx-auto text-accent-texto" aria-hidden />
          <p className="mt-3 font-semibold">Marque as visitas e os documentos aparecem aqui</p>
          <p className="mt-1 text-sm text-foreground-muted">Cada loja vem com vendas, leads, tempo de resposta, estoque e o que conversar.</p>
        </section>
      ) : (
        [...dias].map(([nome, lista]) => (
          <section key={nome} className="rounded-2xl border border-border bg-surface overflow-hidden">
            <h3 className="px-5 py-3.5 font-semibold first-letter:uppercase border-b border-border">{nome}</h3>
            <ul className="divide-y divide-border">
              {lista.map((v) => (
                <li key={v.id}>
                  <Link href={`/relacionamento/documentos?loja=${v.loja.id}`} target="_blank" className="px-5 py-4 flex items-center gap-4 hover:bg-surface-muted">
                    <span className="tabular-nums font-semibold w-12 shrink-0">{hora(v.quando)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold truncate">{v.loja.nome}</span>
                      <span className="block text-sm text-foreground-muted">{[v.loja.cidade, v.responsavel && `com ${v.responsavel}`].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span className="hidden sm:inline-flex items-center gap-1.5 text-sm font-semibold text-accent-texto"><FileText size={16} aria-hidden /> Documento</span>
                    <ChevronRight size={18} className="text-foreground-muted" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
