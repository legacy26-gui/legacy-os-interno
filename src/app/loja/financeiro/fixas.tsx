"use client";

import { useState, useTransition } from "react";
import { Plus, Trash2 } from "lucide-react";
import { salvarDespesasFixas } from "@/lib/actions/loja";
import { CATEGORIAS_DA_LOJA, type DespesaFixa } from "@/lib/loja/financeiro-tipos";

const R = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const campo = "w-full min-w-0 px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-yellow-400";

// Despesas que se repetem todo mês: cadastra uma vez e o DRE já desconta em todos os meses.
export function DespesasFixas({ inicial }: { inicial: DespesaFixa[] }) {
  const [lista, setLista] = useState(inicial.map((d) => ({ ...d, valor: String(d.valorCents / 100) })));
  const [msg, setMsg] = useState<string | null>(null);
  const [pend, start] = useTransition();
  const total = lista.reduce((s, d) => s + Math.round((Number(d.valor.replace(/\./g, "").replace(",", ".")) || 0) * 100), 0);
  const mudar = (i: number, d: Partial<(typeof lista)[number]>) => setLista(lista.map((x, j) => (j === i ? { ...x, ...d } : x)));
  return (
    <section className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 flex flex-col gap-2.5">
      <div><h2 className="font-semibold">Despesas fixas do mês</h2><p className="text-xs text-zinc-500">Cadastre uma vez: entram no DRE de todo mês. Total: <b>{R(total)}</b></p></div>
      {lista.map((d, i) => (
        <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-1.5 items-center">
          <select className={campo} value={d.categoria} onChange={(e) => mudar(i, { categoria: e.target.value })}>{CATEGORIAS_DA_LOJA.map((c) => <option key={c}>{c}</option>)}</select>
          <input className={campo} inputMode="decimal" placeholder="R$" value={d.valor} onChange={(e) => mudar(i, { valor: e.target.value })} />
          <button onClick={() => setLista(lista.filter((_, j) => j !== i))} className="text-zinc-400 hover:text-red-500 p-1" aria-label="Tirar"><Trash2 size={15} /></button>
          <input className={`${campo} col-span-3`} placeholder="Descrição (ex.: aluguel do pátio)" value={d.descricao} onChange={(e) => mudar(i, { descricao: e.target.value })} />
        </div>
      ))}
      <button onClick={() => setLista([...lista, { categoria: "Aluguel", descricao: "", valorCents: 0, valor: "" }])} className="self-start inline-flex items-center gap-1 text-sm font-semibold px-3 py-1.5 rounded-lg border border-dashed border-zinc-400"><Plus size={14} /> Adicionar fixa</button>
      <button disabled={pend} onClick={() => start(async () => { const r = await salvarDespesasFixas(lista.map((d) => ({ categoria: d.categoria, descricao: d.descricao, valorCents: Math.round((Number(d.valor.replace(/\./g, "").replace(",", ".")) || 0) * 100) }))); setMsg(r.ok ? "Salvo" : r.erro); setTimeout(() => setMsg(null), 2500); })} className="py-2.5 rounded-xl bg-black text-yellow-400 dark:bg-yellow-400 dark:text-black font-semibold disabled:opacity-50">{msg ?? (pend ? "Salvando…" : "Salvar fixas")}</button>
    </section>
  );
}
