"use client";

import { useRef, useState, useTransition } from "react";
import { Loader2, Send } from "lucide-react";
import { perguntarFalcao } from "@/lib/actions/loja";

type Msg = { de: "eu" | "falcao"; texto: string };
const SUGESTOES = ["Monta meu plano da semana pra vender mais", "Me dá ideias de vídeo pros carros parados", "Quais carros eu ajusto o preço?", "Qual carro destacar no tráfego?", "O que mais vende aqui e devo repor?"];

/** *negrito* do WhatsApp/IA vira negrito de verdade. */
function Texto({ t }: { t: string }) {
  return <>{t.split(/(\*[^*\n]+\*)/g).map((p, i) => (/^\*[^*]+\*$/.test(p) ? <b key={i}>{p.slice(1, -1)}</b> : p))}</>;
}

/** A conversa com o Falcão no painel. */
export function ConversaComFalcao({ nome }: { nome: string }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [texto, setTexto] = useState("");
  const [pend, start] = useTransition();
  const fim = useRef<HTMLDivElement>(null);
  const enviar = (t: string) => {
    const pergunta = t.trim();
    if (!pergunta || pend) return;
    const antes = msgs;
    setMsgs([...antes, { de: "eu", texto: pergunta }]);
    setTexto("");
    start(async () => {
      const r = await perguntarFalcao(pergunta, antes);
      setMsgs((m) => [...m, { de: "falcao", texto: r.ok ? r.resposta! : r.erro! }]);
      setTimeout(() => fim.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 50);
    });
  };
  return (
    <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-5 flex flex-col gap-3 shadow-sm">
      <div className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/loja/falcao-rosto.webp" alt="" className="w-11 h-11 rounded-xl bg-yellow-400" />
        <div><h2 className="font-bold leading-tight">Pergunte ao Falcão</h2><p className="text-xs text-foreground-muted">Seu copiloto de vendas</p></div>
      </div>
      {msgs.length === 0 && <p className="text-sm text-foreground-muted">Oi, {nome.split(" ")[0]}! Eu olho o seu estoque todo dia. Pergunta o que quiser — ou toca numa sugestão:</p>}
      <div className="flex flex-col gap-2 max-h-[55vh] overflow-y-auto">
        {msgs.map((m, i) => m.de === "falcao" ? (
          <div key={i} className="self-start flex gap-2 max-w-[94%]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/loja/falcao-rosto.webp" alt="" className="w-7 h-7 rounded-lg bg-yellow-400 shrink-0 mt-0.5" />
            <div className="rounded-2xl rounded-tl-md px-3.5 py-2.5 text-sm whitespace-pre-wrap bg-surface-muted"><Texto t={m.texto} /></div>
          </div>
        ) : (
          <div key={i} className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-wrap ${m.de === "eu" ? "self-end bg-black text-white rounded-br-md" : "self-start bg-surface-muted rounded-bl-md"}`}><Texto t={m.texto} /></div>
        ))}
        {pend && <div className="self-start rounded-2xl px-3.5 py-2.5 text-sm bg-surface-muted inline-flex gap-2 items-center"><Loader2 size={14} className="animate-spin" /> 🦅 olhando o estoque…</div>}
        <div ref={fim} />
      </div>
      {msgs.length === 0 && (
        <div className="flex flex-wrap gap-2">
          {SUGESTOES.map((s) => <button key={s} type="button" onClick={() => enviar(s)} className="text-left text-xs px-3 py-2 rounded-full border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-yellow-400 hover:bg-yellow-50 dark:hover:bg-yellow-400/10">{s}</button>)}
        </div>
      )}
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); enviar(texto); }}>
        <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Ex.: qual carro baixo o preço primeiro?" className="flex-1 px-4 py-3 rounded-xl border border-border bg-background text-base sm:text-sm" />
        <button disabled={pend || !texto.trim()} aria-label="Enviar" className="px-4 rounded-xl bg-yellow-400 text-black disabled:opacity-50"><Send size={18} /></button>
      </form>
    </section>
  );
}
