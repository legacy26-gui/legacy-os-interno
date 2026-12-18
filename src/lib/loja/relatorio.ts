import "server-only";

import { prisma } from "@/lib/prisma";
import { ORIGENS } from "./crm";
import { dreDoMes, limitesDoMes } from "./financeiro";

// RELATÓRIO MENSAL GERAL da loja (Legacy One): vendas e DRE, leads e de onde vieram, atendimento por vendedor,
// visitas, tráfego e estoque — com a comparação com o mês anterior. Tudo do que já está no sistema.

export async function relatorioDoMes(clientId: string, ano: number, mes: number) {
  const { de, ate } = limitesDoMes(ano, mes);
  const [pa, pm] = mes === 1 ? [ano - 1, 12] : [ano, mes - 1];
  const ant = limitesDoMes(pa, pm);
  const [dre, dreAnt, leads, leadsAnt, visitas, vendedores, trafego, trafegoAnt, estoque, saidas] = await Promise.all([
    dreDoMes(clientId, ano, mes),
    dreDoMes(clientId, pa, pm),
    prisma.lojaLead.findMany({ where: { clientId, criadoEm: { gte: de, lt: ate } }, select: { id: true, origem: true, etapa: true, vendedorId: true, nota: true, analiseIa: true, motivoPerda: true, mensagens: { orderBy: { criadoEm: "asc" }, take: 30, select: { de: true, criadoEm: true } } } }),
    prisma.lojaLead.count({ where: { clientId, criadoEm: { gte: ant.de, lt: ant.ate } } }),
    prisma.lojaVisita.findMany({ where: { clientId, quando: { gte: de, lt: ate } }, select: { status: true, vendedorId: true, lead: { select: { vendedorId: true } } } }),
    prisma.lojista.findMany({ where: { clientId, ativo: true }, select: { id: true, nome: true, papel: true } }),
    prisma.metaInsightDaily.aggregate({ where: { adAccount: { clientId, active: true }, date: { gte: de, lt: ate } }, _sum: { spendCents: true, leads: true } }),
    prisma.metaInsightDaily.aggregate({ where: { adAccount: { clientId, active: true }, date: { gte: ant.de, lt: ant.ate } }, _sum: { spendCents: true, leads: true } }),
    prisma.estoqueCarro.findMany({ where: { clientId, sumiuEm: null }, select: { precoCents: true, primeiraVezEm: true } }),
    prisma.estoqueCarro.count({ where: { clientId, sumiuEm: { gte: de, lt: ate } } }),
  ]);

  // Tempo da 1ª resposta (minutos) de cada lead do mês.
  const primeiras: number[] = [];
  for (const l of leads) {
    const c = l.mensagens.find((m) => m.de === "cliente");
    const r = c && l.mensagens.find((m) => m.de === "loja" && m.criadoEm > c.criadoEm);
    if (c && r) primeiras.push((r.criadoEm.getTime() - c.criadoEm.getTime()) / 60_000);
  }
  primeiras.sort((a, b) => a - b);
  const mediana = primeiras.length ? primeiras[Math.floor(primeiras.length / 2)] : null;

  const porOrigem = Object.entries(leads.reduce<Record<string, { leads: number; vendas: number }>>((acc, l) => {
    const o = (acc[l.origem] ??= { leads: 0, vendas: 0 }); o.leads++; if (l.etapa === "vendido") o.vendas++; return acc;
  }, {})).map(([k, v]) => ({ origem: ORIGENS[k] ?? k, ...v })).sort((a, b) => b.leads - a.leads);

  const perdas = Object.entries(leads.filter((l) => l.etapa === "perdido").reduce<Record<string, number>>((acc, l) => { const k = l.motivoPerda || "Sem motivo"; acc[k] = (acc[k] ?? 0) + 1; return acc; }, {})).sort((a, b) => b[1] - a[1]);

  const porVendedor = vendedores.map((v) => {
    const meus = leads.filter((l) => l.vendedorId === v.id);
    const notas = meus.map((l) => (l.analiseIa as { nota?: number } | null)?.nota).filter((n): n is number => typeof n === "number");
    const vis = visitas.filter((x) => (x.vendedorId ?? x.lead.vendedorId) === v.id);
    return {
      nome: v.nome.split(" ")[0], papel: v.papel, leads: meus.length, vendidos: meus.filter((l) => l.etapa === "vendido").length,
      visitas: vis.length, vieram: vis.filter((x) => x.status === "veio").length,
      notaAtendimento: notas.length ? Math.round((notas.reduce((a, b) => a + b, 0) / notas.length) * 10) / 10 : null,
    };
  }).filter((v) => v.leads || v.visitas).sort((a, b) => b.vendidos - a.vendidos || b.leads - a.leads);

  const vieram = visitas.filter((x) => x.status === "veio").length;
  const fechadas = visitas.filter((x) => ["veio", "nao_veio"].includes(x.status)).length;
  const agora = Date.now();
  return {
    nome: dre.nome, dre, dreAnt,
    leads: { total: leads.length, anterior: leadsAnt, vendidos: leads.filter((l) => l.etapa === "vendido").length, quentes: leads.filter((l) => (l.nota ?? 0) >= 7).length, primeiraRespostaMin: mediana, porOrigem, perdas },
    visitas: { total: visitas.length, confirmadas: visitas.filter((x) => x.status === "confirmada").length, vieram, naoVieram: visitas.filter((x) => x.status === "nao_veio").length, comparecimentoPct: fechadas ? Math.round((vieram / fechadas) * 100) : null },
    vendedores: porVendedor,
    trafego: { investidoCents: trafego._sum.spendCents ?? 0, leads: trafego._sum.leads ?? 0, investidoAntCents: trafegoAnt._sum.spendCents ?? 0, leadsAnt: trafegoAnt._sum.leads ?? 0, vendasDoTrafego: leads.filter((l) => l.origem === "trafego" && l.etapa === "vendido").length },
    estoque: { carros: estoque.length, valorCents: estoque.reduce((s, c) => s + (c.precoCents ?? 0), 0), parados: estoque.filter((c) => agora - c.primeiraVezEm.getTime() > 60 * 86_400_000).length, saidas },
  };
}
