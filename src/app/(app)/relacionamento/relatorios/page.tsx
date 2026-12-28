import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { TIPOS, type TipoRel } from "@/lib/relacionamento/tipos";
import { carteiraDoRelacionamento } from "@/lib/relacionamento/dados";

const inicio = (dias: number) => new Date(Date.now() - dias * 86_400_000);

// Relatórios do relacionamento: o que foi feito no período, sem opinião — só o registro.
export default async function Relatorios({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const { p } = await searchParams;
  const dias = p === "dia" ? 1 : p === "mes" ? 30 : 7;
  const desde = inicio(dias);
  const [feitos, criados, visitas, carteira] = await Promise.all([
    prisma.relRegistro.findMany({ where: { status: "resolvido", feitoEm: { gte: desde } }, include: { client: { select: { companyName: true } }, responsavel: { select: { name: true } } }, orderBy: { feitoEm: "desc" } }),
    prisma.relRegistro.groupBy({ by: ["tipo"], where: { criadoEm: { gte: desde } }, _count: { _all: true } }),
    prisma.visitaDaLoja.count({ where: { dia: { gte: desde } } }),
    carteiraDoRelacionamento(),
  ]);
  const n = (t: string) => criados.find((c) => c.tipo === t)?._count._all ?? 0;
  const feitosDe = (t: string) => feitos.filter((f) => f.tipo === t).length;
  const cards = [
    ["🚗", "Visitas feitas", visitas + feitosDe("visita")],
    ["📞", "Ligações", feitosDe("ligacao")],
    ["🤝", "Reuniões", feitosDe("reuniao")],
    ["🛠️", "Problemas abertos", n("intervencao")],
    ["✅", "Problemas resolvidos", feitosDe("intervencao")],
    ["💎", "Oportunidades novas", n("oportunidade")],
    ["🎯", "Indicações recebidas", n("indicacao")],
    ["🎪", "Ações concluídas", feitosDe("acao")],
  ] as const;
  const per = [["dia", "Hoje"], ["semana", "7 dias"], ["mes", "30 dias"]];
  const criticas = carteira.filter((c) => c.saude.faixa === "critica");
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-2 flex-wrap">
        <h2 className="text-xl font-bold mr-2">📊 Relatório do relacionamento</h2>
        {per.map(([k, r]) => <Link key={k} href={`/relacionamento/relatorios?p=${k}`} className={`px-3 py-1.5 rounded-xl text-sm font-semibold border ${(p ?? "semana") === k ? "bg-accent text-accent-foreground border-accent" : "border-border bg-surface"}`}>{r}</Link>)}
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {cards.map(([e, r, v]) => <div key={r} className="rounded-2xl border border-border bg-surface p-4"><p className="text-xl">{e}</p><p className="text-3xl font-bold tabular-nums">{v}</p><p className="text-xs text-foreground-muted">{r}</p></div>)}
      </div>
      {criticas.length > 0 && <p className="text-sm rounded-2xl border border-red-500/40 bg-red-500/5 p-3">🔴 Lojas em estado crítico agora: {criticas.map((c) => <Link key={c.id} href={`/relacionamento/clientes/${c.id}`} className="font-semibold underline mr-2">{c.nome}</Link>)}</p>}
      <section className="rounded-3xl border border-border bg-surface p-5 flex flex-col gap-2">
        <h3 className="font-bold">O que foi feito</h3>
        {feitos.length === 0 && <p className="text-sm text-foreground-muted">Nada concluído no período.</p>}
        {feitos.map((f) => (
          <div key={f.id} className="flex gap-3 text-sm border-b border-border last:border-0 py-2">
            <span>{TIPOS[f.tipo as TipoRel]?.emoji ?? "•"}</span>
            <div className="min-w-0 flex-1"><p className="font-semibold">{f.titulo}{f.client ? <span className="font-normal text-foreground-muted"> · {f.client.companyName}</span> : null}</p>{f.descricao && f.descricao !== f.titulo && <p className="text-foreground-muted">{f.descricao}</p>}</div>
            <span className="text-xs text-foreground-muted shrink-0">{f.feitoEm?.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" })} · {f.responsavel?.name.split(" ")[0] ?? ""}</span>
          </div>
        ))}
      </section>
    </div>
  );
}
