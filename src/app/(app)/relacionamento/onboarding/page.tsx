import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { ETAPAS, progresso } from "@/lib/etapas-implantacao";

const COLS = [
  { s: "NOVO", rotulo: "Novos", cor: "from-sky-500/15" },
  { s: "EM_ANDAMENTO", rotulo: "Em implantação", cor: "from-violet-500/15" },
  { s: "CONCLUIDO", rotulo: "No ar (30 dias)", cor: "from-emerald-500/15" },
] as const;
const dias = (d: Date, agora: number) => Math.floor((agora - d.getTime()) / 86_400_000);
const corte = () => new Date(Date.now() - 30 * 86_400_000);
const agoraMs = () => Date.now();

// Onboarding pelo olhar do relacionamento: em que pé está cada loja nova e o que falta.
export default async function Onboarding() {
  const fichas = await prisma.clientOnboarding.findMany({
    where: { OR: [{ status: { in: ["NOVO", "EM_ANDAMENTO"] } }, { status: "CONCLUIDO", updatedAt: { gte: corte() } }] },
    include: { etapas: { select: { chave: true } } },
    orderBy: { createdAt: "asc" },
  });
  const agora = agoraMs();
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2 className="text-xl font-bold">🚀 Onboarding das lojas novas</h2>
        <Link href="/formularios" className="text-sm font-semibold text-accent">Marcar etapas nos Formulários →</Link>
      </div>
      <div className="grid lg:grid-cols-3 gap-4 items-start">
        {COLS.map((col) => {
          const lista = fichas.filter((f) => f.status === col.s);
          return (
            <section key={col.s} className={`rounded-3xl border border-border bg-gradient-to-b ${col.cor} to-transparent p-4 flex flex-col gap-3`}>
              <h3 className="font-bold">{col.rotulo} <span className="text-foreground-muted font-normal">({lista.length})</span></h3>
              {lista.length === 0 && <p className="text-sm text-foreground-muted">Nenhuma.</p>}
              {lista.map((f) => {
                const feitas = f.etapas.map((e) => e.chave);
                const pr = progresso(feitas);
                const proxima = ETAPAS.find((e) => !feitas.includes(e.id));
                const d = dias(f.createdAt, agora);
                return (
                  <Link key={f.id} href={f.clientId ? `/relacionamento/clientes/${f.clientId}` : "/formularios"} className="rounded-2xl border border-border bg-surface p-3.5 flex flex-col gap-2 hover:shadow-md transition-all">
                    <div className="flex justify-between gap-2"><p className="font-semibold truncate">{f.companyName}</p><span className={`text-xs shrink-0 ${d > 14 && f.status !== "CONCLUIDO" ? "text-red-500 font-semibold" : "text-foreground-muted"}`}>{d}d</span></div>
                    <p className="text-xs text-foreground-muted">{f.contactName}{f.city ? ` · ${f.city}` : ""}</p>
                    <div className="h-2 rounded-full bg-surface-muted overflow-hidden"><div className="h-full bg-gradient-to-r from-indigo-500 to-fuchsia-500" style={{ width: `${pr.porcento}%` }} /></div>
                    <p className="text-xs">{pr.feitas}/{pr.total} etapas{proxima && f.status !== "CONCLUIDO" ? <> · próxima: <b>{proxima.label}</b></> : ""}</p>
                  </Link>
                );
              })}
            </section>
          );
        })}
      </div>
    </div>
  );
}
