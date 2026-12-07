"use client";

import { useState, useTransition } from "react";
import { Plus } from "lucide-react";
import { iniciarOnboardings } from "@/lib/actions/relacionamento";

export function IniciarOnboarding() {
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [pend, start] = useTransition();
  if (!aberto) return <button type="button" onClick={() => setAberto(true)} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-sm font-semibold"><Plus size={16} /> Iniciar onboarding</button>;
  return (
    <div className="w-full rounded-2xl border border-accent/40 bg-accent/5 p-3 flex flex-col gap-2">
      <label className="text-sm font-semibold flex flex-col gap-1">Lojas (uma por linha)
        <textarea autoFocus rows={4} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={"DS Multimarcas\nJaneo\nMega Multimarcas"} className="px-3 py-2.5 rounded-xl border border-border bg-background text-base sm:text-sm" />
      </label>
      <div className="flex gap-2 items-center flex-wrap">
        <button type="button" disabled={pend || texto.trim().length < 2} onClick={() => start(async () => { const r = await iniciarOnboardings(texto); setMsg(`${r.criados.length ? `Iniciado: ${r.criados.join(", ")}.` : ""}${r.jaTinha.length ? ` Já estava em andamento: ${r.jaTinha.join(", ")}.` : ""}`); setTexto(""); })} className="px-4 py-2.5 rounded-xl bg-accent text-white text-sm font-semibold disabled:opacity-50">{pend ? "Iniciando…" : "Iniciar"}</button>
        <button type="button" onClick={() => { setAberto(false); setMsg(null); }} className="text-sm text-foreground-muted">fechar</button>
        {msg && <p className="text-sm text-emerald-600 dark:text-emerald-400 font-semibold">{msg}</p>}
      </div>
    </div>
  );
}
