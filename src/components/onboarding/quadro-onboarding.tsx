import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { ETAPAS, progresso } from "@/lib/etapas-implantacao";
import { situacaoDoOnboarding, PRAZO_DO_ONBOARDING_DIAS } from "@/lib/onboarding/avisos";
import { Arrastavel, Coluna, MoverPara } from "@/components/kanban-arrastar";

// O quadro do onboarding (aba Onboarding e Legacy Relationship): arrasta entre as colunas; "Finalizado" dá baixa (fica
// visível 30 dias). Cada cartão mostra o prazo de 7 dias, o progresso e a próxima etapa.
const COLS = [
  { s: "NOVO", rotulo: "Novos", cor: "from-sky-500/15" },
  { s: "EM_ANDAMENTO", rotulo: "Em implantação", cor: "from-violet-500/15" },
  { s: "CONCLUIDO", rotulo: "No ar", cor: "from-emerald-500/15" },
  { s: "FINALIZADO", rotulo: "✅ Finalizado", cor: "from-zinc-500/15" },
] as const;
const OPCOES = COLS.map((c) => ({ v: c.s, rotulo: c.rotulo }));
const corte = () => new Date(Date.now() - 30 * 86_400_000);
const agoraD = () => new Date();
const dd = (d: Date) => `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;

export async function dadosDoOnboarding() {
  const fichas = await prisma.clientOnboarding.findMany({
    where: { OR: [{ finalizadoEm: null }, { finalizadoEm: { gte: corte() } }] },
    include: { etapas: { select: { chave: true, concluidoEm: true } } },
    orderBy: { createdAt: "asc" },
  });
  const agora = agoraD();
  return fichas.map((f) => {
    const ultima = f.etapas.reduce<Date | null>((m, e) => (!m || e.concluidoEm > m ? e.concluidoEm : m), null);
    const sit = situacaoDoOnboarding({ createdAt: f.createdAt, etapasFeitas: f.etapas.length, ultimaEtapaEm: ultima }, agora);
    const feitas = f.etapas.map((e) => e.chave);
    return { ...f, coluna: f.finalizadoEm ? "FINALIZADO" : f.status, sit, pr: progresso(feitas), proxima: ETAPAS.find((e) => !feitas.includes(e.id))?.label ?? null };
  });
}

export async function QuadroDeOnboarding({ linkDaFicha }: { linkDaFicha: (id: string) => string }) {
  const fichas = await dadosDoOnboarding();
  return (
    <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
      {COLS.map((col) => {
        const lista = fichas.filter((f) => f.coluna === col.s);
        const fim = col.s === "FINALIZADO";
        const aberto = col.s === "NOVO" || col.s === "EM_ANDAMENTO";
        return (
          <Coluna key={col.s} quadro="onboarding" destino={col.s} className={`rounded-3xl border border-border bg-gradient-to-b ${col.cor} to-transparent p-3 sm:p-4 flex flex-col gap-3 min-h-40`}>
            <h3 className="font-bold">{col.rotulo} <span className="text-foreground-muted font-normal">({lista.length})</span></h3>
            {lista.length === 0 && <p className="text-sm text-foreground-muted">{fim ? "Solte aqui pra dar baixa." : "Nenhuma."}</p>}
            {lista.map((f) => {
              const prazo = !aberto ? null : f.sit.atrasado ? { t: `atrasado ${f.sit.diasAtrasado}d`, c: "bg-red-500/15 text-red-600 dark:text-red-400" } : f.sit.restam === 0 ? { t: "vence hoje", c: "bg-amber-500/15 text-amber-600 dark:text-amber-400" } : { t: `dia ${f.sit.dia}/${PRAZO_DO_ONBOARDING_DIAS} · até ${dd(f.sit.prazo)}`, c: "bg-surface-muted text-foreground-muted" };
              return (
                <Arrastavel key={f.id} quadro="onboarding" id={f.id} className={`rounded-2xl border bg-surface p-3.5 flex flex-col gap-2 hover:shadow-md transition-all ${f.sit.atrasado && aberto ? "border-red-500/50" : "border-border"} ${fim ? "opacity-70" : ""}`}>
                  <Link href={linkDaFicha(f.id)} className="font-semibold leading-tight hover:underline">{f.companyName}</Link>
                  {prazo && <span className={`self-start text-[10px] font-bold px-2 py-0.5 rounded-full ${prazo.c}`}>{prazo.t}</span>}
                  {[f.contactName, f.city].filter((x) => x && x !== "—").length > 0 && <p className="text-xs text-foreground-muted truncate">{[f.contactName, f.city].filter((x) => x && x !== "—").join(" · ")}</p>}
                  {!fim && <div className="h-2 rounded-full bg-surface-muted overflow-hidden"><div className={`h-full ${f.pr.feitas === f.pr.total ? "bg-emerald-500" : "bg-gradient-to-r from-indigo-500 to-fuchsia-500"}`} style={{ width: `${f.pr.porcento}%` }} /></div>}
                  <p className="text-xs">{f.pr.feitas}/{f.pr.total} etapas{f.proxima && aberto ? <> · próxima: <b>{f.proxima}</b></> : ""}</p>
                  {aberto && f.sit.semAvanco && f.sit.diasParado >= 2 && <p className="text-[11px] text-amber-600 dark:text-amber-400">⏸ parado há {f.sit.diasParado} dias</p>}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <Link href={linkDaFicha(f.id)} className="text-xs font-semibold text-accent whitespace-nowrap">Abrir ficha →</Link>
                    <MoverPara quadro="onboarding" id={f.id} atual={col.s} opcoes={OPCOES} />
                  </div>
                </Arrastavel>
              );
            })}
          </Coluna>
        );
      })}
    </div>
  );
}
