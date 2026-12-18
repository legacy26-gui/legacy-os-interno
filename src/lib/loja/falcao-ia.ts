import "server-only";

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { gerarJson } from "@/lib/ai/client";
import { painelDoFalcao, reais, PARADO_DIAS } from "./falcao";

// A conversa com o FALCÃO (painel e WhatsApp do lojista). A IA responde SÓ com os números da loja que vão no contexto —
// nada de inventar preço de mercado, venda ou carro. Vendedor não recebe os valores financeiros da loja.

const Resposta = z.object({ resposta: z.string() });

export async function perguntarAoFalcao(p: { clientId: string; ehDono: boolean; nome: string; pergunta: string; historico?: { de: "eu" | "falcao"; texto: string }[]; canal: "painel" | "whatsapp" }): Promise<string> {
  const pergunta = p.pergunta.trim().slice(0, 800);
  if (!pergunta) return "Me pergunta algo sobre o seu estoque 🙂";
  const [painel, loja] = await Promise.all([painelDoFalcao(p.clientId), prisma.client.findUnique({ where: { id: p.clientId }, select: { companyName: true, city: true } })]);

  const linhaCarro = (c: (typeof painel.carros)[number]) =>
    `- ${c.titulo}${c.km != null ? ` · ${c.km.toLocaleString("pt-BR")} km` : ""} · ${c.precoCents ? reais(c.precoCents) : "sem preço"}` +
    `${c.fipeCents ? ` · FIPE ${reais(c.fipeCents)} (${c.vsFipe! > 0 ? "+" : ""}${c.vsFipe}%)` : " · FIPE não conferida"}` +
    `${c.quedaFipe ? ` · FIPE CAIU ${c.quedaFipe}% (antes ${reais(c.fipeAntesCents!)})` : ""} · ${c.dias} dias em estoque${c.baixouPreco ? " · já baixou o preço" : ""}` +
    `${c.estrategia ? ` · sugestão: ${c.estrategia.texto}` : ""}`;

  const contexto = [
    `LOJA: ${loja?.companyName ?? ""}${loja?.city ? ` (${loja.city})` : ""}. Hoje: ${new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}.`,
    `RESUMO: ${painel.estoque} carros em estoque${p.ehDono && painel.valorEstoqueCents ? `, valor total ${reais(painel.valorEstoqueCents)}` : ""}${painel.ticketMedioCents ? `, ticket médio ${reais(painel.ticketMedioCents)}` : ""}; ` +
      `tempo médio em estoque ${painel.diasMedioEmEstoque ?? "—"} dias; giro médio até sair ${painel.giroMedio ?? "—"} dias (6 meses); ${painel.saidas30} saídas nos últimos 30 dias` +
      `${painel.coberturaMeses ? ` (estoque pra ${painel.coberturaMeses} mês(es) nesse ritmo)` : ""}; ${painel.parados.length} parados há +${PARADO_DIAS} dias; ${painel.acimaFipe.length} acima da FIPE; ${painel.fipeCaiu.length} com FIPE em queda; ` +
      `${painel.vendasNoMes} vendas marcadas no mês${p.ehDono && painel.vendidoNoMesCents ? ` (${reais(painel.vendidoNoMesCents)})` : ""}.`,
    `MAIS VENDIDOS (saídas em 6 meses): ${painel.maisVendidos.map((m) => `${m.modelo} ${m.saidas}x (~${m.diasMedio} dias)`).join("; ") || "sem dados"}.${painel.faixaTop ? ` Faixa de preço que mais sai: ${painel.faixaTop.rotulo}.` : ""}`,
    `ESTOQUE (do mais antigo pro mais novo):\n${painel.carros.slice(0, 120).map(linhaCarro).join("\n") || "(estoque não ligado)"}`,
  ].join("\n\n");

  const system =
    `Você é o FALCÃO 🦅, a IA da Legacy que ajuda o ${p.ehDono ? "DONO" : "VENDEDOR"} de uma loja de carros a vender mais e girar o estoque.\n` +
    `Regras:\n- Use SÓ os dados do contexto. Se não tem o dado, diga que não tem (ex.: preço de mercado/concorrência ainda não está ligado). Nunca invente carro, preço, FIPE ou venda.\n` +
    `- "Saídas" = carros que saíram do site da loja (quase sempre vendidos).\n` +
    `- Seja direto e prático, como um consultor de loja experiente: diga O QUE fazer (preço, vídeo, anúncio, condição, foco do vendedor), com os carros pelo nome.\n` +
    (p.ehDono ? "" : `- Quem pergunta é VENDEDOR: não fale de valor total do estoque, faturamento ou margem da loja.\n`) +
    (p.canal === "whatsapp" ? `- Resposta pra WhatsApp: curta (até ~900 caracteres), listas com "•", negrito com *asterisco*. Sem markdown de título.\n` : `- Resposta curta e organizada (até ~1200 caracteres), listas com "•".\n`) +
    `- Português do Brasil, tom próximo e confiante. Chame a pessoa de ${p.nome.split(" ")[0]} quando fizer sentido.`;

  const conversa = (p.historico ?? []).slice(-6).map((h) => `${h.de === "eu" ? "Pessoa" : "Falcão"}: ${h.texto}`).join("\n");
  const r = await gerarJson({ system, user: `${contexto}\n\n${conversa ? `CONVERSA ATÉ AQUI:\n${conversa}\n\n` : ""}PERGUNTA: ${pergunta}`, schema: Resposta, maxTokens: 1500, funcao: "falcao", nivel: "resposta" });
  return r.dados.resposta.trim();
}
