"use client";

import { useState, useTransition } from "react";
import { Scale, X } from "lucide-react";
import { conciliarCaixa } from "@/lib/actions/financeiro";
import { formatCurrency } from "@/lib/labels";

/** Conciliação bancária: digita o saldo do banco, vê a diferença e escolhe como acertar. */
export function Conciliacao({ calculado, desde }: { calculado: number | null; desde: string | null }) {
  const [aberto, setAberto] = useState(false);
  const [valor, setValor] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [pend, start] = useTransition();
  const real = valor.trim() === "" ? null : Number(valor.replace(/\./g, "").replace(",", "."));
  const dif = real !== null && Number.isFinite(real) && calculado !== null ? Math.round((real - calculado) * 100) / 100 : null;
  const ir = (modo: "lancar" | "so-saldo") =>
    start(async () => {
      const r = await conciliarCaixa({ saldoReal: real!, modo, calculado, desde });
      setMsg(r.ok ? r.msg ?? "Feito." : r.erro ?? "Erro.");
      if (r.ok) setTimeout(() => { setAberto(false); setMsg(null); setValor(""); }, 1800);
    });

  return (
    <>
      <button type="button" onClick={() => setAberto(true)} className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg bg-accent/10 text-accent hover:bg-accent/20">
        <Scale size={14} /> Conciliar com o banco
      </button>
      {aberto && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center" onClick={() => setAberto(false)}>
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-surface border border-border p-5 flex flex-col gap-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold flex items-center gap-2"><Scale size={18} /> Conciliação bancária</h2>
              <button type="button" onClick={() => setAberto(false)} className="p-2 rounded-lg hover:bg-surface-muted" aria-label="Fechar"><X size={18} /></button>
            </div>
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Quanto tem no banco agora?</span>
              <input autoFocus inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="Ex.: 12.500,00" className="px-4 py-3 rounded-xl border border-border bg-background text-lg font-semibold" />
            </label>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-surface-muted p-2.5"><p className="text-[11px] text-foreground-muted">Sistema calcula</p><p className="font-bold text-sm">{calculado === null ? "—" : formatCurrency(calculado)}</p></div>
              <div className="rounded-xl bg-surface-muted p-2.5"><p className="text-[11px] text-foreground-muted">Banco</p><p className="font-bold text-sm">{real === null || !Number.isFinite(real) ? "—" : formatCurrency(real)}</p></div>
              <div className={`rounded-xl p-2.5 ${dif === null || Math.abs(dif) < 0.01 ? "bg-surface-muted" : dif < 0 ? "bg-red-500/10 text-red-600 dark:text-red-400" : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"}`}><p className="text-[11px] opacity-80">Diferença</p><p className="font-bold text-sm">{dif === null ? "—" : `${dif > 0 ? "+" : ""}${formatCurrency(dif)}`}</p></div>
            </div>
            {dif !== null && Math.abs(dif) >= 0.01 && (
              <p className="text-sm text-foreground-muted">
                {dif < 0 ? <>Saiu <b>{formatCurrency(Math.abs(dif))}</b> a mais do que foi lançado — provavelmente gastos que ficaram sem anotar.</> : <>Entrou <b>{formatCurrency(dif)}</b> a mais do que foi lançado — alguma entrada ficou sem baixa.</>}
              </p>
            )}
            {dif !== null && Math.abs(dif) < 0.01 && <p className="text-sm text-emerald-600 dark:text-emerald-400 font-semibold">Bateu certinho com o sistema. 👍</p>}
            <div className="flex flex-col gap-2">
              {dif !== null && Math.abs(dif) >= 0.01 && (
                <button type="button" disabled={pend} onClick={() => ir("lancar")} className="px-4 py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white font-semibold disabled:opacity-50 text-left">
                  ✅ Lançar a diferença como {dif < 0 ? "“gastos não lançados”" : "“entradas não lançadas”"}
                  <span className="block text-xs font-normal opacity-85">Entra no DRE e no fluxo de hoje — o resultado do mês fica certo.</span>
                </button>
              )}
              <button type="button" disabled={pend || real === null || !Number.isFinite(real)} onClick={() => ir("so-saldo")} className="px-4 py-3 rounded-xl border border-border font-semibold disabled:opacity-50 text-left">
                🏦 Só ajustar o saldo
                <span className="block text-xs font-normal text-foreground-muted">Regrava o saldo do banco. A diferença não entra no resultado.</span>
              </button>
            </div>
            {msg && <p className="text-sm font-semibold text-accent">{msg}</p>}
          </div>
        </div>
      )}
    </>
  );
}
