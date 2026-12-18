import "server-only";

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { gerarJson } from "@/lib/ai/client";
import { enviarPelaLoja } from "./zap";

// PRIMEIRO ATENDIMENTO PELA IA (Legacy One, liga em Ajustes). Responde o cliente no WhatsApp da loja na hora, usando SÓ o
// estoque real (preço, foto e link). Quando o cliente quer visitar, simular, negociar, dar carro na troca, ou depois de
// algumas mensagens, passa pro vendedor: a IA sai, o lead fica "Em atendimento" e o vendedor recebe o aviso no app.

const Resposta = z.object({
  resposta: z.string(),
  carroId: z.string().nullable(),
  mandarFoto: z.boolean(),
  passarProVendedor: z.boolean(),
  motivo: z.string(),
});
const LIMITE_DE_RESPOSTAS = 6;
const reais = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

export async function atenderComIa(leadId: string): Promise<void> {
  const lead = await prisma.lojaLead.findUnique({ where: { id: leadId }, include: { mensagens: { orderBy: { criadoEm: "desc" }, take: 20 }, vendedor: { select: { nome: true } }, client: { select: { companyName: true, nomeNoApp: true, city: true } } } });
  if (!lead?.iaAtiva || !lead.telefone) return;
  const msgs = [...lead.mensagens].reverse().filter((m) => m.de !== "nota");
  if (msgs[msgs.length - 1]?.de !== "cliente") return; // já respondido
  const jaRespondeu = msgs.filter((m) => m.via === "ia").length;
  const carros = await prisma.estoqueCarro.findMany({ where: { clientId: lead.clientId, sumiuEm: null }, orderBy: { primeiraVezEm: "desc" }, take: 80, select: { id: true, titulo: true, anoModelo: true, km: true, precoCents: true, foto: true, url: true } });
  const loja = lead.client.nomeNoApp || lead.client.companyName;

  const passar = async (motivo: string) => {
    await prisma.lojaLead.update({ where: { id: lead.id }, data: { iaAtiva: false, atribuidoEm: new Date(), naoLidas: { increment: 1 } } }); // fica em "Novo" até o vendedor assumir
    await (await import("./repasse")).avisarVendedor(lead.id, "a IA passou o lead");
    await prisma.lojaLeadMensagem.create({ data: { leadId: lead.id, de: "nota", via: "nota", texto: `🤖 IA passou pro ${lead.vendedor ? lead.vendedor.nome.split(" ")[0] : "vendedor"}: ${motivo}` } });
  };
  if (jaRespondeu >= LIMITE_DE_RESPOSTAS) return passar("conversa já rendeu, hora do vendedor assumir.");

  const system = `Você faz o PRIMEIRO atendimento no WhatsApp da loja de carros "${loja}"${lead.client.city ? ` (${lead.client.city})` : ""}. Escreva como gente: curto (1 a 3 frases), simpático, informal, sem parecer robô, no máximo 1 emoji. Nunca diga que é IA a menos que perguntem.
REGRAS:
- Use SÓ o ESTOQUE abaixo. Nunca invente carro, preço, km, condição, taxa ou desconto. Se não tiver o carro, ofereça parecidos do estoque.
- Se o cliente pedir foto/vídeo ou perguntar de um carro específico, escolha o carroId e mandarFoto=true (a foto e o link vão junto, não cole o link na resposta).
- Sempre termine puxando o próximo passo (visita, simulação, troca).
- passarProVendedor=true quando o cliente: quer visitar/agendar, quer simular/financiar e passar dados, quer negociar preço, tem carro na troca, pede pra falar com alguém, ou está pronto pra comprar. Nesse caso a resposta avisa que um vendedor já vai chamar.
- motivo: 1 frase pro vendedor sobre o que o cliente quer.`;
  const estoque = carros.map((c) => `${c.id} | ${c.titulo}${c.anoModelo ? ` ${c.anoModelo}` : ""}${c.km ? ` · ${c.km.toLocaleString("pt-BR")} km` : ""}${c.precoCents ? ` · ${reais(c.precoCents)}` : ""}`).join("\n");
  const conversa = msgs.map((m) => `${m.de === "cliente" ? "CLIENTE" : "LOJA"}: ${m.texto.replace(/^\*[^*]+:\*\n/, "")}`).join("\n");
  let r: z.infer<typeof Resposta>;
  try {
    r = (await gerarJson({ system, user: `ESTOQUE (id | carro):\n${estoque || "(estoque vazio)"}\n\n${lead.carroInteresse ? `CARRO DE INTERESSE: ${lead.carroInteresse}\n\n` : ""}CONVERSA:\n${conversa}`, schema: Resposta, maxTokens: 1200, funcao: "loja-atendente", nivel: "resposta" })).dados;
  } catch {
    return passar("a IA não conseguiu responder agora.");
  }
  // Alguém da loja respondeu enquanto a IA pensava? Então a IA não fala nada.
  const agora = await prisma.lojaLead.findUnique({ where: { id: lead.id }, select: { iaAtiva: true } });
  if (!agora?.iaAtiva) return;

  const carro = r.carroId ? carros.find((c) => c.id === r.carroId) : null;
  const salvar = async (texto: string, e: Awaited<ReturnType<typeof enviarPelaLoja>>, midia?: string) =>
    prisma.lojaLeadMensagem.create({ data: { leadId: lead.id, de: "loja", via: "ia", texto, midiaUrl: midia ?? null, midiaTipo: midia ? "imagem" : null, externoId: e.ok && e.id ? `${lead.clientId}:${e.id}` : null } }).catch(() => null);
  const texto = r.resposta.trim().slice(0, 1500);
  if (texto) await salvar(texto, await enviarPelaLoja(lead.clientId, lead.telefone, { texto }));
  if (carro && r.mandarFoto) {
    const legenda = `🚗 *${carro.titulo}*${carro.anoModelo ? ` ${carro.anoModelo}` : ""}${carro.precoCents ? `\n💰 ${reais(carro.precoCents)}` : ""}\n\nTodas as fotos: ${carro.url}`;
    const foto = carro.foto?.startsWith("https://") ? carro.foto : null;
    await salvar(legenda, await enviarPelaLoja(lead.clientId, lead.telefone, foto ? { imagem: foto, legenda } : { texto: legenda }), foto ?? undefined);
  }
  await prisma.lojaLead.update({ where: { id: lead.id }, data: { ultimaMensagemEm: new Date(), naoLidas: 0, ...(carro && !lead.carroInteresse ? { carroInteresse: carro.titulo.slice(0, 150), valorCents: lead.valorCents ?? carro.precoCents } : {}) } });
  if (r.passarProVendedor) await passar(r.motivo || "cliente pronto pra avançar.");
}

/** Rodízio: o próximo vendedor ativo depois do último que recebeu lead. */
export async function proximoVendedor(clientId: string, ultimoId: string | null): Promise<string | null> {
  const vs = await prisma.lojista.findMany({ where: { clientId, ativo: true, papel: "vendedor" }, orderBy: { criadoEm: "asc" }, select: { id: true } });
  if (!vs.length) return null;
  const i = vs.findIndex((v) => v.id === ultimoId);
  return vs[(i + 1) % vs.length].id;
}
