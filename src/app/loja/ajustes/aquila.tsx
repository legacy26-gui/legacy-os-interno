"use client";

import { useState, useTransition } from "react";
import { Check, Loader2 } from "lucide-react";
import { salvarAjustesDaAquila } from "@/lib/actions/loja";
import type { AjustesDaAquila } from "@/lib/loja/aquila";
import { IconeDaAquila } from "../aquila-marca";

const hora = "px-3 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111419] text-base sm:text-sm";
const JANELAS = [["sempre", "Sempre"], ["dentro", "Só com a loja aberta"], ["fora", "Só com a loja fechada"]] as const;

function Chave({ on, set, titulo, sub }: { on: boolean; set: (v: boolean) => void; titulo: string; sub?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => set(!on)} className="flex items-center gap-4 text-left min-h-11">
      <span className="flex-1"><b className="text-[15px]">{titulo}</b>{sub && <span className="block text-[13px] text-zinc-500">{sub}</span>}</span>
      <span className={`w-11 h-6 rounded-full p-0.5 shrink-0 transition-colors ${on ? "bg-yellow-400" : "bg-zinc-300 dark:bg-zinc-700"}`}><span className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${on ? "translate-x-5" : ""}`} /></span>
    </button>
  );
}

/** Como a Áquila atende os clientes desta loja. Grava direto no sistema dela. */
export function AjustesDaAquilaNaTela({ inicial }: { inicial: AjustesDaAquila }) {
  const [f, setF] = useState(inicial);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [pend, start] = useTransition();
  const muda = (d: Partial<AjustesDaAquila>) => { setF({ ...f, ...d }); setMsg(null); };
  return (
    <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <span className="w-11 h-11 rounded-xl bg-yellow-400 text-[#090B0D] flex items-center justify-center"><IconeDaAquila size={27} /></span>
        <h2 className="font-semibold text-lg">Atendimento da Áquila</h2>
      </div>
      <Chave on={f.active} set={(v) => muda({ active: v })} titulo="Responder os clientes" sub={f.active ? undefined : "Desligada: as conversas chegam aqui, mas só a equipe responde."} />
      {f.active && (
        <>
          <fieldset>
            <legend className="text-[15px] font-bold">Quando ela atende</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {JANELAS.map(([v, r]) => <button key={v} type="button" aria-pressed={f.janelaAtendimentoIa === v} onClick={() => muda({ janelaAtendimentoIa: v })} className={`min-h-11 px-4 rounded-xl text-sm font-semibold border ${f.janelaAtendimentoIa === v ? "bg-yellow-400 border-yellow-400 text-[#090B0D]" : "border-zinc-300 dark:border-zinc-700"}`}>{r}</button>)}
            </div>
          </fieldset>
          <Chave on={f.estiloConciso} set={(v) => muda({ estiloConciso: v })} titulo="Respostas mais curtas" />
          <Chave on={f.visitaSobDemanda} set={(v) => muda({ visitaSobDemanda: v })} titulo="Convidar para visita só quando o cliente der abertura" />
          <Chave on={f.handoffWhenUnknown} set={(v) => muda({ handoffWhenUnknown: v })} titulo="Chamar o vendedor quando não souber responder" />
          <Chave on={f.visitReminderEnabled} set={(v) => muda({ visitReminderEnabled: v })} titulo="Lembrar o cliente da visita marcada" />
          <Chave on={f.followUpEnabled} set={(v) => muda({ followUpEnabled: v })} titulo="Chamar de novo quem parou de responder" />
          {f.followUpEnabled && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              Depois de
              <input type="number" min={1} max={168} aria-label="Horas de espera" value={f.followUpDelayHours} onChange={(e) => muda({ followUpDelayHours: Number(e.target.value) })} className={`${hora} w-20`} />
              horas, até
              <input type="number" min={1} max={5} aria-label="Número de tentativas" value={f.followUpMaxAttempts} onChange={(e) => muda({ followUpMaxAttempts: Number(e.target.value) })} className={`${hora} w-16`} />
              vezes
            </div>
          )}
        </>
      )}
      <fieldset>
        <legend className="text-[15px] font-bold">Horário da loja</legend>
        <p className="text-[13px] text-zinc-500">Ela não marca visita fora dele. Sábado vazio é igual aos outros dias.</p>
        <div className="mt-2 grid sm:grid-cols-2 gap-3 text-sm">
          {([["Dias de semana", "businessHoursStart", "businessHoursEnd"], ["Sábado", "businessHoursSaturdayStart", "businessHoursSaturdayEnd"]] as const).map(([r, a, b]) => (
            <div key={r} className="flex flex-col gap-1.5"><span className="font-semibold">{r}</span>
              <span className="flex items-center gap-2"><input type="time" aria-label={`${r}, abre`} value={f[a]} onChange={(e) => muda({ [a]: e.target.value })} className={hora} /> às <input type="time" aria-label={`${r}, fecha`} value={f[b]} onChange={(e) => muda({ [b]: e.target.value })} className={hora} /></span>
            </div>
          ))}
        </div>
      </fieldset>
      <div className="flex items-center gap-3">
        <button type="button" disabled={pend} onClick={() => start(async () => {
          const r = await salvarAjustesDaAquila(f).catch(() => ({ ok: false as const, erro: "Não consegui salvar. Tente de novo." }));
          if (r.ok) setF(r.ajustes);
          setMsg(r.ok ? { ok: true, t: "Salvo" } : { ok: false, t: r.erro });
        })} className="min-h-11 px-5 rounded-xl bg-yellow-400 text-[#090B0D] font-semibold inline-flex items-center gap-2 disabled:opacity-60">
          {pend ? <Loader2 size={17} className="animate-spin" /> : <Check size={17} />} Salvar atendimento
        </button>
        {msg && <p role="status" className={`text-sm font-medium ${msg.ok ? "text-emerald-600" : "text-red-600"}`}>{msg.t}</p>}
      </div>
    </section>
  );
}
