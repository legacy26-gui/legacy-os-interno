import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { ETAPAS, progresso } from "@/lib/etapas-implantacao";
import { Arrastavel, Coluna, MoverPara } from "../arrastar";
import { IniciarOnboarding } from "./iniciar";

// Onboarding pelo olhar do relacionamento: em que pé está cada loja nova. Arrasta o cartão entre as colunas; "Finalizado" dá
// baixa (sai do quadro; aparece ali só por 30 dias).
const COLS = [
  { s: "NOVO", rotulo: "Novos", cor: "from-sky-500/15" },
  { s: "EM_ANDAMENTO", rotulo: "Em implantação", cor: "from-violet-500/15" },
  { s: "CONCLUIDO", rotulo: "No ar", cor: "from-emerald-500/15" },
  { s: "FINALIZADO", rotulo: "✅ Finalizado", cor: "from-zinc-500/15" },
] as const;
const OPCOES = COLS.map((c) => ({ v: c.s, rotulo: c.rotulo }));
const dias = (d: Date, agora: number) => Math.floor((agora - d.getTime()) / 86_400_000);
const corte = () => new Date(Date.now() - 30 * 86_400_000);
const agoraMs = () => Date.now();

export default async function Onboarding() {
  const fichas = await prisma.clientOnboarding.findMany({
    where: { OR: [{ finalizadoEm: null }, { finalizadoEm: { gte: corte() } }] },
    include: { etapas: { select: { chave: true } } },
    orderBy: { createdAt: "asc" },
  });
  const agora = agoraMs();
  const coluna = (f: (typeof fichas)[number]) => (f.finalizadoEm ? "FINALIZADO" : f.status);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-xl font-bold">🚀 Onboarding das lojas novas</h2>
          <p className="text-xs text-foreground-muted">Arraste o cartão entre as colunas. Em <b>Finalizado</b> o onboarding recebe baixa.</p>
        </div>
        <div className="flex items-center gap-3"><IniciarOnboarding /><Link href="/formularios" className="text-sm font-semibold text-accent">Marcar etapas nos Formulários →</Link></div>
      </div>
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
        {COLS.map((col) => {
          const lista = fichas.filter((f) => coluna(f) === col.s);
          const fim = col.s === "FINALIZADO";
          return (
            <Coluna key={col.s} quadro="onboarding" destino={col.s} className={`rounded-3xl border border-border bg-gradient-to-b ${col.cor} to-transparent p-4 flex flex-col gap-3 min-h-40`}>
              <h3 className="font-bold">{col.rotulo} <span className="text-foreground-muted font-normal">({lista.length})</span></h3>
              {lista.length === 0 && <p className="text-sm text-foreground-muted">{fim ? "Solte aqui pra dar baixa." : "Nenhuma."}</p>}
              {lista.map((f) => {
                const feitas = f.etapas.map((e) => e.chave);
                const pr = progresso(feitas);
                const proxima = ETAPAS.find((e) => !feitas.includes(e.id));
                const d = dias(f.createdAt, agora);
                return (
                  <Arrastavel key={f.id} quadro="onboarding" id={f.id} className={`rounded-2xl border border-border bg-surface p-3.5 flex flex-col gap-2 hover:shadow-md transition-all ${fim ? "opacity-70" : ""}`}>
                    <div className="flex justify-between gap-2">
                      {f.clientId ? <Link href={`/relacionamento/clientes/${f.clientId}`} className="font-semibold truncate hover:underline">{f.companyName}</Link> : <p className="font-semibold truncate">{f.companyName}</p>}
                      <span className={`text-xs shrink-0 ${d > 14 && col.s !== "CONCLUIDO" && !fim ? "text-red-500 font-semibold" : "text-foreground-muted"}`}>{d}d</span>
                    </div>
                    <p className="text-xs text-foreground-muted">{f.contactName}{f.city ? ` · ${f.city}` : ""}</p>
                    {!fim && <div className="h-2 rounded-full bg-surface-muted overflow-hidden"><div className="h-full bg-gradient-to-r from-indigo-500 to-fuchsia-500" style={{ width: `${pr.porcento}%` }} /></div>}
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs min-w-0">{pr.feitas}/{pr.total} etapas{proxima && col.s !== "CONCLUIDO" && !fim ? <> · próxima: <b>{proxima.label}</b></> : ""}</p>
                      <MoverPara quadro="onboarding" id={f.id} atual={col.s} opcoes={OPCOES} />
                    </div>
                  </Arrastavel>
                );
              })}
            </Coluna>
          );
        })}
      </div>
    </div>
  );
}
