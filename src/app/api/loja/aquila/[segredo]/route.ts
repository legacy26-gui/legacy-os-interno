import { NextResponse, after } from "next/server";
import { avisarVendedor } from "@/lib/loja/repasse";
import { prisma } from "@/lib/prisma";
import { configDaLoja } from "@/lib/loja/config";
import { proximoVendedor } from "@/lib/loja/ia-atendente";
import { juntarFicha, marcarVisita, quandoDe } from "@/lib/loja/leitor";

// PONTE ÁQUILA → LEGACY ONE. A Áquila (nossa IA de atendimento, que já roda no WhatsApp das lojas) manda cada conversa
// pra cá depois de salvar. Aqui ela vira lead + mensagens no CRM / Conversas da loja: o que a Áquila respondeu aparece como
// da Áquila; quando ela qualifica/agenda, o vendedor recebe o aviso no app. Mesmo segredo do espelhamento do WhatsApp.

export const dynamic = "force-dynamic";

type Msg = { id?: unknown; role?: unknown; texto?: unknown; em?: unknown; imagem?: unknown; audio?: unknown; zapi?: unknown };
type Corpo = { pausada?: unknown; visita?: { dia?: unknown; hora?: unknown } | null; dados?: Record<string, unknown> | null; id?: unknown; phone?: unknown; name?: unknown; status?: unknown; score?: unknown; scoreReason?: unknown; carro?: unknown; orcamento?: unknown; origem?: unknown; mensagens?: unknown };
const str = (v: unknown, max = 4000) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const url = (v: unknown) => (typeof v === "string" && /^https?:\/\//.test(v) ? v : null);
// qualificado/passado NÃO muda a etapa: o lead fica em "Novo" até o vendedor assumir (aí conta o repasse).
const ETAPA_DO_STATUS: Record<string, string> = { scheduled: "visita", converted: "vendido", lost: "perdido" };
const AVISO_DO_STATUS: Record<string, string> = { qualified: "Áquila qualificou o lead — hora do vendedor assumir.", scheduled: "Áquila agendou uma visita.", in_contact: "Áquila passou o lead pro vendedor." };

export async function POST(req: Request, { params }: { params: Promise<{ segredo: string }> }) {
  const { segredo } = await params;
  const w = segredo && segredo.length >= 16 ? await prisma.lojaWhatsapp.findFirst({ where: { segredo } }) : null;
  if (!w) return NextResponse.json({ ok: false }, { status: 404 });
  let c: Corpo;
  try { c = (await req.json()) as Corpo; } catch { return NextResponse.json({ ok: false }, { status: 400 }); }
  const telefone = str(c.phone, 40).replace(/\D/g, "");
  if (telefone.length < 10) return NextResponse.json({ ok: true });
  const status = str(c.status, 30);
  const carro = str(c.carro, 150) || null;
  const orcamento = typeof c.orcamento === "number" && c.orcamento > 0 ? Math.round(c.orcamento * 100) : null;

  let lead = await prisma.lojaLead.findFirst({ where: { clientId: w.clientId, telefone: { endsWith: telefone.slice(-8) } }, orderBy: { criadoEm: "desc" } });
  if (!lead) {
    const cfg = await configDaLoja(w.clientId);
    const conf = cfg.rodizio ? await prisma.lojaConfig.findUnique({ where: { clientId: w.clientId }, select: { ultimoVendedorId: true } }) : null;
    const vendedorId = cfg.rodizio ? await proximoVendedor(w.clientId, conf?.ultimoVendedorId ?? null) : null;
    if (vendedorId) await prisma.lojaConfig.upsert({ where: { clientId: w.clientId }, create: { clientId: w.clientId, ultimoVendedorId: vendedorId }, update: { ultimoVendedorId: vendedorId } });
    const origem = str(c.origem, 30);
    lead = await prisma.lojaLead.create({ data: { clientId: w.clientId, nome: str(c.name, 120) || `Cliente ${telefone.slice(-4)}`, telefone, origem: ["whatsapp", "trafego", "site", "webmotors", "olx", "mobiauto", "icarros"].includes(origem) ? origem : "whatsapp", carroInteresse: carro, valorCents: orcamento, vendedorId, iaAtiva: !AVISO_DO_STATUS[status] && c.pausada !== true } });
  }

  // Mensagens novas (cada uma uma vez só, pelo id da Áquila).
  const msgs = (Array.isArray(c.mensagens) ? (c.mensagens as Msg[]) : []).slice(-40);
  const ids = msgs.map((m) => `aquila:${str(m.id, 80)}`).filter((x) => x.length > 7);
  const jaTem = new Set((await prisma.lojaLeadMensagem.findMany({ where: { externoId: { in: ids } }, select: { externoId: true } })).map((m) => m.externoId));
  // O vendedor respondeu pelo Legacy One: a mensagem já está guardada aqui, com o nome dele. O WhatsApp avisa a Áquila, a Áquila
  // manda de volta, e sem isto a mesma fala apareceria duas vezes. Primeiro pelo id do WhatsApp; se ele mudou, pelo texto.
  const limpar = (t: string) => t.replace(/^\*[^*]+:\*\n/, "").trim();
  const minhas = msgs.some((m) => str(m.role, 20) === "agent")
    ? await prisma.lojaLeadMensagem.findMany({ where: { leadId: lead.id, de: "loja", autorId: { not: null }, criadoEm: { gte: new Date(Date.now() - 2 * 86_400_000) } }, select: { externoId: true, texto: true, criadoEm: true } })
    : [];
  const jaEstaAqui = (zapi: string, texto: string, em: Date) =>
    minhas.some((x) => (zapi && x.externoId === `${w.clientId}:${zapi}`) || (limpar(x.texto) === limpar(texto) && Math.abs(x.criadoEm.getTime() - em.getTime()) < 3 * 60_000));
  let doCliente = 0, ultima: Date | null = null;
  for (const m of msgs) {
    const externoId = `aquila:${str(m.id, 80)}`;
    if (externoId.length <= 7 || jaTem.has(externoId)) continue;
    const role = str(m.role, 20);
    const imagem = url(m.imagem), audio = url(m.audio);
    const texto = str(m.texto) || (imagem ? "📷 Foto" : audio ? "🎤 Áudio" : "");
    if (!texto) continue;
    const em = typeof m.em === "string" && !Number.isNaN(Date.parse(m.em)) ? new Date(m.em) : new Date();
    if (role === "agent" && jaEstaAqui(str(m.zapi, 120), texto, em)) continue;
    try {
      await prisma.lojaLeadMensagem.create({ data: { leadId: lead.id, de: role === "user" ? "cliente" : "loja", via: role === "assistant" ? "ia" : "whatsapp", texto, externoId, criadoEm: em, midiaUrl: imagem ?? audio, midiaTipo: imagem ? "imagem" : audio ? "audio" : null } });
    } catch { continue; }
    if (role === "user") doCliente++;
    if (!ultima || em > ultima) ultima = em;
  }

  // Status da Áquila → etapa do funil (só avança, nunca volta) + aviso pro vendedor.
  const ordem = ["novo", "atendimento", "visita", "proposta", "vendido"];
  const nova = ETAPA_DO_STATUS[status];
  const avanca = !!nova && (nova === "perdido" ? lead.etapa !== "vendido" && lead.etapa !== "perdido" : ordem.indexOf(nova) > ordem.indexOf(lead.etapa) && ordem.includes(lead.etapa));
  // O aviso sai uma vez por conversa: se devolverem o cliente pra Áquila, o status antigo não pode "passar o lead" de novo.
  const alguemRespondeu = msgs.some((m) => str(m.role, 20) === "agent");
  // "Em contato" porque um vendedor escreveu não é a Áquila passando o lead: ele já está lá.
  const passou = !!AVISO_DO_STATUS[status] && !(status === "in_contact" && alguemRespondeu) && lead.iaAtiva && !(await prisma.lojaLeadMensagem.findFirst({ where: { leadId: lead.id, de: "nota", texto: { startsWith: AVISO_DO_STATUS[status] } }, select: { id: true } }));
  // Quem está atendendo agora: a própria Áquila conta. (Versão antiga dela não manda `pausada`; aí vale só o "passou".)
  const iaAtiva = passou || c.pausada === true ? false : c.pausada === false && status === "active" ? true : lead.iaAtiva;
  if (passou) {
    const motivo = str(c.scoreReason, 300);
    await prisma.lojaLeadMensagem.create({ data: { leadId: lead.id, de: "nota", via: "nota", texto: `${AVISO_DO_STATUS[status]}${motivo ? ` ${motivo}` : ""}` } });
  }
  await prisma.lojaLead.update({
    where: { id: lead.id },
    data: {
      ...(ultima ? { ultimaMensagemEm: ultima } : {}),
      ...(doCliente || passou ? { naoLidas: { increment: Math.max(1, doCliente) } } : {}),
      ...(avanca ? { etapa: nova } : {}),
      // A Áquila passou o lead (qualificou/agendou/passou pro vendedor): a IA sai e o repasse começa a contar.
      ...(passou ? { atribuidoEm: new Date() } : {}),
      iaAtiva,
      ...(carro && !lead.carroInteresse ? { carroInteresse: carro } : {}),
      ...(orcamento && !lead.valorCents ? { valorCents: orcamento } : {}),
    },
  });
  // Ficha que a Áquila já colheu + nota dela como nota do lead.
  const d = c.dados && typeof c.dados === "object" ? c.dados : {};
  await prisma.lojaLead.update({ where: { id: lead.id }, data: {
    ficha: juntarFicha(lead.ficha, { cpf: d.cpf, email: d.email, cidade: d.cidade, pagamento: d.pagamento, entradaReais: typeof d.entrada === "number" ? d.entrada : undefined, troca: d.troca, nascimento: d.nascimento, cnh: typeof d.cnh === "boolean" ? d.cnh : undefined }) as never,
    ...(typeof c.score === "number" ? { nota: Math.max(0, Math.min(10, Math.round(c.score))), notaMotivo: str(c.scoreReason, 300) || null } : {}),
  } });
  // Visita que a Áquila agendou → agenda do app.
  const dia = typeof c.visita?.dia === "string" && /^\d{4}-\d{2}-\d{2}/.test(c.visita.dia) ? c.visita.dia : null;
  if (dia) {
    const quando = quandoDe(dia, typeof c.visita?.hora === "string" ? c.visita.hora : null);
    if (quando.getTime() > Date.now() - 3600_000) await marcarVisita({ clientId: w.clientId, leadId: lead.id, quando, origem: "aquila", vendedorId: lead.vendedorId, carro: carro ?? lead.carroInteresse });
  }
  if (passou && lead.vendedorId) { const id = lead.id; after(() => avisarVendedor(id, "a Áquila passou o lead")); }
  await prisma.lojaWhatsapp.update({ where: { clientId: w.clientId }, data: { ultimoEventoEm: new Date() } });
  return NextResponse.json({ ok: true });
}
