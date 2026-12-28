import "server-only";

import { prisma } from "@/lib/prisma";
import { pedirAAquila, vemDaAquila } from "./aquila";

// REPASSE DE LEAD (Legacy One, liga em Ajustes). O lead caiu pro vendedor A (rodízio, portal, IA passou) e ficou parado
// em "Novo" sem o A assumir nem responder em N minutos → vai pro próximo vendedor (B), que recebe o aviso; e assim por
// diante. Quando todos já tiveram a chance, fica sem vendedor e o dono é avisado. Só conta em horário comercial
// (8h–20h de Brasília) se a loja quiser — lead da madrugada não pula de mão em mão enquanto todo mundo dorme.

const SP = 3 * 3600_000;

export async function rodarRepasse(clientId?: string): Promise<number> {
  const configs = await prisma.lojaConfig.findMany({ where: { repasseMin: { gt: 0 }, ...(clientId ? { clientId } : {}) }, select: { clientId: true, repasseMin: true, repasseHorario: true } });
  const horaSP = new Date(Date.now() - SP).getUTCHours();
  let repassados = 0;
  for (const cfg of configs) {
    if (cfg.repasseHorario && (horaSP < 8 || horaSP >= 20)) continue;
    const limite = new Date(Date.now() - cfg.repasseMin * 60_000);
    const parados = await prisma.lojaLead.findMany({
      where: { clientId: cfg.clientId, etapa: "novo", iaAtiva: false, vendedorId: { not: null }, OR: [{ atribuidoEm: { lt: limite } }, { atribuidoEm: null, criadoEm: { lt: limite } }] },
      select: { id: true, nome: true, vendedorId: true, atribuidoEm: true, criadoEm: true, repassadoDe: true, vendedor: { select: { nome: true } } },
      take: 50,
    });
    if (!parados.length) continue;
    const vendedores = await prisma.lojista.findMany({ where: { clientId: cfg.clientId, ativo: true, papel: "vendedor" }, orderBy: { criadoEm: "asc" }, select: { id: true, nome: true } });
    for (const l of parados) {
      // Respondeu (pelo app) depois de receber? Então não é "parado" — só não mudou a etapa.
      const desde = l.atribuidoEm ?? l.criadoEm;
      const respondeu = await prisma.lojaLeadMensagem.count({ where: { leadId: l.id, de: "loja", via: { not: "ia" }, criadoEm: { gte: desde } } });
      if (respondeu) { await prisma.lojaLead.update({ where: { id: l.id }, data: { etapa: "atendimento" } }); continue; }
      // Lead cadastrado na mão (cliente na loja, sem mensagem dele): não tem o que responder, não repassa.
      if (!(await prisma.lojaLeadMensagem.count({ where: { leadId: l.id, de: "cliente" } }))) continue;
      const ja = new Set([...(Array.isArray(l.repassadoDe) ? (l.repassadoDe as string[]) : []), l.vendedorId!]);
      const i = vendedores.findIndex((v) => v.id === l.vendedorId);
      const ordem = [...vendedores.slice(i + 1), ...vendedores.slice(0, Math.max(0, i))];
      const proximo = ordem.find((v) => !ja.has(v.id));
      const de = l.vendedor?.nome.split(" ")[0] ?? "vendedor";
      if (proximo) {
        await prisma.lojaLead.update({ where: { id: l.id }, data: { vendedorId: proximo.id, atribuidoEm: new Date(), repassadoDe: [...ja] as never, naoLidas: { increment: 1 } } });
        await prisma.lojaLeadMensagem.create({ data: { leadId: l.id, de: "nota", via: "nota", texto: `⏩ Lead passou de ${de} para ${proximo.nome.split(" ")[0]} (${de} não atendeu em ${cfg.repasseMin} min).` } });
        await avisarVendedor(l.id, `${de} não atendeu a tempo`);
      } else {
        await prisma.lojaLead.update({ where: { id: l.id }, data: { vendedorId: null, atribuidoEm: new Date(), repassadoDe: [...ja] as never, naoLidas: { increment: 1 } } });
        await prisma.lojaLeadMensagem.create({ data: { leadId: l.id, de: "nota", via: "nota", texto: `⚠️ Nenhum vendedor atendeu esse lead (passou por ${ja.size}). Ficou sem vendedor — dono, alguém precisa pegar!` } });
      }
      repassados++;
    }
  }
  return repassados;
}

const BASE = () => (process.env.NEXT_PUBLIC_APP_URL?.trim() || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "https://legacy-os-interno.vercel.app")).replace(/\/$/, "");

/**
 * Avisa o vendedor no WhatsApp dele (pelo robô da casa) que um lead caiu pra ele. Ele assume respondendo "1" ali mesmo
 * — ou pelo app (botão Assumir / respondendo o cliente). Só pra lead ainda em "Novo"; sem WhatsApp cadastrado, só o app avisa.
 */
export async function avisarVendedor(leadId: string, motivo?: string): Promise<void> {
  try {
    const l = await prisma.lojaLead.findUnique({ where: { id: leadId }, select: { id: true, nome: true, etapa: true, carroInteresse: true, origem: true, nota: true, vendedor: { select: { nome: true, whatsapp: true, ativo: true } }, mensagens: { where: { de: "cliente" }, orderBy: { criadoEm: "desc" }, take: 1, select: { texto: true } }, client: { select: { lojaConfig: { select: { repasseMin: true } } } } } });
    if (!l || ["vendido", "perdido"].includes(l.etapa) || !l.vendedor?.ativo || !l.vendedor.whatsapp) return;
    let tel = l.vendedor.whatsapp.replace(/\D/g, "");
    if (tel.length === 10 || tel.length === 11) tel = `55${tel}`;
    if (tel.length < 12) return;
    const min = l.client.lojaConfig?.repasseMin ?? 0;
    const texto = [
      `🔔 *Lead novo pra você, ${l.vendedor.nome.split(" ")[0]}!*${motivo ? ` (${motivo})` : ""}`,
      `👤 ${l.nome}${l.nota !== null ? ` · ${l.nota >= 7 ? "🔥" : l.nota >= 4 ? "🌤️" : "🧊"} ${l.nota}/10` : ""}`,
      l.carroInteresse ? `🚗 ${l.carroInteresse}` : null,
      l.mensagens[0] ? `💬 "${l.mensagens[0].texto.replace(/^📥[^\n]*\n?/, "").slice(0, 160)}"` : null,
      "",
      `Responda *1* pra assumir${min ? ` (em ${min} min ele passa pro próximo)` : ""}.`,
      `Ou abra: ${BASE()}/loja/conversas/${l.id}`,
    ].filter((x) => x !== null).join("\n");
    const { enviarTexto } = await import("@/lib/whatsapp/zapi");
    await enviarTexto(tel, texto);
  } catch (e) {
    console.error("[loja avisarVendedor]", e);
  }
}

/** O vendedor respondeu "1" no WhatsApp: assume o lead mais recente que caiu pra ele. Devolve a resposta (ou null). */
export async function assumirPeloWhatsapp(lojistaId: string, texto: string): Promise<string | null> {
  if (!/^\s*(1|assumo|assumir|assumido|pego|eu pego|peguei|meu|é meu|e meu)\s*[!.]*\s*$/i.test(texto)) return null;
  const l = await prisma.lojaLead.findFirst({ where: { vendedorId: lojistaId, etapa: "novo" }, orderBy: [{ atribuidoEm: { sort: "desc", nulls: "last" } }, { criadoEm: "desc" }], select: { id: true, nome: true, telefone: true, clientId: true } });
  if (!l) return "Não tem nenhum lead novo esperando com você agora 👍";
  if (l.telefone && (await vemDaAquila(l.id))) await pedirAAquila(l.clientId, { acao: "pausar", phone: l.telefone });
  await prisma.lojaLead.update({ where: { id: l.id }, data: { etapa: "atendimento", iaAtiva: false } });
  const v = await prisma.lojista.findUnique({ where: { id: lojistaId }, select: { nome: true } });
  await prisma.lojaLeadMensagem.create({ data: { leadId: l.id, de: "nota", via: "nota", autorId: lojistaId, texto: `${v?.nome.split(" ")[0] ?? "Vendedor"} assumiu o atendimento (pelo WhatsApp).` } });
  return `✅ Fechado, *${l.nome}* é seu! Chama agora:\n${BASE()}/loja/conversas/${l.id}${l.telefone ? `\n\nOu direto no WhatsApp: https://wa.me/${l.telefone}` : ""}`;
}
