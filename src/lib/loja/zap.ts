import "server-only";

import { prisma } from "@/lib/prisma";

// Envio pelo WhatsApp DA LOJA (a instância Z-API dela, configurada na Ficha 360°). Texto, foto (data URL/URL) e áudio
// (data URL). Sem instância ligada, devolve ok:false — quem chama guarda a mensagem como registro.

export type Envio = { texto: string } | { imagem: string; legenda?: string } | { audio: string };

export async function enviarPelaLoja(clientId: string, telefone: string, e: Envio): Promise<{ ok: true; id: string | null } | { ok: false; erro: string }> {
  const w = await prisma.lojaWhatsapp.findUnique({ where: { clientId } });
  const ct = process.env.ZAPI_CLIENT_TOKEN?.trim();
  if (!w?.zapiInstancia || !w.zapiToken || !ct) return { ok: false, erro: "WhatsApp da loja não está ligado pra envio" };
  const base = process.env.ZAPI_BASE_URL?.trim() || "https://api.z-api.io";
  const [caminho, corpo] =
    "texto" in e ? ["send-text", { phone: telefone, message: e.texto }]
    : "imagem" in e ? ["send-image", { phone: telefone, image: e.imagem, caption: e.legenda ?? "" }]
    : ["send-audio", { phone: telefone, audio: e.audio }];
  try {
    const r = await fetch(`${base}/instances/${w.zapiInstancia}/token/${w.zapiToken}/${caminho}`, { method: "POST", headers: { "Content-Type": "application/json", "Client-Token": ct }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(30_000) });
    if (!r.ok) return { ok: false, erro: `WhatsApp recusou (${r.status})` };
    const j = (await r.json().catch(() => ({}))) as { messageId?: string; zaapId?: string };
    return { ok: true, id: j.messageId ?? j.zaapId ?? null };
  } catch {
    return { ok: false, erro: "WhatsApp não respondeu" };
  }
}
