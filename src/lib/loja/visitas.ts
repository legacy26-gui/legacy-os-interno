import "server-only";

import { prisma } from "@/lib/prisma";
import { enviarPelaLoja } from "./zap";

// AGENDA DE VISITAS — confirmações pelo WhatsApp da loja (liga em Ajustes → "Confirmar visitas"):
//   • véspera (entre 9h e 20h): "posso confirmar sua visita amanhã às 15h?"
//   • ~2h antes: lembrete "te esperamos hoje às 15h!"
//   • o cliente respondeu "sim/confirmo" → visita CONFIRMADA; "não dá/remarcar" → aviso pro vendedor.

const SP = 3 * 3600_000;
const hora = (d: Date) => d.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
const diaSemana = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", day: "2-digit", month: "2-digit" });
const primeiro = (n: string) => (/^cliente/i.test(n) ? "" : ` ${n.split(" ")[0]}`);
const carroCurto = (c: string | null) => (c ? c.split(" ").slice(0, 3).map((w) => w[0] + w.slice(1).toLowerCase()).join(" ") : "o carro");

async function mandar(v: { id: string; clientId: string; leadId: string }, telefone: string, texto: string) {
  const r = await enviarPelaLoja(v.clientId, telefone, { texto });
  await prisma.lojaLeadMensagem.create({ data: { leadId: v.leadId, de: "loja", via: r.ok ? "ia" : "registro", texto, externoId: r.ok && r.id ? `${v.clientId}:${r.id}` : null } }).catch(() => null);
  return r.ok;
}

export async function rodarConfirmacoes(): Promise<{ confirmacoes: number; lembretes: number }> {
  const agora = Date.now();
  const horaSP = new Date(agora - SP).getUTCHours();
  const lojas = (await prisma.lojaConfig.findMany({ where: { confirmarVisitas: true }, select: { clientId: true, client: { select: { companyName: true, nomeNoApp: true } } } }));
  let confirmacoes = 0, lembretes = 0;
  for (const loja of lojas) {
    const nomeLoja = loja.client.nomeNoApp || loja.client.companyName;
    const visitas = await prisma.lojaVisita.findMany({
      where: { clientId: loja.clientId, status: { in: ["agendada", "confirmada"] }, quando: { gt: new Date(agora), lt: new Date(agora + 40 * 3600_000) } },
      include: { lead: { select: { nome: true, telefone: true } } },
    });
    for (const v of visitas) {
      if (!v.lead.telefone) continue;
      const falta = v.quando.getTime() - agora;
      // Lembrete: ~2h antes (até 2h30).
      if (!v.lembreteEm && falta <= 150 * 60_000) {
        if (await mandar(v, v.lead.telefone, `Oi${primeiro(v.lead.nome)}! Passando pra lembrar: te esperamos hoje às *${hora(v.quando)}* aqui na ${nomeLoja} pra ver o ${carroCurto(v.carro)} 🚗 Qualquer coisa me avisa!`)) lembretes++;
        await prisma.lojaVisita.update({ where: { id: v.id }, data: { lembreteEm: new Date() } });
        continue;
      }
      // Confirmação na véspera: visita de amanhã, pedido entre 9h e 20h.
      const amanha = new Date(v.quando.getTime() - SP).toISOString().slice(0, 10) === new Date(agora - SP + 86_400_000).toISOString().slice(0, 10);
      if (v.status === "agendada" && !v.confirmacaoPedidaEm && amanha && horaSP >= 9 && horaSP < 20) {
        if (await mandar(v, v.lead.telefone, `Oi${primeiro(v.lead.nome)}, tudo bem? Confirmando sua visita *amanhã (${diaSemana(v.quando)}) às ${hora(v.quando)}* aqui na ${nomeLoja} pra ver o ${carroCurto(v.carro)}. Posso confirmar? 😊`)) confirmacoes++;
        await prisma.lojaVisita.update({ where: { id: v.id }, data: { confirmacaoPedidaEm: new Date() } });
      }
    }
  }
  return { confirmacoes, lembretes };
}

/** O cliente respondeu ao pedido de confirmação. */
export async function respostaDeConfirmacao(leadId: string, texto: string): Promise<void> {
  const v = await prisma.lojaVisita.findFirst({ where: { leadId, status: "agendada", confirmacaoPedidaEm: { gte: new Date(Date.now() - 30 * 3600_000) } }, orderBy: { quando: "asc" } });
  if (!v) return;
  const t = texto.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  if (/\b(nao|desmarc|cancel|remarc|outro dia|nao vou|nao vai dar|imprevisto)\b/.test(t)) {
    await prisma.lojaLeadMensagem.create({ data: { leadId, de: "nota", via: "nota", texto: "📅 O cliente NÃO confirmou a visita (quer remarcar/cancelar). Chama ele!" } });
    await prisma.lojaLead.update({ where: { id: leadId }, data: { naoLidas: { increment: 1 } } });
  } else if (/^(sim|s|ss|confirm|confirmado|ok|pode|combinado|certo|isso|blz|beleza|fechado|vou sim|estarei|👍)/.test(t) || /\bconfirm/.test(t)) {
    await prisma.lojaVisita.update({ where: { id: v.id }, data: { status: "confirmada" } });
    await prisma.lojaLeadMensagem.create({ data: { leadId, de: "nota", via: "nota", texto: "📅 Cliente CONFIRMOU a visita ✅" } });
  }
}
