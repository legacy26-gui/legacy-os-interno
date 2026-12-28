import "server-only";

import { prisma } from "@/lib/prisma";

// LEGACY ONE → ÁQUILA. A ida (api/loja/aquila/[segredo]) traz as conversas; por aqui o app manda na Áquila: pausar e devolver
// a conversa, falar pelo WhatsApp que ela já usa e ajustar o atendimento. O segredo é o mesmo da ponte da loja.
//
// Precisa de AQUILA_URL na Vercel (o endereço do sistema da Áquila). Sem ela, nada quebra: as ações dizem que não está ligado.

export type RespostaDaAquila<T = object> = ({ ok: true } & T) | { ok: false; erro: string; naoLigada?: boolean };

const NAO_LIGADA = { ok: false as const, erro: "A Áquila ainda não está ligada nesta loja.", naoLigada: true };

type Pedido =
  | { acao: "pausar" | "devolver"; phone: string }
  | { acao: "enviar"; phone: string; texto: string }
  | { acao: "ajustes" }
  | { acao: "ajustar"; ajustes: Partial<AjustesDaAquila> };

export interface AjustesDaAquila {
  active: boolean;
  janelaAtendimentoIa: "sempre" | "dentro" | "fora";
  estiloConciso: boolean;
  visitaSobDemanda: boolean;
  handoffWhenUnknown: boolean;
  followUpEnabled: boolean;
  followUpDelayHours: number;
  followUpMaxAttempts: number;
  visitReminderEnabled: boolean;
  businessHoursStart: string;
  businessHoursEnd: string;
  businessHoursSaturdayStart: string;
  businessHoursSaturdayEnd: string;
}

export async function pedirAAquila<T = object>(clientId: string, pedido: Pedido): Promise<RespostaDaAquila<T>> {
  const base = process.env.AQUILA_URL?.trim().replace(/\/$/, "");
  if (!base) return NAO_LIGADA;
  const w = await prisma.lojaWhatsapp.findUnique({ where: { clientId }, select: { segredo: true } });
  if (!w?.segredo) return NAO_LIGADA;
  try {
    const r = await fetch(`${base}/api/aquila/ponte`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${w.segredo}` },
      body: JSON.stringify(pedido),
      signal: AbortSignal.timeout(12_000),
      cache: "no-store",
    });
    // 401 = a loja existe aqui, mas ninguém colou a ponte na Áquila dela.
    if (r.status === 401) return NAO_LIGADA;
    const j = (await r.json().catch(() => null)) as ({ ok: true } & T) | { ok: false; erro?: string } | null;
    if (!j?.ok) return { ok: false, erro: (j && "erro" in j && j.erro) || "A Áquila não respondeu. Tente de novo." };
    return j;
  } catch (e) {
    console.error("[ponte aquila]", pedido.acao, e instanceof Error ? e.message : e);
    return { ok: false, erro: "A Áquila não respondeu. Tente de novo." };
  }
}

/** Este cliente é atendido pelo WhatsApp da Áquila? (Tem mensagem que veio dela.) */
export async function vemDaAquila(leadId: string): Promise<boolean> {
  return !!(await prisma.lojaLeadMensagem.findFirst({ where: { leadId, externoId: { startsWith: "aquila:" } }, select: { id: true } }));
}
