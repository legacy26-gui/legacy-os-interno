"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { apagarCusto, lancarCusto } from "@/lib/actions/loja";
import { CATEGORIAS_DA_LOJA } from "@/lib/loja/financeiro-tipos";

const campo = "w-full px-3 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-yellow-400";

export function DespesaDaLoja() {
  const [f, setF] = useState(() => ({ categoria: "Aluguel", valor: "", descricao: "", data: new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10) }));
  const [erro, setErro] = useState<string | null>(null);
  const [pend, start] = useTransition();
  return (
    <section className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 flex flex-col gap-3">
      <h2 className="font-semibold">Lançar despesa da loja</h2>
      <div className="flex flex-wrap gap-1.5">{CATEGORIAS_DA_LOJA.map((c) => <button key={c} type="button" onClick={() => setF({ ...f, categoria: c })} className={`text-xs font-semibold px-3 py-1.5 rounded-full border ${f.categoria === c ? "bg-yellow-400 text-[#090B0D] border-yellow-400" : "border-zinc-300 dark:border-zinc-700"}`}>{c}</button>)}</div>
      <div className="grid grid-cols-2 gap-2">
        <input className={campo} inputMode="decimal" placeholder="Valor (R$)" value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} />
        <input className={campo} type="date" value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} aria-label="Data" />
      </div>
      <input className={campo} placeholder="Descrição (opcional)" value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} />
      {erro && <p className="text-sm text-red-600">{erro}</p>}
      <button disabled={pend} onClick={() => start(async () => { setErro(null); const r = await lancarCusto(f); if (!r.ok) setErro(r.erro); else setF({ ...f, valor: "", descricao: "" }); })} className="py-3 rounded-xl bg-yellow-400 text-[#090B0D] font-semibold disabled:opacity-50">Lançar despesa</button>
    </section>
  );
}

export function ApagarDespesa({ id }: { id: string }) {
  const [pend, start] = useTransition();
  return <button disabled={pend} onClick={() => start(async () => { await apagarCusto(id); })} className="text-zinc-400 hover:text-red-500" aria-label="Apagar"><Trash2 size={15} /></button>;
}
