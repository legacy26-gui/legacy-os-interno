import "server-only";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";
import { CARTEIRA_NO_META, escopoDaCarteira, type PessoaDaCasa } from "@/lib/carteira";
import { lerAnuncios, REGUA_DA_LEITURA, type Leitura, type Periodo, type Situacao } from "./leitura";

const DIA = 86_400_000;
const ORDEM: Record<Situacao, number> = { parou: 0, piorou: 1, melhorou: 2, normal: 3, "sem-dados": 4 };

export interface LeituraDaLoja {
  id: string;
  nome: string;
  leitura: Leitura;
  /** O anúncio que mais gastou na semana sem trazer nenhum lead: é por onde começar. */
  comecarPor: { nome: string; gastoCents: number } | null;
}

/** A leitura de cada loja que a pessoa enxerga, da que mais precisa de atenção pra menos. */
export function leituraDaCarteira(user: PessoaDaCasa, agora = new Date()): Promise<LeituraDaLoja[]> {
  return leituraDasLojas({ ...CARTEIRA_NO_META, ...escopoDaCarteira(user) }, agora);
}

export async function leituraDasLojas(quais: Prisma.ClientWhereInput, agora = new Date()): Promise<LeituraDaLoja[]> {
  // Dias fechados, no relógio de Brasília: o de hoje ainda está pela metade e faria toda manhã parecer uma queda.
  const hoje = new Date(`${agora.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" })}T00:00:00Z`);
  const inicio = new Date(hoje.getTime() - REGUA_DA_LEITURA.dias * DIA);
  const inicioAntes = new Date(inicio.getTime() - REGUA_DA_LEITURA.diasDeComparacao * DIA);

  const lojas = await prisma.client.findMany({
    where: { ...quais, metaAdAccounts: { some: { active: true } } },
    select: { id: true, companyName: true, metaAdAccounts: { where: { active: true }, select: { id: true } } },
  });
  const contas = lojas.flatMap((l) => l.metaAdAccounts.map((c) => c.id));
  const _sum = { spendCents: true, impressions: true, linkClicks: true, leads: true } as const;
  const [semana, antes, porAnuncio] = await Promise.all([
    prisma.metaInsightDaily.groupBy({ by: ["adAccountId"], where: { adAccountId: { in: contas }, date: { gte: inicio, lt: hoje } }, _sum }),
    prisma.metaInsightDaily.groupBy({ by: ["adAccountId"], where: { adAccountId: { in: contas }, date: { gte: inicioAntes, lt: inicio } }, _sum }),
    prisma.metaInsightDaily.groupBy({
      by: ["adAccountId", "adId", "adName"],
      where: { adAccountId: { in: contas }, date: { gte: inicio, lt: hoje } },
      _sum: { spendCents: true, leads: true },
    }),
  ]);
  const somar = (linhas: typeof semana, ids: Set<string>): Periodo =>
    linhas
      .filter((x) => ids.has(x.adAccountId))
      .reduce(
        (s, x) => ({
          gastoCents: s.gastoCents + (x._sum.spendCents ?? 0),
          exibicoes: s.exibicoes + (x._sum.impressions ?? 0),
          cliques: s.cliques + (x._sum.linkClicks ?? 0),
          leads: s.leads + (x._sum.leads ?? 0),
        }),
        { gastoCents: 0, exibicoes: 0, cliques: 0, leads: 0 },
      );

  return lojas
    .map((l) => {
      const ids = new Set(l.metaAdAccounts.map((c) => c.id));
      const semLead = porAnuncio
        .filter((a) => ids.has(a.adAccountId) && (a._sum.leads ?? 0) === 0 && (a._sum.spendCents ?? 0) >= 3_000)
        .sort((a, b) => (b._sum.spendCents ?? 0) - (a._sum.spendCents ?? 0))[0];
      return {
        id: l.id,
        nome: l.companyName,
        leitura: lerAnuncios(l.companyName, somar(semana, ids), somar(antes, ids)),
        comecarPor: semLead ? { nome: semLead.adName, gastoCents: semLead._sum.spendCents ?? 0 } : null,
      };
    })
    .sort((a, b) => ORDEM[a.leitura.situacao] - ORDEM[b.leitura.situacao] || b.leitura.gastoCents - a.leitura.gastoCents);
}
