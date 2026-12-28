import "server-only";

import { prisma } from "@/lib/prisma";
import type { Empresa } from "@/generated/prisma/enums";
import { CARTEIRA, CARTEIRA_NO_META, escopoDaCarteira, type PessoaDaCasa } from "@/lib/carteira";
import { diaDaCasaComoData } from "@/lib/dia-da-casa";
import { janelaDeDias } from "@/lib/meta/insights";

// Os números da tela Hoje que são da carteira de quem está olhando.

export const DIAS_DO_GRAFICO = 14;

export interface LeadsDoDia {
  dia: Date;
  leads: number;
}

export interface NumerosDaCarteira {
  lojas: number;
  vendasNoMes: number;
  /** Do mais antigo pro mais novo, sem buraco: dia sem leitura entra como zero. */
  leadsPorDia: LeadsDoDia[];
  leads7Dias: number;
  /** null quando não houve lead: custo por lead de zero lead não existe. */
  custoPorLeadCents: number | null;
}

export async function numerosDaCarteira(user: PessoaDaCasa, empresa: Empresa, agora: Date = new Date()): Promise<NumerosDaCarteira | null> {
  // Loja, anúncio e venda de loja são da agência. No Treinamentos esses números seriam da outra empresa.
  if (empresa !== "AGENCIA") return null;

  const escopo = escopoDaCarteira(user);
  const hoje = diaDaCasaComoData(agora);
  const inicioDoMes = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), 1));
  // Até ontem: hoje ainda está entrando, e no gráfico pareceria uma queda todo dia de manhã.
  const { de, ate } = janelaDeDias(DIAS_DO_GRAFICO, agora);

  const [lojas, vendasNoMes, porDia] = await Promise.all([
    prisma.client.count({ where: { ...CARTEIRA, ...escopo } }),
    prisma.clientSale.count({ where: { soldAt: { gte: inicioDoMes }, client: { ...CARTEIRA, ...escopo } } }),
    prisma.metaInsightDaily.groupBy({
      by: ["date"],
      where: { date: { gte: de, lte: ate }, adAccount: { active: true, client: { ...CARTEIRA_NO_META, ...escopo } } },
      _sum: { leads: true, spendCents: true },
    }),
  ]);

  // A chave é o DIA em texto, não o instante: janelaDeDias trabalha ao meio-dia UTC e o banco devolve a coluna
  // de data à meia-noite. Comparando os instantes, nenhum dia batia e o gráfico saía zerado.
  const chave = (d: Date) => d.toISOString().slice(0, 10);
  const lido = new Map(porDia.map((d) => [chave(d.date), d._sum]));
  const dias = Array.from({ length: DIAS_DO_GRAFICO }, (_, i) => new Date(de.getTime() + i * 86_400_000));
  const ultimos7 = dias.slice(-7).map((d) => lido.get(chave(d)));
  const leads7Dias = ultimos7.reduce((t, d) => t + (d?.leads ?? 0), 0);
  const gasto7Dias = ultimos7.reduce((t, d) => t + (d?.spendCents ?? 0), 0);

  return {
    lojas,
    vendasNoMes,
    leadsPorDia: dias.map((dia) => ({ dia, leads: lido.get(chave(dia))?.leads ?? 0 })),
    leads7Dias,
    custoPorLeadCents: leads7Dias > 0 ? Math.round(gasto7Dias / leads7Dias) : null,
  };
}
