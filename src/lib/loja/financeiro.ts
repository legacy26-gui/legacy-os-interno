import "server-only";

import { prisma } from "@/lib/prisma";
import { MESES } from "./financeiro-tipos";

// FINANCEIRO DO APP DA LOJA: margem por carro e DRE do mês. Tudo sai do que a loja lança (custos e vendas) + o
// investimento em tráfego que já vem da Meta. Datas em horário de Brasília (o mês vira à meia-noite de SP).

const SP = 3 * 3600_000;
export function limitesDoMes(ano: number, mes: number) {
  return { de: new Date(Date.UTC(ano, mes - 1, 1) + SP), ate: new Date(Date.UTC(ano, mes, 1) + SP) };
}
export function mesAtual() {
  const d = new Date(Date.now() - SP);
  return { ano: d.getUTCFullYear(), mes: d.getUTCMonth() + 1 };
}
export const nomeDoMes = (ano: number, mes: number) => `${MESES[mes - 1]} de ${ano}`;

/** Custos somados por carro (compra separada do resto). */
export async function custosPorCarro(clientId: string, carroIds: string[]) {
  const linhas = carroIds.length ? await prisma.lojaCusto.groupBy({ by: ["carroId", "categoria"], where: { clientId, carroId: { in: carroIds } }, _sum: { valorCents: true } }) : [];
  const m = new Map<string, { compraCents: number; gastosCents: number }>();
  for (const l of linhas) {
    const x = m.get(l.carroId!) ?? { compraCents: 0, gastosCents: 0 };
    if (l.categoria === "Compra") x.compraCents += l._sum.valorCents ?? 0; else x.gastosCents += l._sum.valorCents ?? 0;
    m.set(l.carroId!, x);
  }
  return m;
}

export async function dreDoMes(clientId: string, ano: number, mes: number) {
  const { de, ate } = limitesDoMes(ano, mes);
  const [vendas, despesas, trafego] = await Promise.all([
    prisma.lojaVendaCarro.findMany({ where: { clientId, vendidoEm: { gte: de, lt: ate } }, orderBy: { vendidoEm: "asc" }, include: { carro: { select: { primeiraVezEm: true } } } }),
    prisma.lojaCusto.groupBy({ by: ["categoria"], where: { clientId, carroId: null, data: { gte: de, lt: ate } }, _sum: { valorCents: true } }),
    prisma.metaInsightDaily.aggregate({ where: { adAccount: { clientId, active: true }, date: { gte: de, lt: ate } }, _sum: { spendCents: true } }),
  ]);
  const custos = await custosPorCarro(clientId, vendas.map((v) => v.carroId).filter((x): x is string => !!x));
  const porCarro = vendas.map((v) => {
    const c = (v.carroId && custos.get(v.carroId)) || { compraCents: 0, gastosCents: 0 };
    const custo = c.compraCents + c.gastosCents;
    return {
      id: v.id, carroId: v.carroId, titulo: v.titulo, vendaCents: v.vendaCents, retornoCents: v.retornoCents, forma: v.forma, vendidoEm: v.vendidoEm,
      compraCents: c.compraCents, gastosCents: c.gastosCents, custoCents: custo, semCompra: c.compraCents === 0,
      lucroCents: v.vendaCents + v.retornoCents - custo,
      dias: v.carro ? Math.max(0, Math.round((v.vendidoEm.getTime() - v.carro.primeiraVezEm.getTime()) / 86_400_000)) : null,
    };
  });
  const receita = porCarro.reduce((s, x) => s + x.vendaCents, 0);
  const cmv = porCarro.reduce((s, x) => s + x.custoCents, 0);
  const retorno = porCarro.reduce((s, x) => s + x.retornoCents, 0);
  const desp = despesas.map((d) => ({ categoria: d.categoria, valorCents: d._sum.valorCents ?? 0 })).sort((a, b) => b.valorCents - a.valorCents);
  const despesasTotal = desp.reduce((s, x) => s + x.valorCents, 0);
  const trafegoCents = trafego._sum.spendCents ?? 0;
  const lucroBruto = receita - cmv;
  const lucroLiquido = lucroBruto + retorno - despesasTotal - trafegoCents;
  return {
    ano, mes, nome: nomeDoMes(ano, mes), vendas: porCarro, receitaCents: receita, cmvCents: cmv, lucroBrutoCents: lucroBruto, retornoCents: retorno,
    despesas: desp, despesasCents: despesasTotal, trafegoCents, lucroLiquidoCents: lucroLiquido,
    margemPct: receita ? Math.round((lucroLiquido / receita) * 1000) / 10 : null,
    semCompra: porCarro.filter((x) => x.semCompra).length,
  };
}
