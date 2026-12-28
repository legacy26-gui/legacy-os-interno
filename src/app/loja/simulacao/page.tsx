import { prisma } from "@/lib/prisma";
import { exigirLojista } from "@/lib/loja/sessao";
import { CascaDaLoja, TopoDaTela } from "../casca";
import { Simulador } from "./simulador";
import { configDaLoja } from "@/lib/loja/config";

export const metadata = { title: "Simulação — Legacy One" };

export default async function Simulacao({ searchParams }: { searchParams: Promise<{ lead?: string }> }) {
  const l = await exigirLojista();
  const { lead: leadId } = await searchParams;
  const lead = leadId ? await prisma.lojaLead.findFirst({ where: { id: leadId, clientId: l.clientId }, select: { id: true, nome: true, telefone: true, valorCents: true } }) : null;
  const inicioMes = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1));
  const [carros, doMes, ultimas] = await Promise.all([
    prisma.estoqueCarro.findMany({ where: { clientId: l.clientId, sumiuEm: null }, orderBy: { titulo: "asc" }, select: { titulo: true, precoCents: true }, take: 300 }),
    prisma.lojaSimulacao.aggregate({ where: { clientId: l.clientId, criadoEm: { gte: inicioMes } }, _count: { _all: true }, _sum: { custoCents: true } }),
    prisma.lojaSimulacao.findMany({ where: { clientId: l.clientId }, orderBy: { criadoEm: "desc" }, take: 8, select: { id: true, clienteNome: true, cpfFinal: true, valorCents: true, prazo: true, criadoEm: true, resultado: true } }),
  ]);
  const cfg = await configDaLoja(l.clientId);
  const reais = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
  return (
    <CascaDaLoja>
      <TopoDaTela titulo="Simulação de financiamento" sub="Simula em 9 bancos de uma vez, em segundos." acao={l.ehDono ? <div className="text-right hidden sm:block"><p className="text-2xl font-semibold text-yellow-700 dark:text-yellow-400">{doMes._count._all}</p><p className="text-[11px] text-zinc-500 dark:text-white/50">simulações no mês · {reais(doMes._sum.custoCents ?? 0)}</p></div> : undefined} />
      <div className="max-w-[1400px] mx-auto px-4 sm:px-8 py-6 flex flex-col gap-6">
        <Simulador carros={carros} lead={lead ? { id: lead.id, nome: lead.nome, telefone: lead.telefone ?? "", valorCents: lead.valorCents } : null} retornoPadrao={cfg.retornoPct} verGanho={l.ehDono} />
        {ultimas.length > 0 && (
          <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
            <h2 className="font-semibold mb-2">Últimas simulações</h2>
            {ultimas.map((s) => {
              const r = s.resultado as { status: string }[];
              return (
                <div key={s.id} className="flex items-center gap-3 text-sm border-b border-zinc-200 dark:border-zinc-800 last:border-0 py-2">
                  <span className="flex-1 truncate font-semibold">{s.clienteNome || "Cliente"} <span className="font-normal text-zinc-500">· CPF ***{s.cpfFinal}</span></span>
                  <span className="text-zinc-500 hidden sm:inline">{reais(s.valorCents)} · {s.prazo}x</span>
                  <span className="text-emerald-600 font-semibold">{r.filter((x) => x.status !== "recusado").length}/{r.length} aprovaram</span>
                  <span className="text-xs text-zinc-500">{s.criadoEm.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</span>
                </div>
              );
            })}
          </section>
        )}
      </div>
    </CascaDaLoja>
  );
}
