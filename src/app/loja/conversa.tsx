"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Send } from "lucide-react";
import { IconeDaAquila } from "./aquila-marca";
import { abrirCopiloto, limparConversa, perguntar, useCopiloto, verConversa } from "./copiloto";
import { SUGESTOES_DO_DONO } from "./sugestoes";

/** *negrito* do WhatsApp/IA vira negrito de verdade. */
function Texto({ t }: { t: string }) {
  return <>{t.split(/(\*[^*\n]+\*)/g).map((p, i) => (/^\*[^*]+\*$/.test(p) ? <b key={i}>{p.slice(1, -1)}</b> : p))}</>;
}

function Pensando({ desde }: { desde: number }) {
  const [s, setS] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setS(Math.floor((Date.now() - desde) / 1000)), 1000);
    return () => clearInterval(t);
  }, [desde]);
  return (
    <div className="self-start rounded-2xl rounded-tl-md px-4 py-3 text-[15px] bg-zinc-100 dark:bg-zinc-800">
      <p className="inline-flex gap-2 items-center"><Loader2 size={15} className="animate-spin" /> Olhando a loja…</p>
      {s >= 5 && <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">Pode usar o app à vontade. Eu aviso quando terminar.</p>}
    </div>
  );
}

/** A conversa com a Áquila. `pergunta`: chega feita (veio da barra do Painel). */
export function ConversaComAquila({ eu, nome, sugestoes = SUGESTOES_DO_DONO, exemplo = "Ex.: qual carro baixo o preço primeiro?", pergunta, telaInteira = false }: { eu: string; nome: string; sugestoes?: string[]; exemplo?: string; pergunta?: string; telaInteira?: boolean }) {
  const { msgs, pensandoDesde } = useCopiloto();
  const [texto, setTexto] = useState("");
  const caixa = useRef<HTMLDivElement>(null);
  const perguntou = useRef(false);

  useEffect(() => { abrirCopiloto(eu); verConversa(true); return () => verConversa(false); }, [eu]);
  useEffect(() => {
    if (!pergunta || perguntou.current) return;
    perguntou.current = true;
    // Tira a pergunta do endereço: atualizar a página não pode perguntar (e gastar IA) de novo.
    window.history.replaceState(null, "", window.location.pathname);
    void perguntar(pergunta);
  }, [pergunta]);
  useEffect(() => { caixa.current?.scrollTo({ top: caixa.current.scrollHeight, behavior: "smooth" }); }, [msgs.length, pensandoDesde]);

  const mandar = (t: string) => { setTexto(""); void perguntar(t); };
  return (
    <section className={`rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-5 flex flex-col gap-4 ${telaInteira ? "min-h-[60dvh]" : ""}`}>
      <div className="flex items-center gap-3">
        <span className="w-11 h-11 rounded-xl bg-yellow-400 text-[#090B0D] flex items-center justify-center"><IconeDaAquila size={27} /></span>
        <div className="flex-1"><h2 className="font-semibold leading-tight">Pergunte à Áquila</h2><p className="text-xs text-zinc-500">Ela responde com os números da sua loja</p></div>
        {msgs.length > 0 && !pensandoDesde && <button type="button" onClick={limparConversa} className="min-h-11 px-3 text-sm font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-white">Nova conversa</button>}
      </div>
      <div ref={caixa} className={`flex flex-col gap-2 overflow-y-auto ${telaInteira ? "flex-1 max-h-[62dvh]" : "max-h-[55vh]"}`} aria-live="polite">
        {msgs.length === 0 && !pensandoDesde && <p className="text-[15px] text-zinc-600 dark:text-zinc-400">Oi, {nome.split(" ")[0]}! O que você quer resolver agora?</p>}
        {msgs.map((m, i) => (
          <div key={i} className={`max-w-[92%] rounded-2xl px-4 py-3 text-[15px] leading-relaxed whitespace-pre-wrap ${m.de === "eu" ? "self-end bg-yellow-400 text-[#090B0D] rounded-br-md" : "self-start bg-zinc-100 dark:bg-zinc-800 rounded-tl-md"}`}><Texto t={m.texto} /></div>
        ))}
        {pensandoDesde && <Pensando desde={pensandoDesde} />}
      </div>
      {msgs.length === 0 && !pensandoDesde && (
        <div className="flex flex-wrap gap-2">
          {sugestoes.map((s) => <button key={s} type="button" onClick={() => mandar(s)} className="text-left text-sm min-h-11 px-4 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 hover:border-yellow-400">{s}</button>)}
        </div>
      )}
      <form className="flex gap-2 mt-auto" onSubmit={(e) => { e.preventDefault(); if (!pensandoDesde) mandar(texto); }}>
        <input value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={800} placeholder={exemplo} aria-label="Sua pergunta" className="flex-1 min-w-0 px-4 py-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#111419] text-base outline-none focus:border-yellow-400" />
        <button disabled={!!pensandoDesde || !texto.trim()} aria-label="Enviar" className="w-12 rounded-xl bg-yellow-400 text-[#090B0D] flex items-center justify-center disabled:opacity-50"><Send size={18} /></button>
      </form>
    </section>
  );
}
