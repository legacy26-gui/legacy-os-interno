import { NextResponse, after } from "next/server";
import { configDaLoja } from "@/lib/loja/config";
import { atenderComIa, proximoVendedor } from "@/lib/loja/ia-atendente";
import { lerConversa } from "@/lib/loja/leitor";
import { avisarVendedor } from "@/lib/loja/repasse";
import { respostaDeConfirmacao } from "@/lib/loja/visitas";
import { prisma } from "@/lib/prisma";

// ESPELHAMENTO DO WHATSAPP DA LOJA no CRM (Legacy One). A Z-API da loja manda cada mensagem pra cá
// ("Ao receber" e "Ao enviar" apontando pra /api/loja/whatsapp/<segredo>). Mensagem do cliente → lead (cria se não existe,
// pelo telefone) + conversa; mensagem enviada pelo celular da loja (fromMe) → também entra, como da loja.
// Grupo e status são ignorados. Responde sempre 200 rápido (a Z-API não precisa saber de erro nosso).

export const dynamic = "force-dynamic";

interface Corpo {
  phone?: unknown; isGroup?: unknown; fromMe?: unknown; senderName?: unknown; chatName?: unknown; messageId?: unknown; type?: unknown;
  text?: { message?: unknown }; image?: { caption?: unknown; imageUrl?: unknown }; video?: { caption?: unknown; videoUrl?: unknown }; audio?: { audioUrl?: unknown }; document?: { fileName?: unknown; documentUrl?: unknown };
}

export async function POST(req: Request, { params }: { params: Promise<{ segredo: string }> }) {
  const { segredo } = await params;
  const w = segredo && segredo.length >= 16 ? await prisma.lojaWhatsapp.findFirst({ where: { segredo } }) : null;
  if (!w) return NextResponse.json({ ok: false }, { status: 404 });
  let c: Corpo;
  try { c = (await req.json()) as Corpo; } catch { return NextResponse.json({ ok: true }); }
  if (c.isGroup === true || typeof c.phone !== "string" || /@g\.us|status|broadcast/i.test(c.phone)) return NextResponse.json({ ok: true });
  const telefone = c.phone.replace(/\D/g, "");
  if (telefone.length < 10) return NextResponse.json({ ok: true });
  const texto =
    typeof c.text?.message === "string" ? c.text.message
    : typeof c.image?.caption === "string" && c.image.caption ? `📷 ${c.image.caption}` : c.image ? "📷 Foto"
    : typeof c.video?.caption === "string" && c.video.caption ? `🎬 ${c.video.caption}` : c.video ? "🎬 Vídeo"
    : c.audio ? "🎤 Áudio" : c.document ? `📎 ${typeof c.document.fileName === "string" ? c.document.fileName : "Documento"}` : null;
  if (!texto) return NextResponse.json({ ok: true });
  const url = (v: unknown) => (typeof v === "string" && /^https?:\/\//.test(v) ? v : null);
  const midia = url(c.image?.imageUrl) ? { midiaUrl: url(c.image?.imageUrl), midiaTipo: "imagem" } : url(c.audio?.audioUrl) ? { midiaUrl: url(c.audio?.audioUrl), midiaTipo: "audio" } : url(c.video?.videoUrl) ? { midiaUrl: url(c.video?.videoUrl), midiaTipo: "video" } : url(c.document?.documentUrl) ? { midiaUrl: url(c.document?.documentUrl), midiaTipo: "documento" } : {};
  const deLoja = c.fromMe === true;
  const fim = telefone.slice(-8);
  let lead = await prisma.lojaLead.findFirst({ where: { clientId: w.clientId, telefone: { endsWith: fim } }, orderBy: { criadoEm: "desc" } });
  if (!lead) {
    if (deLoja) return NextResponse.json({ ok: true }); // a loja escreveu pra alguém que não é lead: não cria
    const nome = (typeof c.senderName === "string" && c.senderName.trim()) || (typeof c.chatName === "string" && c.chatName.trim()) || `Cliente ${telefone.slice(-4)}`;
    // Lead novo: rodízio entre os vendedores (se ligado) e IA no primeiro atendimento (se ligada).
    const cfg = await configDaLoja(w.clientId);
    const conf = cfg.rodizio ? await prisma.lojaConfig.findUnique({ where: { clientId: w.clientId }, select: { ultimoVendedorId: true } }) : null;
    const vendedorId = cfg.rodizio ? await proximoVendedor(w.clientId, conf?.ultimoVendedorId ?? null) : null;
    if (vendedorId) await prisma.lojaConfig.upsert({ where: { clientId: w.clientId }, create: { clientId: w.clientId, ultimoVendedorId: vendedorId }, update: { ultimoVendedorId: vendedorId } });
    lead = await prisma.lojaLead.create({ data: { clientId: w.clientId, nome: nome.slice(0, 120), telefone, origem: "whatsapp", vendedorId, iaAtiva: cfg.iaAtende, atribuidoEm: vendedorId ? new Date() : null } });
    if (vendedorId && !cfg.iaAtende) { const id = lead.id; after(() => avisarVendedor(id)); }
  }
  // Eco do que o próprio app/IA mandou (a Z-API devolve como "fromMe"): já está guardado, ignora.
  if (deLoja) {
    const limpo = texto.replace(/^\*[^*]+:\*\n/, "");
    const eco = await prisma.lojaLeadMensagem.findFirst({ where: { leadId: lead.id, de: "loja", via: { in: ["whatsapp", "ia"] }, criadoEm: { gte: new Date(Date.now() - 3 * 60_000) }, OR: [{ texto }, { texto: limpo }, ...(c.image ? [{ midiaTipo: "imagem" }] : []), ...(c.audio ? [{ midiaTipo: "audio" }] : [])] }, select: { id: true } });
    if (eco) return NextResponse.json({ ok: true });
  }
  const externoId = typeof c.messageId === "string" ? `${w.clientId}:${c.messageId}` : null;
  try {
    await prisma.lojaLeadMensagem.create({ data: { leadId: lead.id, de: deLoja ? "loja" : "cliente", texto: texto.slice(0, 4000), via: "whatsapp", externoId, ...midia } });
  } catch {
    return NextResponse.json({ ok: true }); // mesma mensagem duas vezes (Z-API reenviou): ignora
  }
  // Alguém da loja respondeu pelo celular: a IA sai da conversa.
  await prisma.lojaLead.update({ where: { id: lead.id }, data: { ultimaMensagemEm: new Date(), ...(deLoja ? { naoLidas: 0, iaAtiva: false, ...(lead.etapa === "novo" ? { etapa: "atendimento" } : {}) } : { naoLidas: { increment: 1 } }) } });
  if (!deLoja && lead.iaAtiva) { const id = lead.id; after(() => atenderComIa(id).catch(() => {})); }
  if (!deLoja) {
    const id = lead.id;
    await respostaDeConfirmacao(id, texto); // "sim, confirmo" depois do pedido de confirmação da visita
    after(() => lerConversa(id).catch(() => false)); // nota do lead + ficha + visita combinada
  }
  await prisma.lojaWhatsapp.update({ where: { clientId: w.clientId }, data: { ultimoEventoEm: new Date() } });
  return NextResponse.json({ ok: true });
}
