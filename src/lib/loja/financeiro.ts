import "server-only";

import { prisma } from "@/lib/prisma";
import { MESES, comissaoDoCarro, type Comissao } from "./financeiro-tipos";
import { configDaLoja } from "./config";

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

/**
 * Custos somados por carro (compra separada do resto). A COMISSÃO PADRÃO da loja entra sozinha em todo carro que não
 * tem comissão lançada; lançar "Comissão" (inclusive R$ 0 = "sem comissão") no carro substitui a automática.
 * `precos`: o preço usado pra comissão em % (venda, ou o do site enquanto não vendeu).
 */
export async function custosPorCarro(clientId: string, carroIds: string[], precos?: Map<string, number | null>, comissao?: Comissao) {
  const com = comissao ?? (await configDaLoja(clientId)).comissao;
  const linhas = carroIds.length ? await prisma.lojaCusto.groupBy({ by: ["carroId", "categoria"], where: { clientId, carroId: { in: carroIds } }, _sum: { valorCents: true }, _count: { _all: true } }) : [];
  const m = new Map<string, { compraCents: number; gastosCents: number; comissaoAutoCents: number }>();
  const temComissao = new Set<string>();
  for (const l of linhas) {
    const x = m.get(l.carroId!) ?? { compraCents: 0, gastosCents: 0, comissaoAutoCents: 0 };
    if (l.categoria === "Compra") x.compraCents += l._sum.valorCents ?? 0; else x.gastosCents += l._sum.valorCents ?? 0;
    if (l.categoria === "Comissão") temComissao.add(l.carroId!);
    m.set(l.carroId!, x);
  }
  if (com.tipo !== "nenhuma") for (const id of carroIds) {
    if (temComissao.has(id)) continue;
    const x = m.get(id) ?? { compraCents: 0, gastosCents: 0, comissaoAutoCents: 0 };
    x.comissaoAutoCents = comissaoDoCarro(com, precos?.get(id) ?? null);
    x.gastosCents += x.comissaoAutoCents;
    m.set(id, x);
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
  const cfg = await configDaLoja(clientId);
  const custos = await custosPorCarro(clientId, vendas.map((v) => v.carroId).filter((x): x is string => !!x), new Map(vendas.filter((v) => v.carroId).map((v) => [v.carroId!, v.vendaCents])), cfg.comissao);
  const porCarro = vendas.map((v) => {
    const c = (v.carroId && custos.get(v.carroId)) || { compraCents: 0, gastosCents: 0, comissaoAutoCents: 0 };
    const custo = c.compraCents + c.gastosCents;
    return {
      id: v.id, carroId: v.carroId, titulo: v.titulo, vendaCents: v.vendaCents, retornoCents: v.retornoCents, forma: v.forma, vendidoEm: v.vendidoEm,
      compraCents: c.compraCents, gastosCents: c.gastosCents, custoCents: custo, semCompra: c.compraCents === 0,
      // Sem o valor de compra não existe lucro pra mostrar: contar a compra como zero dava margem de 100%.
      lucroCents: c.compraCents === 0 ? null : v.vendaCents + v.retornoCents - custo,
      dias: v.carro ? Math.max(0, Math.round((v.vendidoEm.getTime() - v.carro.primeiraVezEm.getTime()) / 86_400_000)) : null,
    };
  });
  const receita = porCarro.reduce((s, x) => s + x.vendaCents, 0);
  const cmv = porCarro.reduce((s, x) => s + x.custoCents, 0);
  const retorno = porCarro.reduce((s, x) => s + x.retornoCents, 0);
  // Lançadas no mês + as fixas (todo mês, sem precisar lançar). Somadas por categoria.
  const porCat = new Map<string, number>();
  for (const d of despesas) porCat.set(d.categoria, (porCat.get(d.categoria) ?? 0) + (d._sum.valorCents ?? 0));
  for (const f of cfg.despesasFixas) porCat.set(f.categoria, (porCat.get(f.categoria) ?? 0) + f.valorCents);
  const desp = [...porCat].map(([categoria, valorCents]) => ({ categoria, valorCents })).sort((a, b) => b.valorCents - a.valorCents);
  const despesasTotal = desp.reduce((s, x) => s + x.valorCents, 0);
  const trafegoCents = trafego._sum.spendCents ?? 0;
  const lucroBruto = receita - cmv;
  const lucroLiquido = lucroBruto + retorno - despesasTotal - trafegoCents;
  const semCompra = porCarro.filter((x) => x.semCompra).length;
  // Basta UM carro sem compra pro lucro do mês sair errado, então ele fica vazio (null) até lançarem. Quem mostra na tela é
  // obrigado a tratar o vazio — por isso null, e não um aviso ao lado de um número errado.
  const completo = semCompra === 0;
  return {
    ano, mes, nome: nomeDoMes(ano, mes), vendas: porCarro, receitaCents: receita, cmvCents: cmv, lucroBrutoCents: completo ? lucroBruto : null, retornoCents: retorno,
    despesas: desp, despesasCents: despesasTotal, trafegoCents, lucroLiquidoCents: completo ? lucroLiquido : null,
    despesasFixasCents: cfg.despesasFixas.reduce((t, f) => t + f.valorCents, 0),
    margemPct: receita && completo ? Math.round((lucroLiquido / receita) * 1000) / 10 : null,
    semCompra,
  };
}
