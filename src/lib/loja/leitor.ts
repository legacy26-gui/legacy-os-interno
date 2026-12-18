import "server-only";

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { gerarJson } from "@/lib/ai/client";

// LEITOR DA CONVERSA (Legacy One). Uma chamada barata de IA que, a partir do que o cliente falou:
//   • dá a NOTA DO LEAD (0–10: chance de comprar),
//   • preenche a FICHA DO CLIENTE sozinha (CPF, nascimento, e-mail, cidade, pagamento, entrada, troca…),
//   • percebe VISITA MARCADA ("passo aí sábado às 10h") e põe na agenda.
// Roda sozinho quando o cliente escreve (no máximo a cada 5 min por lead) e no botão "atualizar".

export type Ficha = { cpf?: string; nascimento?: string; email?: string; cidade?: string; pagamento?: string; entradaReais?: number; troca?: string; trocaAno?: string; trocaKm?: string; cnh?: boolean; renda?: string; paraQuem?: string; observacoes?: string };
const CAMPOS: (keyof Ficha)[] = ["cpf", "nascimento", "email", "cidade", "pagamento", "entradaReais", "troca", "trocaAno", "trocaKm", "cnh", "renda", "paraQuem", "observacoes"];

const Leitura = z.object({
  nota: z.number().min(0).max(10),
  motivo: z.string(),
  ficha: z.object({
    cpf: z.string().nullable(), nascimento: z.string().nullable(), email: z.string().nullable(), cidade: z.string().nullable(),
    pagamento: z.string().nullable(), entradaReais: z.number().nullable(), troca: z.string().nullable(), trocaAno: z.string().nullable(), trocaKm: z.string().nullable(),
    cnh: z.boolean().nullable(), renda: z.string().nullable(), paraQuem: z.string().nullable(), observacoes: z.string().nullable(),
  }),
  visita: z.object({ dia: z.string(), hora: z.string().nullable() }).nullable(),
});

/** Junta a ficha nova com a antiga: o que a IA não achou agora não apaga o que já tinha. */
export function juntarFicha(antiga: unknown, nova: Partial<Record<keyof Ficha, unknown>>): Ficha {
  const a = (antiga && typeof antiga === "object" ? antiga : {}) as Ficha;
  const r: Ficha = { ...a };
  for (const k of CAMPOS) {
    const v = nova[k];
    if (v === null || v === undefined || v === "") continue;
    (r as Record<string, unknown>)[k] = typeof v === "string" ? v.trim().slice(0, 200) : v;
  }
  return r;
}

/** Marca (ou remarca) a visita do lead. Uma visita em aberto por lead: se já tem, muda a data. */
export async function marcarVisita(p: { clientId: string; leadId: string; quando: Date; origem: string; vendedorId?: string | null; carro?: string | null; obs?: string | null }) {
  if (Number.isNaN(p.quando.getTime())) return null;
  const aberta = await prisma.lojaVisita.findFirst({ where: { leadId: p.leadId, status: { in: ["agendada", "confirmada"] } } });
  if (aberta) {
    if (Math.abs(aberta.quando.getTime() - p.quando.getTime()) < 60_000) return aberta;
    return prisma.lojaVisita.update({ where: { id: aberta.id }, data: { quando: p.quando, status: "agendada", confirmacaoPedidaEm: null, lembreteEm: null } });
  }
  const v = await prisma.lojaVisita.create({ data: { clientId: p.clientId, leadId: p.leadId, quando: p.quando, origem: p.origem, vendedorId: p.vendedorId ?? null, carro: p.carro ?? null, obs: p.obs ?? null } });
  const lead = await prisma.lojaLead.findUnique({ where: { id: p.leadId }, select: { etapa: true } });
  if (lead && ["novo", "atendimento"].includes(lead.etapa)) await prisma.lojaLead.update({ where: { id: p.leadId }, data: { etapa: "visita" } });
  return v;
}

/** "2026-12-20" + "15:30" (horário de Brasília) → Date. */
export function quandoDe(dia: string, hora: string | null | undefined): Date {
  const h = /^(\d{1,2})(?::|h)?(\d{2})?/.exec(String(hora ?? "").trim());
  const hh = h ? String(Math.min(23, Number(h[1]))).padStart(2, "0") : "10";
  const mm = h?.[2] ?? "00";
  return new Date(`${dia.slice(0, 10)}T${hh}:${mm}:00-03:00`);
}

export async function lerConversa(leadId: string, forcar = false): Promise<boolean> {
  const lead = await prisma.lojaLead.findUnique({ where: { id: leadId }, include: { mensagens: { orderBy: { criadoEm: "desc" }, take: 40 }, client: { select: { companyName: true } } } });
  if (!lead) return false;
  if (!forcar && lead.lidoPelaIaEm && Date.now() - lead.lidoPelaIaEm.getTime() < 5 * 60_000) return false;
  const msgs = [...lead.mensagens].reverse().filter((m) => m.de !== "nota");
  if (!msgs.some((m) => m.de === "cliente")) return false;
  await prisma.lojaLead.update({ where: { id: lead.id }, data: { lidoPelaIaEm: new Date() } });
  const hoje = new Date(Date.now() - 3 * 3600_000);
  const conversa = msgs.map((m) => `[${new Date(m.criadoEm.getTime() - 3 * 3600_000).toISOString().slice(0, 16).replace("T", " ")}] ${m.de === "cliente" ? "CLIENTE" : "LOJA"}: ${m.texto.replace(/^\*[^*]+:\*\n/, "")}`).join("\n");
  let r: z.infer<typeof Leitura>;
  try {
    r = (await gerarJson({
      system: `Você lê a conversa de WhatsApp entre uma loja de carros e um cliente e devolve dados objetivos. Hoje é ${hoje.toISOString().slice(0, 10)} (${["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"][hoje.getUTCDay()]}).
nota (0–10) = chance REAL de esse cliente comprar, pelo que ele falou: 0–2 frio (só curioso, sumiu, sem condição), 3–4 morno, 5–6 interessado, 7–8 quente (pediu simulação/passou dados/quer visitar/tem entrada ou troca), 9–10 pronto pra fechar. motivo: 1 frase.
ficha: só o que o CLIENTE informou de fato (null se não falou). pagamento: "à vista" | "financiado" | "consórcio" | "troca + financiado"… entradaReais em número. troca = modelo do carro dele.
visita: SÓ se ficou combinado dia pra ele vir na loja (dia AAAA-MM-DD, hora HH:MM ou null). "amanhã", "sábado" → converta pra data. Sem combinado claro → null.`,
      user: conversa.slice(-12000), schema: Leitura, maxTokens: 700, funcao: "loja-leitor", nivel: "simples",
    })).dados;
  } catch {
    return false;
  }
  const ficha = juntarFicha(lead.ficha, r.ficha);
  await prisma.lojaLead.update({ where: { id: lead.id }, data: { nota: Math.round(r.nota), notaMotivo: r.motivo.slice(0, 300), ficha: ficha as never } });
  if (r.visita && /^\d{4}-\d{2}-\d{2}/.test(r.visita.dia)) {
    const quando = quandoDe(r.visita.dia, r.visita.hora);
    if (quando.getTime() > Date.now() - 3600_000) await marcarVisita({ clientId: lead.clientId, leadId: lead.id, quando, origem: "ia", vendedorId: lead.vendedorId, carro: lead.carroInteresse });
  }
  return true;
}
