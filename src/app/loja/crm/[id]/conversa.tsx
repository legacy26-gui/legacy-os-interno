"use client";

import { useState, useTransition } from "react";
import { Loader2, Send, Sparkles, StickyNote } from "lucide-react";
import { analisarAtendimento, atualizarLead, moverLead, responderLead } from "@/lib/actions/loja";
import type { Etapa } from "@/lib/loja/crm";

type Msg = { id: string; de: string; texto: string; via: string; hora: string };
type Analise = { nota: number; resumo: string; acertos: string[]; erros: string[]; frases?: { trecho: string; problema: string; melhor: string }[]; proximoPasso: string; mensagemSugerida: string } | null;
const campo = "w-full px-3 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-yellow-400";

export function TelaDoLead(p: { id: string; telefone: string | null; etapa: string; carro: string; valor: string; prox: string; msgs: Msg[]; analise: Analise; vendedores: { id: string; nome: string }[] | null; vendedorId: string | null; etapas: Etapa[] }) {
  const ETAPAS = p.etapas;
  const [texto, setTexto] = useState("");
  const [nota, setNota] = useState(false);
  const [etapa, setEtapa] = useState(p.etapa);
  const [aviso, setAviso] = useState<string | null>(null);
  const [pend, start] = useTransition();
  const [analisando, startIa] = useTransition();
  const [f, setF] = useState({ carro: p.carro, valor: p.valor, prox: p.prox, vendedorId: p.vendedorId ?? "" });
  const enviar = () => start(async () => {
    const r = await responderLead(p.id, texto, nota);
    if (!r.ok) return setAviso(r.erro);
    setTexto("");
    setAviso(r.via === "whatsapp" ? null : nota ? null : r.erro ? `${r.erro}: ficou registrado aqui.` : "WhatsApp da loja não está ligado pra envio: a mensagem ficou registrada aqui. Use “Abrir no WhatsApp”.");
  });
  return (
    <div className="grid lg:grid-cols-[minmax(0,1fr)_360px] gap-5 items-start">
      {/* Conversa espelhada */}
      <section className="rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 flex flex-col h-[70vh] lg:h-[calc(100dvh-180px)]">
        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-2 bg-[#efeae2] dark:bg-zinc-950">
          {p.msgs.length === 0 && <p className="m-auto text-sm text-zinc-500 text-center max-w-xs">Nenhuma mensagem ainda. Quando o WhatsApp da loja estiver espelhado, a conversa aparece aqui sozinha.</p>}
          {p.msgs.map((m) => m.de === "nota" ? (
            <div key={m.id} className="self-center max-w-[85%] rounded-xl bg-yellow-100 dark:bg-yellow-400/15 border border-yellow-300 px-3 py-2 text-xs"><b>Nota interna:</b> {m.texto} <span className="text-zinc-500 ml-1">{m.hora}</span></div>
          ) : (
            <div key={m.id} className={`max-w-[80%] rounded-xl px-3 py-2 text-sm shadow-sm whitespace-pre-wrap ${m.de === "cliente" ? "self-start bg-white dark:bg-zinc-800" : "self-end bg-[#d9fdd3] dark:bg-emerald-900/60"}`}>
              {m.texto}
              <span className="block text-right text-[10px] text-zinc-500 mt-0.5">{m.hora}{m.de !== "cliente" && m.via !== "whatsapp" ? " · só registro" : ""}</span>
            </div>
          ))}
        </div>
        <div className="p-3 bg-white dark:bg-zinc-900 border-t border-zinc-200 dark:border-zinc-800 flex flex-col gap-2">
          {aviso && <p className="text-xs text-amber-700 dark:text-amber-400">{aviso}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => setNota(!nota)} title="Nota interna" className={`px-3 rounded-xl border ${nota ? "bg-yellow-400 border-yellow-400 text-black" : "border-zinc-300 dark:border-zinc-700"}`}><StickyNote size={16} /></button>
            <input className={campo} value={texto} onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && texto.trim()) enviar(); }} placeholder={nota ? "Nota interna (o cliente não vê)…" : "Escreva a resposta…"} />
            <button disabled={pend || !texto.trim()} onClick={enviar} className="px-4 rounded-xl bg-yellow-400 text-[#090B0D] disabled:opacity-40">{pend ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}</button>
          </div>
          {p.telefone && <a href={`https://wa.me/${p.telefone.startsWith("55") ? p.telefone : `55${p.telefone}`}${texto ? `?text=${encodeURIComponent(texto)}` : ""}`} target="_blank" rel="noreferrer" className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">Abrir no WhatsApp ↗</a>}
        </div>
      </section>

      <aside className="flex flex-col gap-4">
        <section className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4 flex flex-col gap-3">
          <p className="text-xs font-semibold uppercase tracking-widest text-zinc-400">Etapa</p>
          <div className="grid grid-cols-2 gap-1.5">
            {ETAPAS.map((e) => <button key={e.id} onClick={() => { setEtapa(e.id); start(async () => { await moverLead(p.id, e.id, e.id === "perdido" ? "Não informado" : null); }); }} className={`text-xs font-medium py-2 rounded-lg border ${etapa === e.id ? "border-yellow-400 text-yellow-500 dark:text-yellow-400 bg-yellow-400/5" : "border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white"}`}>{e.nome}</button>)}
          </div>
          <label className="text-xs font-semibold text-zinc-500 flex flex-col gap-1">Carro de interesse<input className={campo} value={f.carro} onChange={(e) => setF({ ...f, carro: e.target.value })} /></label>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs font-semibold text-zinc-500 flex flex-col gap-1">Valor (R$)<input className={campo} inputMode="decimal" value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} /></label>
            <label className="text-xs font-semibold text-zinc-500 flex flex-col gap-1">Próximo contato<input className={campo} type="datetime-local" value={f.prox} onChange={(e) => setF({ ...f, prox: e.target.value })} /></label>
          </div>
          {p.vendedores && (
            <label className="text-xs font-semibold text-zinc-500 flex flex-col gap-1">Vendedor
              <select className={campo} value={f.vendedorId} onChange={(e) => setF({ ...f, vendedorId: e.target.value })}><option value="">Sem vendedor</option>{p.vendedores.map((v) => <option key={v.id} value={v.id}>{v.nome}</option>)}</select>
            </label>
          )}
          <button disabled={pend} onClick={() => start(async () => { await atualizarLead(p.id, { carroInteresse: f.carro, valorCents: Math.round(Number(f.valor.replace(/\./g, "").replace(",", ".")) * 100) || null, proximoContato: f.prox ? new Date(f.prox).toISOString() : null, ...(p.vendedores ? { vendedorId: f.vendedorId || null } : {}) }); setAviso("Salvo"); })} className="py-2.5 rounded-xl bg-zinc-900 text-white dark:bg-white dark:text-[#090B0D] font-medium text-sm">Salvar</button>
          <a href={`/loja/simulacao?lead=${p.id}`} className="py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 hover:border-yellow-400 font-medium text-sm text-center">Simular financiamento</a>
        </section>

        <section className="rounded-2xl bg-white dark:bg-[#111419] border border-zinc-200 dark:border-zinc-800 p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between"><p className="lo-rotulo text-zinc-500">Análise do atendimento</p>
            <button disabled={analisando} onClick={() => startIa(async () => { const r = await analisarAtendimento(p.id); if (!r.ok) setAviso(r.erro); })} className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 hover:border-yellow-400 hover:text-yellow-500 disabled:opacity-50">{analisando ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />} {p.analise ? "Analisar de novo" : "Analisar"}</button>
          </div>
          {!p.analise ? <p className="text-sm text-zinc-700 dark:text-white/60">A Áquila lê a conversa e diz o que foi bem, o que faltou e qual o próximo passo.</p> : (
            <>
              <p className="text-3xl font-semibold text-yellow-700 dark:text-yellow-400">{p.analise.nota}<span className="text-base text-zinc-500 dark:text-white/40">/10</span></p>
              <p className="text-sm text-zinc-700 dark:text-white/80">{p.analise.resumo}</p>
              {p.analise.acertos.length > 0 && <div className="text-sm"><p className="lo-rotulo text-emerald-500 mb-1">Mandou bem</p>{p.analise.acertos.map((x) => <p key={x} className="text-zinc-600 dark:text-zinc-300">• {x}</p>)}</div>}
              {p.analise.erros.length > 0 && <div className="text-sm"><p className="lo-rotulo text-red-600 dark:text-red-400 mb-1">Faltou</p>{p.analise.erros.map((x) => <p key={x} className="text-zinc-600 dark:text-zinc-300">• {x}</p>)}</div>}
              {(p.analise.frases?.length ?? 0) > 0 && (
                <div className="text-sm flex flex-col gap-2">
                  <p className="lo-rotulo text-red-600 dark:text-red-400">Frases pra corrigir</p>
                  {p.analise.frases!.map((f) => (
                    <div key={f.trecho} className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 flex flex-col gap-1">
                      <p className="text-zinc-500 line-through decoration-red-400/70">&ldquo;{f.trecho}&rdquo;</p>
                      <p className="text-[12px] text-red-300">{f.problema}</p>
                      <p className="text-emerald-600 dark:text-emerald-400">&ldquo;{f.melhor}&rdquo;</p>
                    </div>
                  ))}
                </div>
              )}
              <p className="text-sm"><span className="lo-rotulo text-yellow-500 dark:text-yellow-400 block mb-1">Próximo passo</span> <span className="text-zinc-700 dark:text-zinc-300">{p.analise.proximoPasso}</span></p>
              <button onClick={() => setTexto(p.analise!.mensagemSugerida)} className="text-left rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 text-sm hover:border-yellow-400/60"><span className="block text-[10px] uppercase tracking-widest text-yellow-700 dark:text-yellow-400 font-semibold mb-1">Mensagem sugerida · toque pra usar</span>{p.analise.mensagemSugerida}</button>
            </>
          )}
        </section>
      </aside>
    </div>
  );
}
