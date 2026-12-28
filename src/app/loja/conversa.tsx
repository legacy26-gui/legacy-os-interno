"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Loader2, Send } from "lucide-react";
import { perguntarAquila } from "@/lib/actions/loja";
import { IconeDaAquila } from "./aquila-marca";
import { SUGESTOES_DO_DONO } from "./sugestoes";

type Msg = { de: "eu" | "falcao"; texto: string };

/** *negrito* do WhatsApp/IA vira negrito de verdade. */
function Texto({ t }: { t: string }) {
  return <>{t.split(/(\*[^*\n]+\*)/g).map((p, i) => (/^\*[^*]+\*$/.test(p) ? <b key={i}>{p.slice(1, -1)}</b> : p))}</>;
}

/** A conversa com a Áquila. `pergunta`: chega feita (veio da barra do Painel). */
export function ConversaComAquila({ nome, sugestoes = SUGESTOES_DO_DONO, exemplo = "Ex.: qual carro baixo o preço primeiro?", pergunta, telaInteira = false }: { nome: string; sugestoes?: string[]; exemplo?: string; pergunta?: string; telaInteira?: boolean }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [texto, setTexto] = useState("");
  const [pend, start] = useTransition();
  const fim = useRef<HTMLDivElement>(null);
  const perguntou = useRef(false);

  const enviar = useCallback((t: string, antes: Msg[]) => {
    const limpa = t.trim();
    if (!limpa) return;
    start(async () => {
      setMsgs([...antes, { de: "eu", texto: limpa }]);
      setTexto("");
      const r = await perguntarAquila(limpa, antes).catch(() => ({ ok: false as const, erro: "Sem internet. Tente de novo.", resposta: undefined }));
      setMsgs((m) => [...m, { de: "falcao", texto: r.ok ? r.resposta! : r.erro! }]);
      setTimeout(() => fim.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 50);
    });
  }, []);

  useEffect(() => {
    if (!pergunta || perguntou.current) return;
    perguntou.current = true;
    // Tira a pergunta do endereço: atualizar a página não pode perguntar (e gastar IA) de novo.
    window.history.replaceState(null, "", window.location.pathname);
    enviar(pergunta, []);
  }, [pergunta, enviar]);

  return (
    <section className={`rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-5 flex flex-col gap-4 ${telaInteira ? "min-h-[60dvh]" : ""}`}>
      <div className="flex items-center gap-3">
        <span className="w-11 h-11 rounded-xl bg-yellow-400 text-[#090B0D] flex items-center justify-center"><IconeDaAquila size={27} /></span>
        <div><h2 className="font-semibold leading-tight">Pergunte à Áquila</h2><p className="text-xs text-zinc-500">Ela responde com os números da sua loja</p></div>
      </div>
      <div className={`flex flex-col gap-2 overflow-y-auto ${telaInteira ? "flex-1 max-h-[62dvh]" : "max-h-[55vh]"}`} aria-live="polite">
        {msgs.length === 0 && !pend && <p className="text-[15px] text-zinc-600 dark:text-zinc-400">Oi, {nome.split(" ")[0]}! O que você quer resolver agora?</p>}
        {msgs.map((m, i) => (
          <div key={i} className={`max-w-[92%] rounded-2xl px-4 py-3 text-[15px] leading-relaxed whitespace-pre-wrap ${m.de === "eu" ? "self-end bg-yellow-400 text-[#090B0D] rounded-br-md" : "self-start bg-zinc-100 dark:bg-zinc-800 rounded-tl-md"}`}><Texto t={m.texto} /></div>
        ))}
        {pend && <div className="self-start rounded-2xl px-4 py-3 text-sm bg-zinc-100 dark:bg-zinc-800 inline-flex gap-2 items-center"><Loader2 size={15} className="animate-spin" /> Olhando a loja…</div>}
        <div ref={fim} />
      </div>
      {msgs.length === 0 && !pend && (
        <div className="flex flex-wrap gap-2">
          {sugestoes.map((s) => <button key={s} type="button" onClick={() => enviar(s, msgs)} className="text-left text-sm min-h-11 px-4 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 hover:border-yellow-400">{s}</button>)}
        </div>
      )}
      <form className="flex gap-2 mt-auto" onSubmit={(e) => { e.preventDefault(); if (!pend) enviar(texto, msgs); }}>
        <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={exemplo} aria-label="Sua pergunta" className="flex-1 min-w-0 px-4 py-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#111419] text-base outline-none focus:border-yellow-400" />
        <button disabled={pend || !texto.trim()} aria-label="Enviar" className="w-12 rounded-xl bg-yellow-400 text-[#090B0D] flex items-center justify-center disabled:opacity-50"><Send size={18} /></button>
      </form>
    </section>
  );
}
