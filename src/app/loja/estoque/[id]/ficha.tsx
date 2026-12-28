"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { apagarCusto, desfazerVenda, lancarCusto, registrarVendaDoCarro } from "@/lib/actions/loja";
import { CATEGORIAS_DO_CARRO, FORMAS_DE_VENDA } from "@/lib/loja/financeiro-tipos";

const R = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const campo = "w-full px-3 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-yellow-400";
const bloco = "rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 flex flex-col gap-3";
const hoje = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);

type Custo = { id: string; categoria: string; descricao: string | null; valorCents: number; data: string; origem: string };

export function FichaDoCarro(p: { carroId: string; precoCents: number | null; fipeCents: number | null; comissaoAutoCents: number; comissaoRegra: string | null; custos: Custo[]; venda: { vendaCents: number; retornoCents: number; forma: string; data: string } | null }) {
  const [f, setF] = useState({ categoria: p.custos.some((c) => c.categoria === "Compra") ? "Funilaria" : "Compra", valor: "", descricao: "", data: hoje() });
  const [v, setV] = useState({ valor: p.precoCents ? String(p.precoCents / 100) : "", retorno: "", forma: "avista", data: hoje() });
  const [erro, setErro] = useState<string | null>(null);
  const [pend, start] = useTransition();
  const compra = p.custos.filter((c) => c.categoria === "Compra").reduce((s, c) => s + c.valorCents, 0);
  const gastos = p.custos.filter((c) => c.categoria !== "Compra").reduce((s, c) => s + c.valorCents, 0) + p.comissaoAutoCents;
  const receita = p.venda ? p.venda.vendaCents + p.venda.retornoCents : p.precoCents ?? 0;
  const lucro = receita - compra - gastos;
  const go = (fn: () => Promise<{ ok: boolean; erro?: string }>, depois?: () => void) => start(async () => { setErro(null); const r = await fn(); if (!r.ok) setErro(r.erro ?? "Não deu."); else depois?.(); });

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-2xl bg-[#FFFFFF] dark:bg-black text-zinc-900 dark:text-white p-5 grid grid-cols-2 sm:grid-cols-5 gap-3 border-b-4 border-yellow-400">
        {[
          { r: "FIPE", v: p.fipeCents ? R(p.fipeCents) : "—", sub: p.fipeCents && receita ? (() => { const d = Math.round(((receita - p.fipeCents) / p.fipeCents) * 100); return `${d > 0 ? "+" : ""}${d}% vs ${p.venda ? "venda" : "site"}`; })() : undefined },
          { r: "Entrou por", v: compra ? R(compra) : "—" },
          { r: "Gastos no carro", v: R(gastos) },
          { r: p.venda ? "Vendeu por" : "Preço no site", v: receita ? R(receita) : "—" },
          { r: p.venda ? "Lucro" : "Lucro previsto", v: compra ? R(lucro) : "lance a compra", cor: compra ? (lucro >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400") : "text-yellow-700 dark:text-yellow-400" },
        ].map((x: { r: string; v: string; cor?: string; sub?: string }) => <div key={x.r}><p className="text-[11px] text-zinc-500 dark:text-white/50 font-semibold">{x.r}</p><p className={`text-xl font-semibold ${x.cor ?? ""}`}>{x.v}</p>{x.sub && <p className="text-[11px] text-zinc-500 dark:text-white/50">{x.sub}</p>}</div>)}
      </section>

      <section className={bloco}>
        <h2 className="font-semibold">Lançar custo do carro</h2>
        <div className="flex flex-wrap gap-1.5">{CATEGORIAS_DO_CARRO.map((c) => <button key={c} type="button" onClick={() => setF({ ...f, categoria: c })} className={`text-xs font-semibold px-3 py-1.5 rounded-full border ${f.categoria === c ? "bg-yellow-400 text-[#090B0D] border-yellow-400" : "border-zinc-300 dark:border-zinc-700"}`}>{c}</button>)}</div>
        <div className="grid grid-cols-2 sm:grid-cols-[1fr_1fr_2fr] gap-2">
          <input className={campo} inputMode="decimal" placeholder="Valor (R$)" value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} />
          <input className={campo} type="date" value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} aria-label="Data" />
          <input className={`${campo} col-span-2 sm:col-span-1`} placeholder={f.categoria === "Compra" ? "De quem comprou (opcional)" : "O que foi feito (opcional)"} value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} />
        </div>
        <button disabled={pend} onClick={() => go(() => lancarCusto({ carroId: p.carroId, ...f }), () => setF({ ...f, valor: "", descricao: "", categoria: f.categoria === "Compra" ? "Funilaria" : f.categoria }))} className="py-3 rounded-xl bg-yellow-400 text-[#090B0D] font-semibold disabled:opacity-50">Lançar {f.categoria.toLowerCase()}</button>
        {(p.custos.length > 0 || p.comissaoAutoCents > 0) && (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {p.comissaoAutoCents > 0 && (
              <div className="flex items-center gap-3 py-2 text-sm">
                <span className="flex-1 min-w-0"><b>Comissão</b> <span className="text-zinc-500">· automática ({p.comissaoRegra})</span><span className="block text-[11px] text-zinc-500">Padrão da loja, em Ajustes</span></span>
                <span className="font-semibold">{R(p.comissaoAutoCents)}</span>
                <button onClick={() => go(() => lancarCusto({ carroId: p.carroId, categoria: "Comissão", valor: "0", descricao: "sem comissão neste carro" }))} className="text-xs font-semibold text-red-600" title="Tirar a comissão deste carro">Tirar</button>
              </div>
            )}
            {p.custos.map((c) => (
              <div key={c.id} className="flex items-center gap-3 py-2 text-sm">
                <span className="flex-1 min-w-0"><b>{c.categoria}</b>{c.descricao ? <span className="text-zinc-500"> · {c.descricao}</span> : null}<span className="block text-[11px] text-zinc-500">{c.data}{c.origem === "whatsapp" ? " · pelo WhatsApp" : ""}</span></span>
                <span className="font-semibold">{R(c.valorCents)}</span>
                <button onClick={() => go(() => apagarCusto(c.id))} className="text-zinc-400 hover:text-red-500" aria-label="Apagar"><Trash2 size={15} /></button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className={bloco}>
        <h2 className="font-semibold">{p.venda ? "Venda registrada" : "Registrar venda"}</h2>
        {p.venda ? (
          <div className="flex items-center gap-3 text-sm">
            <p className="flex-1">Vendido por <b>{R(p.venda.vendaCents)}</b> ({FORMAS_DE_VENDA[p.venda.forma] ?? p.venda.forma}) em {p.venda.data}{p.venda.retornoCents ? <> · retorno <b>{R(p.venda.retornoCents)}</b></> : null}</p>
            <button onClick={() => go(() => desfazerVenda(p.carroId))} className="text-xs text-red-600 font-semibold">Desfazer</button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2">
              <input className={campo} inputMode="decimal" placeholder="Vendeu por (R$)" value={v.valor} onChange={(e) => setV({ ...v, valor: e.target.value })} />
              <input className={campo} type="date" value={v.data} onChange={(e) => setV({ ...v, data: e.target.value })} aria-label="Data da venda" />
              <select className={campo} value={v.forma} onChange={(e) => setV({ ...v, forma: e.target.value })}>{Object.entries(FORMAS_DE_VENDA).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
              <input className={campo} inputMode="decimal" placeholder="Retorno do banco (R$)" value={v.retorno} onChange={(e) => setV({ ...v, retorno: e.target.value })} />
            </div>
            <button disabled={pend} onClick={() => go(() => registrarVendaDoCarro({ carroId: p.carroId, ...v }))} className="py-3 rounded-xl bg-zinc-900 text-white dark:bg-white dark:text-[#090B0D] font-semibold disabled:opacity-50">Registrar venda</button>
          </>
        )}
      </section>
      {erro && <p className="text-sm text-red-600">{erro}</p>}
    </div>
  );
}
