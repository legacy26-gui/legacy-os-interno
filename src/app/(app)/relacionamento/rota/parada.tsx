"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Check, Loader2, MapPin, MessageCircle, Plus, TriangleAlert } from "lucide-react";
import { concluirVisita, porNaRota } from "@/lib/actions/rota";
import type { LojaSugerida, Parada } from "@/lib/relacionamento/rota";

const campo = "w-full rounded-xl border border-border bg-background px-3.5 py-3 text-base outline-none focus:ring-2 focus:ring-accent/40";
const botao = "min-h-12 px-4 rounded-xl inline-flex items-center justify-center gap-2 font-semibold border border-border bg-surface hover:bg-surface-muted";

// O cadastro não tem a rua da loja, então o mapa abre pela busca "nome + cidade": o Maps acha a maioria das lojas assim.
const noMapa = (l: Parada["loja"]) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([l.nome, l.cidade?.replace("/", " ")].filter(Boolean).join(" "))}`;

/** wa.me precisa do 55; número salvo sem ele abriria outro país. */
function noWhatsapp(numero: string): string {
  const so = numero.replace(/\D/g, "");
  return `https://wa.me/${so.length <= 11 ? `55${so}` : so}`;
}

export function CartaoDaParada({ parada: p, numero }: { parada: Parada; numero: number }) {
  const [registrando, setRegistrando] = useState(false);
  return (
    <li className="rounded-2xl border border-border bg-surface p-5 flex flex-col gap-4">
      <div className="flex items-start gap-3.5">
        <span className="shrink-0 w-10 h-10 rounded-full bg-accent text-accent-foreground font-bold flex items-center justify-center" aria-hidden>{numero}</span>
        <div className="min-w-0 flex-1">
          <Link href={`/relacionamento/clientes/${p.loja.id}`} className="text-lg font-semibold leading-snug hover:text-accent-texto">{p.loja.nome}</Link>
          <p className="text-sm text-foreground-muted">
            {[p.hora, p.loja.cidade, p.loja.dono, p.responsavel ? `com ${p.responsavel}` : null].filter(Boolean).join(" · ")}
          </p>
          {p.atrasadaDe && (
            <p className="mt-1 text-sm font-semibold text-red-700 dark:text-red-400 flex items-center gap-1.5"><TriangleAlert size={15} aria-hidden /> Era para {p.atrasadaDe}</p>
          )}
          {p.recado && <p className="mt-1.5 text-sm whitespace-pre-line">{p.recado}</p>}
        </div>
      </div>

      <div className="rounded-xl bg-surface-muted p-4">
        <p className="font-semibold text-sm">O que conversar</p>
        <ul className="mt-2 flex flex-col gap-2 text-[15px] leading-snug list-disc pl-5 marker:text-accent-texto">
          {p.pauta.map((x) => <li key={x}>{x}</li>)}
        </ul>
      </div>

      {registrando ? (
        <FormularioDaVisita parada={p} fechar={() => setRegistrando(false)} />
      ) : (
        <div className="grid grid-cols-2 sm:flex gap-2.5">
          <a href={noMapa(p.loja)} target="_blank" rel="noreferrer" className={botao}><MapPin size={17} aria-hidden /> Mapa</a>
          {p.loja.whatsapp && <a href={noWhatsapp(p.loja.whatsapp)} target="_blank" rel="noreferrer" className={botao}><MessageCircle size={17} aria-hidden /> WhatsApp</a>}
          <button type="button" onClick={() => setRegistrando(true)} className="col-span-2 min-h-12 px-5 rounded-xl inline-flex items-center justify-center gap-2 font-semibold bg-accent text-accent-foreground hover:brightness-105 sm:ml-auto">
            <Check size={18} aria-hidden /> Visita feita
          </button>
        </div>
      )}
    </li>
  );
}

const NOTAS = [
  { n: 1, rotulo: "Muito insatisfeito" },
  { n: 2, rotulo: "Insatisfeito" },
  { n: 3, rotulo: "Mais ou menos" },
  { n: 4, rotulo: "Satisfeito" },
  { n: 5, rotulo: "Muito satisfeito" },
];

function FormularioDaVisita({ parada, fechar }: { parada: Parada; fechar: () => void }) {
  const [nota, setNota] = useState<number | null>(null);
  const [resumo, setResumo] = useState("");
  const [problema, setProblema] = useState("");
  const [oportunidade, setOportunidade] = useState("");
  const [proxima, setProxima] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, comecar] = useTransition();

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!nota) return setErro("Escolha como o dono está.");
    setErro(null);
    comecar(async () => {
      // Na rua o sinal cai: o que foi escrito fica na tela, e a pessoa aperta de novo.
      const r = await concluirVisita({ registroId: parada.registroId, satisfacao: nota, resumo, problema, oportunidade, proximaVisita: proxima || null }).catch(() => ({ ok: false as const, erro: "Sem internet. Nada foi perdido, tente de novo." }));
      if (!r.ok) setErro(r.erro);
    });
  }

  return (
    <form onSubmit={salvar} className="border-t border-border pt-4 flex flex-col gap-4">
      <fieldset>
        <legend className="font-semibold">Como o dono está?</legend>
        <div className="mt-2 grid grid-cols-5 gap-2 max-w-sm">
          {NOTAS.map(({ n, rotulo }) => (
            <button
              key={n}
              type="button"
              aria-pressed={nota === n}
              aria-label={`${n}, ${rotulo}`}
              onClick={() => { setNota(n); setErro(null); }}
              className={`h-13 rounded-xl text-lg font-bold border ${nota === n ? "bg-accent border-accent text-accent-foreground" : "border-border bg-surface hover:bg-surface-muted"}`}
            >
              {n}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-sm text-foreground-muted">{nota ? NOTAS[nota - 1].rotulo : "1 é muito insatisfeito, 5 é muito satisfeito"}</p>
      </fieldset>

      <label className="flex flex-col gap-1.5">
        <span className="font-semibold">O que ele falou</span>
        <textarea className={`${campo} min-h-24`} value={resumo} onChange={(e) => setResumo(e.target.value)} maxLength={2000} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="font-semibold">Tem problema para resolver? <span className="font-normal text-foreground-muted">(opcional)</span></span>
        <input className={campo} value={problema} onChange={(e) => setProblema(e.target.value)} maxLength={200} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="font-semibold">Apareceu oportunidade? <span className="font-normal text-foreground-muted">(opcional)</span></span>
        <input className={campo} value={oportunidade} onChange={(e) => setOportunidade(e.target.value)} maxLength={200} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="font-semibold">Próxima visita <span className="font-normal text-foreground-muted">(opcional)</span></span>
        <input type="date" className={campo} value={proxima} onChange={(e) => setProxima(e.target.value)} />
      </label>

      {erro && <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-400">{erro}</p>}
      <div className="flex gap-2.5">
        <button type="submit" disabled={salvando} className="flex-1 sm:flex-none min-h-12 px-6 rounded-xl inline-flex items-center justify-center gap-2 font-semibold bg-accent text-accent-foreground disabled:opacity-60">
          {salvando ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <Check size={18} aria-hidden />} {salvando ? "Salvando" : "Salvar visita"}
        </button>
        <button type="button" onClick={fechar} className={botao}>Cancelar</button>
      </div>
    </form>
  );
}

export function PorNaRota({ loja }: { loja: LojaSugerida }) {
  const [hora, setHora] = useState("14:00");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, comecar] = useTransition();
  return (
    <li className="px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-3">
      <div className="min-w-0 flex-1">
        <Link href={`/relacionamento/clientes/${loja.id}`} className="font-semibold hover:text-accent-texto">{loja.nome}</Link>
        <p className="text-sm text-foreground-muted">{[loja.cidade, loja.motivo].filter(Boolean).join(" · ")}</p>
        {loja.noCaminho && <p className="text-sm font-semibold text-accent-texto">No caminho de hoje</p>}
        {erro && <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-400">{erro}</p>}
      </div>
      <div className="flex items-center gap-2">
        <input type="time" aria-label={`Horário da visita na ${loja.nome}`} value={hora} onChange={(e) => setHora(e.target.value)} className="min-h-11 rounded-xl border border-border bg-background px-3 text-sm" />
        <button
          type="button"
          disabled={salvando}
          onClick={() => comecar(async () => {
            setErro(null);
            const r = await porNaRota(loja.id, hora).catch(() => ({ ok: false as const, erro: "Não consegui salvar. Tente de novo." }));
            if (!r.ok) setErro(r.erro);
          })}
          className="min-h-11 px-4 rounded-xl inline-flex items-center gap-1.5 text-sm font-semibold border border-border bg-surface hover:bg-surface-muted disabled:opacity-60"
        >
          <Plus size={16} aria-hidden /> Pôr na rota
        </button>
      </div>
    </li>
  );
}
