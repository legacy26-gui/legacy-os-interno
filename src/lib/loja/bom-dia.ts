import "server-only";

import { prisma } from "@/lib/prisma";
import { painelDoFalcao, reais } from "./falcao";
import { recadosDaAquila } from "./recado";
import { dreDoMes, mesAtual } from "./financeiro";

// BOM DIA DO DONO (Legacy One): o resumo diário que a Áquila manda no WhatsApp do dono, no mesmo espírito do aviso da
// manhã da equipe — curto, em blocos, com o número que importa e o que fazer hoje. Respondendo, ele cai na Áquila.

export async function bomDiaDoDono(clientId: string, nome: string): Promise<string> {
  const ontem0 = new Date(Date.now() - 27 * 3600_000); // ~ontem 0h em SP, folga pra quem roda 8h40
  const [p, leadsOntem, semResposta, atrasados, vendasOntem] = await Promise.all([
    painelDoFalcao(clientId),
    prisma.lojaLead.count({ where: { clientId, criadoEm: { gte: ontem0 } } }),
    prisma.lojaLead.count({ where: { clientId, naoLidas: { gt: 0 }, etapa: { notIn: ["vendido", "perdido"] } } }),
    prisma.lojaLead.count({ where: { clientId, proximoContato: { lt: new Date() }, etapa: { notIn: ["vendido", "perdido"] } } }),
    prisma.lojaVendaCarro.findMany({ where: { clientId, vendidoEm: { gte: ontem0 } }, select: { titulo: true, vendaCents: true } }),
  ]);
  const { ano, mes } = mesAtual();
  const d = await dreDoMes(clientId, ano, mes);
  const recado = recadosDaAquila(p, true)[0];
  const parado = p.parados[0];
  const blocos = [
    `🦅 *Bom dia, ${nome.split(" ")[0]}!*`,
    [`📥 *Leads*`, `• ${leadsOntem} novo${leadsOntem === 1 ? "" : "s"} desde ontem`, semResposta ? `• ⚠️ ${semResposta} conversa${semResposta === 1 ? "" : "s"} esperando resposta` : `• Ninguém esperando resposta 👏`, atrasados ? `• ⏰ ${atrasados} retorno${atrasados === 1 ? "" : "s"} atrasado${atrasados === 1 ? "" : "s"}` : null].filter(Boolean).join("\n"),
    vendasOntem.length ? [`🎉 *Vendas de ontem*`, ...vendasOntem.map((v) => `• ${v.titulo} — ${reais(v.vendaCents)}`)].join("\n") : null,
    [`📊 *O mês até agora*`, `• ${d.vendas.length || p.vendasNoMes} venda${(d.vendas.length || p.vendasNoMes) === 1 ? "" : "s"}${d.receitaCents ? ` · ${reais(d.receitaCents)}` : ""}`, d.receitaCents ? (d.lucroLiquidoCents === null ? `• Lucro: falta lançar a compra de ${d.semCompra} carro${d.semCompra === 1 ? "" : "s"}` : `• Lucro líquido: *${reais(d.lucroLiquidoCents)}*`) : null, p.investimentoMesCents ? `• Tráfego: ${reais(p.investimentoMesCents)} investidos · ${p.leadsMes} leads` : null].filter(Boolean).join("\n"),
    [`🚗 *Estoque*`, `• ${p.estoque} carros · ${reais(p.valorEstoqueCents)}`, p.parados.length ? `• ${p.parados.length} parado${p.parados.length === 1 ? "" : "s"} há +60 dias${parado ? ` (o mais antigo: ${parado.titulo})` : ""}` : null].filter(Boolean).join("\n"),
    recado ? `💡 *${recado.titulo}*\n${recado.texto}` : null,
    `_Me responde aqui: "como tá o mês?", "gastei 800 de funilaria no Compass", "vendi o Onix por 62 mil"…_`,
  ];
  return blocos.filter(Boolean).join("\n\n");
}
