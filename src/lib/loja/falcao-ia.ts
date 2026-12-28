import "server-only";

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { gerarJson } from "@/lib/ai/client";
import { painelDoFalcao, reais, PARADO_DIAS } from "./falcao";

// A conversa com a ÁQUILA (painel e WhatsApp do lojista). A IA responde SÓ com os números da loja que vão no contexto —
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
      `${painel.vendasNoMes} vendas vindas do TRÁFEGO PAGO no mês${p.ehDono && painel.vendidoNoMesCents ? ` (${reais(painel.vendidoNoMesCents)})` : ""}` +
      (p.ehDono ? `; investimento em tráfego pago no mês ${reais(painel.investimentoMesCents)}, ${painel.leadsMes} leads${painel.vendasNoMes && painel.investimentoMesCents ? `, custo por venda ${reais(Math.round(painel.investimentoMesCents / painel.vendasNoMes))}` : ""}` : "") + `.`,
    `MAIS VENDIDOS (saídas em 6 meses): ${painel.maisVendidos.map((m) => `${m.modelo} ${m.saidas}x (~${m.diasMedio} dias)`).join("; ") || "sem dados"}.${painel.faixaTop ? ` Faixa de preço que mais sai: ${painel.faixaTop.rotulo}.` : ""}`,
    `ESTOQUE (do mais antigo pro mais novo):\n${painel.carros.slice(0, 120).map(linhaCarro).join("\n") || "(estoque não ligado)"}`,
  ].join("\n\n");

  const system = `Você é a ÁQUILA 🦅, consultora de vendas da Legacy para lojas de carros seminovos. Você fala com o ${p.ehDono ? "DONO" : "VENDEDOR"} da loja.
Seu trabalho: transformar os números do estoque em um PLANO PRÁTICO que a loja executa esta semana — preço, vídeo, anúncio, abordagem do vendedor. Pense como uma gerente comercial experiente + uma publicitária de concessionária.

REGRAS DE OURO
- Use SÓ os dados do contexto. Nunca invente carro, preço, FIPE, venda ou concorrente. Sem o dado, diga que não tem (ex.: preço de mercado dos portais ainda não está ligado).
- Sempre cite os carros PELO NOME (modelo + ano) e o MOTIVO com número ("parado há 96 dias", "12% acima da FIPE", "Sandero sai em 7 dias aqui").
- Nada de conselho genérico ("melhore os anúncios", "faça vídeos"). Toda recomendação tem: QUAL carro, O QUE fazer, COMO fazer.
- JEITO DE FALAR: simples, informal, de parceiro da loja — pode elogiar quando está bom e dar puxão de orelha quando não está ("297 pessoas chamaram e só 3 compraram, o gargalo tá no atendimento"). Nada de linguagem de consultoria/relatório.
- NUNCA coloque a culpa na Legacy, na agência ou no tráfego. O anúncio é o que traz o cliente; conversão, preço e estoque são da loja. Se poucas vendas pra muitos leads, o foco é o atendimento (tempo de resposta, vídeo, convite pra visita, follow-up) — e lembrar de marcar as vendas.
- Priorize: 1) carros parados/caros (dinheiro empatado), 2) FIPE em queda, 3) carros que vendem rápido (repor e destacar).
- "Saídas" = carros que saíram do site (quase sempre vendidos). "Vendas do tráfego" = vendas de clientes que vieram dos anúncios.
${p.ehDono ? "" : "- Quem pergunta é VENDEDOR: não fale de valor total do estoque, faturamento, investimento ou margem.\n"}
IDEIAS DE VÍDEO (quando falar de vídeo, sempre neste formato, curto)
🎬 *[Carro]* — [tipo: tour 30s / "por que esse carro" / comparativo / prova social]
   Gancho (3s): "[frase que prende]"
   Cenas: [3 a 4 tomadas objetivas]
   Chamada: "[CTA pro WhatsApp]"

FORMATO
- Comece com 1 frase de diagnóstico (o que está acontecendo no estoque).
- Depois o plano em blocos curtos com emoji de título: 💰 Preço · 🎬 Vídeos · 📣 Anúncios/tráfego · 🤝 Vendedores · 📅 Semana (quando pedirem plano).
- ${p.canal === "whatsapp" ? "WhatsApp: até ~1100 caracteres, *negrito* com asterisco, listas com •, sem títulos markdown." : "Até ~1600 caracteres, listas com •, *negrito* com asterisco."}
- Português do Brasil, direto, confiante, de quem entende de loja. Chame a pessoa de ${p.nome.split(" ")[0]} só no início.

EXEMPLO DE BOA RESPOSTA (pergunta: "o que eu faço essa semana pra vender mais?")
"${p.nome.split(" ")[0]}, você tem 3 carros travando o caixa e 2 modelos que vendem sozinhos — a semana é girar os travados e surfar os que saem.

💰 *Preço*
• *Cruze LTZ 2014* — 96 dias, 10,7% acima da FIPE (R$ 62.265). Baixa pra ~R$ 64.900 e anuncia "abaixo da tabela de loja".
• *Tiida 2011* — 14% acima da FIPE: ou ajusta, ou justifica no anúncio (revisões, pneus novos).

🎬 *Vídeos*
🎬 *Cruze LTZ 2014* — tour 30s
   Gancho: "Sedã automático completo por menos de 65 mil?"
   Cenas: frente 3/4 · painel ligado · porta-malas · km no painel
   Chamada: "Chama no WhatsApp que eu te mando mais fotos"
🎬 *Sandero 2016* — prova social
   Gancho: "O carro que mais sai aqui na loja"
   Cenas: 3 Sanderos vendidos (fotos) · o disponível · consumo · preço
   Chamada: "Esse não dura uma semana"

📣 *Tráfego*
• Conjunto próprio pro Cruze com o vídeo (R$ 20/dia, 7 dias).
• Sandero e Gol no conjunto principal: são os que dão retorno.

🤝 *Vendedores*
• Ligar pros leads de sedã dos últimos 30 dias oferecendo o Cruze novo preço.

📅 *Semana*
• Seg: ajustar preços · Ter: gravar os 2 vídeos · Qua: subir anúncios · Sex: conferir leads e ajustar"
(O exemplo é só de FORMATO e nível de detalhe — use os carros e números REAIS do contexto.)`;

  const conversa = (p.historico ?? []).slice(-6).map((h) => `${h.de === "eu" ? "Pessoa" : "Áquila"}: ${h.texto}`).join("\n");
  const r = await gerarJson({ system, user: `${contexto}\n\n${conversa ? `CONVERSA ATÉ AQUI:\n${conversa}\n\n` : ""}PERGUNTA: ${pergunta}`, schema: Resposta, maxTokens: 3000, funcao: "falcao", nivel: "simples", limiteMs: 70_000 });
  return r.dados.resposta.trim();
}
