"use client";

import { useState, useTransition } from "react";
import { ligarWhatsappDaLoja } from "@/lib/actions/loja";

const campo = "w-full px-3 py-2.5 rounded-xl border border-border bg-background text-base sm:text-sm";

/** Equipe: liga o espelhamento do WhatsApp da loja no CRM do app (gera o endereço do webhook pra colar na Z-API da loja). */
export function WhatsappDaLoja({ clientId, ligado, numero }: { clientId: string; ligado: string | null; numero: string }) {
  const [f, setF] = useState({ numero, zapiInstancia: "", zapiToken: "" });
  const [url, setUrl] = useState<string | null>(ligado ? `${typeof window !== "undefined" ? window.location.origin : ""}${ligado}` : null);
  const [pend, start] = useTransition();
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-dashed border-border p-3">
      <p className="text-sm font-semibold">📱 WhatsApp da loja no CRM (espelhamento)</p>
      <input className={campo} placeholder="Número do WhatsApp da loja" value={f.numero} onChange={(e) => setF({ ...f, numero: e.target.value })} />
      <div className="grid sm:grid-cols-2 gap-2">
        <input className={campo} placeholder="Z-API: ID da instância (pra responder pelo CRM)" value={f.zapiInstancia} onChange={(e) => setF({ ...f, zapiInstancia: e.target.value })} />
        <input className={campo} type="password" placeholder="Z-API: token da instância" value={f.zapiToken} onChange={(e) => setF({ ...f, zapiToken: e.target.value })} />
      </div>
      <button disabled={pend} onClick={() => start(async () => { const r = await ligarWhatsappDaLoja(clientId, f); if (r.ok) setUrl(`${window.location.origin}${r.caminho}`); setF({ ...f, zapiToken: "" }); })} className="self-start px-4 py-2 rounded-xl bg-accent text-accent-foreground text-sm font-semibold disabled:opacity-50">{ligado ? "Atualizar" : "Ligar espelhamento"}</button>
      {url && <p className="text-xs break-all rounded-xl bg-surface-muted p-2.5">Na Z-API da loja, em <b>Webhooks</b>, cole este endereço em <b>“Ao receber”</b> e <b>“Ao enviar”</b>:<br /><code className="text-accent-texto">{url}</code></p>}
      {url && <p className="text-xs break-all rounded-xl bg-surface-muted p-2.5">🤖 <b>Loja com a Áquila?</b> Na Áquila, em <b>Configurações → Ponte com o Legacy One</b>, cole:<br /><code className="text-accent-texto">{url.replace("/api/loja/whatsapp/", "/api/loja/aquila/")}</code><br />Aí toda conversa da Áquila aparece no app da loja (e o webhook da Z-API continua apontando pra Áquila).</p>}
      {url && <p className="text-xs break-all rounded-xl bg-surface-muted p-2.5">📥 <b>Leads dos portais</b> (Webmotors, OLX, Mobiauto, iCarros, site, Revenda Mais…): no integrador/portal, configure o envio de leads (webhook) para:<br /><code className="text-accent-texto">{url.replace("/api/loja/whatsapp/", "/api/loja/leads/")}?origem=webmotors</code><br />Troque <code>webmotors</code> pelo portal (olx, mobiauto, icarros, socarrao, napista, site).</p>}
    </div>
  );
}
