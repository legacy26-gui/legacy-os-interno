import "server-only";

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { gerarJson } from "@/lib/ai/client";
import { CATEGORIAS_DA_LOJA, CATEGORIAS_DO_CARRO } from "./financeiro-tipos";
import { dreDoMes, mesAtual } from "./financeiro";

// FINANCEIRO PELO WHATSAPP (Legacy One). O dono escreve do jeito dele — "gastei 800 de funilaria no compass", "comprei o onix
// por 48 mil", "vendi o compass por 135 mil com 3 mil de retorno", "paguei 5 mil de aluguel", "como tá o mês?" — e isto
// lança no app e confirma. Sem palavra de dinheiro na mensagem, devolve null e a conversa segue pra Áquila normal.

const PISTA = /\b(gastei|gasto|paguei|pago|vendi|vendemos|comprei|compramos|entrou por|custo|custou|despesa|aluguel|sal[aá]rio|dre|lucro|como (t[aá]|est[aá]|foi) o m[eê]s|fechamento)\b/i;
const Ordem = z.object({
  acao: z.enum(["custo_carro", "compra_carro", "venda", "despesa_loja", "dre", "nada"]),
  carro: z.string().nullable(),
  valorReais: z.number().nullable(),
  retornoReais: z.number().nullable(),
  categoria: z.string().nullable(),
  descricao: z.string().nullable(),
  forma: z.enum(["avista", "financiado", "troca"]).nullable(),
});
const R = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

function acharCarro<T extends { titulo: string }>(carros: T[], busca: string): T[] {
  const ws = busca.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9]+/).filter((w) => w.length >= 2);
  if (!ws.length) return [];
  const nota = (t: string) => { const n = t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); return ws.filter((w) => n.includes(w)).length; };
  const max = Math.max(0, ...carros.map((c) => nota(c.titulo)));
  return max ? carros.filter((c) => nota(c.titulo) === max) : [];
}

export function textoDoDre(d: Awaited<ReturnType<typeof dreDoMes>>): string {
  const l = [
    `📊 *${d.nome[0].toUpperCase()}${d.nome.slice(1)}*`,
    `🚗 Vendas: *${d.vendas.length}* · faturamento ${R(d.receitaCents)}`,
    `(−) Custo dos carros: ${R(d.cmvCents)}`,
    d.lucroBrutoCents === null ? null : `= Lucro bruto: *${R(d.lucroBrutoCents)}*`,
    d.retornoCents ? `(+) Retorno financiamento: ${R(d.retornoCents)}` : null,
    d.despesasCents ? `(−) Despesas da loja: ${R(d.despesasCents)}` : null,
    d.trafegoCents ? `(−) Tráfego pago: ${R(d.trafegoCents)}` : null,
    d.lucroLiquidoCents === null ? null : `💰 *Lucro líquido: ${R(d.lucroLiquidoCents)}*${d.margemPct !== null ? ` (${String(d.margemPct).replace(".", ",")}%)` : ""}`,
    d.semCompra ? `\n⚠️ Ainda não dá pra calcular o lucro. Falta por quanto entrou:\n${d.vendas.filter((v) => v.semCompra).map((v) => `• ${v.titulo}`).join("\n")}\nMe manda assim: "o ${d.vendas.find((v) => v.semCompra)!.titulo} entrou por 90 mil".` : null,
  ];
  return l.filter(Boolean).join("\n");
}

export async function comandoFinanceiro(p: { clientId: string; lojistaId: string; ehDono: boolean; texto: string }): Promise<string | null> {
  if (!PISTA.test(p.texto)) return null;
  if (!p.ehDono) return null; // vendedor: segue pra Áquila normal (que não mostra financeiro)
  let o: z.infer<typeof Ordem>;
  try {
    o = (await gerarJson({
      system: `Você transforma a mensagem do dono de uma loja de carros num lançamento financeiro. Valores em reais ("48 mil" = 48000, "1,5k" = 1500).
acao: custo_carro (gasto num carro: funilaria, mecânica, documentação, comissão...), compra_carro (por quanto o carro ENTROU/foi comprado), venda (vendeu um carro), despesa_loja (gasto da loja, sem carro: aluguel, salário, luz...), dre (quer ver o resultado/lucro do mês), nada (não é financeiro).
carro: o nome do carro como ele escreveu (ou null). categoria do carro: ${CATEGORIAS_DO_CARRO.join(", ")}. categoria da loja: ${CATEGORIAS_DA_LOJA.join(", ")}.`,
      user: p.texto.slice(0, 500), schema: Ordem, maxTokens: 400, funcao: "loja-financeiro", nivel: "simples",
    })).dados;
  } catch {
    return null;
  }
  if (o.acao === "nada") return null;
  if (o.acao === "dre") { const { ano, mes } = mesAtual(); return textoDoDre(await dreDoMes(p.clientId, ano, mes)); }
  const valor = Math.round((o.valorReais ?? 0) * 100);
  if (valor <= 0) return "Qual foi o valor? Me manda de novo com o valor, tipo \"gastei 800 de funilaria no Compass\".";

  if (o.acao === "despesa_loja") {
    const categoria = CATEGORIAS_DA_LOJA.includes(o.categoria ?? "") ? o.categoria! : "Outros";
    await prisma.lojaCusto.create({ data: { clientId: p.clientId, categoria, descricao: o.descricao?.slice(0, 200) || null, valorCents: valor, lojistaId: p.lojistaId, origem: "whatsapp" } });
    return `✅ Lancei *${R(valor)}* de ${categoria.toLowerCase()} nas despesas da loja deste mês.`;
  }

  const carros = await prisma.estoqueCarro.findMany({ where: { clientId: p.clientId, OR: [{ sumiuEm: null }, { sumiuEm: { gte: new Date(Date.now() - 90 * 86_400_000) } }] }, select: { id: true, titulo: true, precoCents: true, venda: { select: { id: true } } } });
  const achados = acharCarro(carros, o.carro ?? "");
  if (!achados.length) return `Não achei ${o.carro ? `"${o.carro}"` : "o carro"} no estoque. Me fala o modelo do jeito que está no site (ex.: "Compass Longitude 2021").`;
  if (achados.length > 1) return `Achei mais de um:\n${achados.slice(0, 5).map((c) => `• ${c.titulo}${c.precoCents ? ` (${R(c.precoCents)})` : ""}`).join("\n")}\n\nQual deles? Manda de novo com o ano ou a versão.`;
  const c = achados[0];

  if (o.acao === "venda") {
    const retorno = Math.round((o.retornoReais ?? 0) * 100);
    const dados = { titulo: c.titulo, vendaCents: valor, retornoCents: retorno, forma: o.forma ?? "avista", vendidoEm: new Date(), vendedorId: p.lojistaId };
    await prisma.lojaVendaCarro.upsert({ where: { carroId: c.id }, create: { clientId: p.clientId, carroId: c.id, ...dados }, update: dados });
    const custos = await prisma.lojaCusto.aggregate({ where: { carroId: c.id }, _sum: { valorCents: true } });
    const compra = await prisma.lojaCusto.count({ where: { carroId: c.id, categoria: "Compra" } });
    const custo = custos._sum.valorCents ?? 0;
    return `🎉 Venda registrada: *${c.titulo}* por *${R(valor)}*${retorno ? ` + ${R(retorno)} de retorno` : ""}.\n${compra ? `Lucro nesse carro: *${R(valor + retorno - custo)}*.` : "⚠️ Falta lançar por quanto ele entrou pra eu calcular o lucro. Ex.: \"o " + c.titulo.split(" ").slice(0, 2).join(" ") + " entrou por 90 mil\"."}`;
  }
  const categoria = o.acao === "compra_carro" ? "Compra" : CATEGORIAS_DO_CARRO.includes(o.categoria ?? "") && o.categoria !== "Compra" ? o.categoria! : "Outros";
  await prisma.lojaCusto.create({ data: { clientId: p.clientId, carroId: c.id, categoria, descricao: o.descricao?.slice(0, 200) || null, valorCents: valor, lojistaId: p.lojistaId, origem: "whatsapp" } });
  const tot = await prisma.lojaCusto.aggregate({ where: { carroId: c.id }, _sum: { valorCents: true } });
  const custo = tot._sum.valorCents ?? 0;
  // Sem a compra, "preço − custo" seria quase o preço inteiro: não é margem.
  const temCompra = categoria === "Compra" || (await prisma.lojaCusto.count({ where: { carroId: c.id, categoria: "Compra", valorCents: { gt: 0 } } })) > 0;
  return `✅ Lancei *${R(valor)}* (${categoria.toLowerCase()}) no *${c.titulo}*.\nCusto total dele: ${R(custo)}${c.precoCents ? ` · no site por ${R(c.precoCents)}${temCompra ? ` → margem ${R(c.precoCents - custo)}` : ""}` : ""}.`;
}
