import { NextResponse, after } from "next/server";
import { lerConversa } from "@/lib/loja/leitor";
import { avisarVendedor } from "@/lib/loja/repasse";
import { prisma } from "@/lib/prisma";
import { ORIGENS } from "@/lib/loja/crm";
import { configDaLoja } from "@/lib/loja/config";
import { proximoVendedor } from "@/lib/loja/ia-atendente";

// ENTRADA DE LEADS DOS PORTAIS (Webmotors, OLX, Mobiauto, iCarros, SóCarrão, NaPista, site, integradores tipo Revenda Mais).
// POST /api/loja/leads/<segredo>?origem=webmotors com JSON { nome, telefone, email, mensagem, carro, valor }. Aceita os
// nomes de campo mais comuns dos portais/integradores (name/phone/vehicle/message…). Lead repetido (mesmo telefone)
// não duplica: vira mensagem no lead que já existe. Cai em "Novos" e no rodízio, com aviso pro vendedor.

export const dynamic = "force-dynamic";

const pega = (o: Record<string, unknown>, ...ks: string[]) => { for (const k of ks) { const v = o[k]; if (typeof v === "string" && v.trim()) return v.trim(); if (typeof v === "number") return String(v); } return ""; };

export async function POST(req: Request, { params }: { params: Promise<{ segredo: string }> }) {
  const { segredo } = await params;
  const w = segredo && segredo.length >= 16 ? await prisma.lojaWhatsapp.findFirst({ where: { segredo } }) : null;
  if (!w) return NextResponse.json({ ok: false }, { status: 404 });
  let o: Record<string, unknown> = {};
  try {
    const tipo = req.headers.get("content-type") ?? "";
    o = tipo.includes("json") ? ((await req.json()) as Record<string, unknown>) : Object.fromEntries((await req.formData()).entries()) as Record<string, unknown>;
    if (o.lead && typeof o.lead === "object") o = { ...o, ...(o.lead as Record<string, unknown>) };
    if (o.cliente && typeof o.cliente === "object") o = { ...o, ...(o.cliente as Record<string, unknown>) };
  } catch { return NextResponse.json({ ok: false, erro: "corpo inválido" }, { status: 400 }); }
  const url = new URL(req.url);
  const origemPedida = (url.searchParams.get("origem") || pega(o, "origem", "source", "portal")).toLowerCase().replace(/[^a-z]/g, "");
  const origem = ORIGENS[origemPedida] ? origemPedida : "site";
  const nome = pega(o, "nome", "name", "cliente_nome", "customerName").slice(0, 120) || "Cliente do portal";
  let telefone = pega(o, "telefone", "phone", "celular", "whatsapp", "fone", "mobile").replace(/\D/g, "");
  if (telefone.length === 10 || telefone.length === 11) telefone = `55${telefone}`;
  const email = pega(o, "email", "e-mail", "mail").slice(0, 120);
  const carro = pega(o, "carro", "veiculo", "vehicle", "anuncio", "ad_title", "modelo").slice(0, 150);
  const mensagem = pega(o, "mensagem", "message", "obs", "comentario", "texto").slice(0, 2000);
  const valor = Math.round(Number(pega(o, "valor", "preco", "price").replace(/[^\d,.]/g, "").replace(/\.(?=\d{3})/g, "").replace(",", ".")) * 100) || null;
  if (telefone.length < 12 && !email) return NextResponse.json({ ok: false, erro: "sem telefone nem e-mail" }, { status: 422 });

  let lead = telefone.length >= 12 ? await prisma.lojaLead.findFirst({ where: { clientId: w.clientId, telefone: { endsWith: telefone.slice(-8) } }, orderBy: { criadoEm: "desc" } }) : null;
  const novo = !lead;
  if (!lead) {
    const cfg = await configDaLoja(w.clientId);
    const conf = cfg.rodizio ? await prisma.lojaConfig.findUnique({ where: { clientId: w.clientId }, select: { ultimoVendedorId: true } }) : null;
    const vendedorId = cfg.rodizio ? await proximoVendedor(w.clientId, conf?.ultimoVendedorId ?? null) : null;
    if (vendedorId) await prisma.lojaConfig.upsert({ where: { clientId: w.clientId }, create: { clientId: w.clientId, ultimoVendedorId: vendedorId }, update: { ultimoVendedorId: vendedorId } });
    lead = await prisma.lojaLead.create({ data: { clientId: w.clientId, nome, telefone: telefone || null, origem, carroInteresse: carro || null, valorCents: valor, vendedorId, atribuidoEm: vendedorId ? new Date() : null } });
  }
  const texto = [`📥 Lead ${ORIGENS[origem]}${carro ? ` — ${carro}` : ""}`, mensagem && `"${mensagem}"`, email && `✉️ ${email}`].filter(Boolean).join("\n");
  await prisma.lojaLeadMensagem.create({ data: { leadId: lead.id, de: "cliente", via: "portal", texto } });
  await prisma.lojaLead.update({ where: { id: lead.id }, data: { ultimaMensagemEm: new Date(), naoLidas: { increment: 1 }, ...(!novo && ["perdido"].includes(lead.etapa) ? { etapa: "novo" } : {}) } });
  const id = lead.id;
  if (mensagem) after(() => lerConversa(id).catch(() => false));
  if (novo && lead.vendedorId) after(() => avisarVendedor(id, `lead do ${ORIGENS[origem]}`));
  return NextResponse.json({ ok: true, id: lead.id, novo });
}
