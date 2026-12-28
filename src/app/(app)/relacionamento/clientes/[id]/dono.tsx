"use client";
import { useState, useTransition } from "react";
import { salvarDono } from "@/lib/actions/relacionamento";

export function FormDono({ clientId, donoNome, donoAniversario, lojaAniversario }: { clientId: string; donoNome: string; donoAniversario: string; lojaAniversario: string }) {
  const [v, setV] = useState({ donoNome, donoAniversario, lojaAniversario });
  const [ok, setOk] = useState(false);
  const [pend, start] = useTransition();
  const campo = "w-full px-3 py-2 rounded-xl border border-border bg-surface text-sm";
  return (
    <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); start(async () => { await salvarDono(clientId, v); setOk(true); setTimeout(() => setOk(false), 2000); }); }}>
      <label className="text-xs text-foreground-muted">Proprietário<input className={campo} value={v.donoNome} onChange={(e) => setV({ ...v, donoNome: e.target.value })} placeholder="Nome do dono" /></label>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs text-foreground-muted">🎂 Aniversário do dono<input type="date" className={campo} value={v.donoAniversario} onChange={(e) => setV({ ...v, donoAniversario: e.target.value })} /></label>
        <label className="text-xs text-foreground-muted">🏪 Aniversário da loja<input type="date" className={campo} value={v.lojaAniversario} onChange={(e) => setV({ ...v, lojaAniversario: e.target.value })} /></label>
      </div>
      <button disabled={pend} className="justify-self-start px-4 py-2 rounded-xl bg-accent text-accent-foreground text-sm font-semibold disabled:opacity-50">{pend ? "Salvando…" : ok ? "Salvo ✓" : "Salvar"}</button>
    </form>
  );
}
