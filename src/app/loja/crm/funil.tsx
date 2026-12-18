"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Plus, X } from "lucide-react";
import { criarLead, moverLead } from "@/lib/actions/loja";
import { ORIGENS, MOTIVOS_DE_PERDA, type Etapa } from "@/lib/loja/crm";

export type LeadNoFunil = { id: string; nome: string; telefone: string | null; origem: string; carro: string | null; etapa: string; valorCents: number | null; vendedor: string | null; ultima: string | null; naoLidas: number; prox: string | null; atrasado: boolean; nota: number | null; temperatura: number | null };
const reais = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const campo = "w-full px-3 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-yellow-400";

export function Funil({ leads, etapas: ETAPAS }: { leads: LeadNoFunil[]; etapas: Etapa[] }) {
  const [lista, setLista] = useState(leads);
  const [sobre, setSobre] = useState<string | null>(null);
  const [perda, setPerda] = useState<string | null>(null);
  const [, start] = useTransition();
  const mover = (id: string, etapa: string, motivo?: string) => {
    if (etapa === "perdido" && !motivo) return setPerda(id);
    setLista((l) => l.map((x) => (x.id === id ? { ...x, etapa } : x)));
    start(async () => { await moverLead(id, etapa, motivo); });
  };
  return (
    <>
      <div className="flex gap-3 overflow-x-auto pb-3 -mx-4 px-4 sm:-mx-8 sm:px-8 snap-x">
        {ETAPAS.map((e) => {
          const col = lista.filter((x) => x.etapa === e.id);
          const total = col.reduce((s, x) => s + (x.valorCents ?? 0), 0);
          return (
            <section key={e.id} onDragOver={(ev) => { ev.preventDefault(); setSobre(e.id); }} onDragLeave={() => setSobre(null)} onDrop={(ev) => { setSobre(null); const id = ev.dataTransfer.getData("x-lead"); if (id) mover(id, e.id); }}
              className={`snap-start shrink-0 w-[280px] rounded-2xl bg-zinc-200/60 dark:bg-zinc-900 p-2.5 flex flex-col gap-2 min-h-[60vh] transition-all ${sobre === e.id ? "ring-2 ring-yellow-400" : ""}`}>
              <header className="flex items-center gap-2 px-1.5 pt-1">
                <span className={`w-2 h-2 rounded-full ${e.cor}`} />
                <h3 className="text-sm font-bold flex-1">{e.nome}</h3>
                <span className="text-xs font-bold bg-white dark:bg-zinc-800 rounded-full px-2 py-0.5">{col.length}</span>
              </header>
              {total > 0 && <p className="px-1.5 text-[11px] text-zinc-500">{reais(total)} em negociação</p>}
              {col.map((x) => (
                <Link key={x.id} href={`/loja/crm/${x.id}`} draggable onDragStart={(ev) => ev.dataTransfer.setData("x-lead", x.id)}
                  className="rounded-xl bg-white dark:bg-zinc-800 p-3 flex flex-col gap-1.5 shadow-sm hover:shadow-md transition-shadow cursor-grab active:cursor-grabbing border border-transparent hover:border-yellow-400">
                  <div className="flex items-start gap-2">
                    <p className="font-semibold text-sm flex-1 leading-tight">{x.nome}</p>
                    {x.temperatura !== null && <span className="text-[11px] font-black shrink-0" title="Nota do lead (chance de comprar)">{x.temperatura >= 7 ? "🔥" : x.temperatura >= 4 ? "🌤️" : "🧊"}{x.temperatura}</span>}
                    {x.naoLidas > 0 && <span className="text-[10px] font-black bg-emerald-500 text-white rounded-full min-w-5 h-5 px-1.5 flex items-center justify-center">{x.naoLidas}</span>}
                  </div>
                  {x.carro && <p className="text-xs text-zinc-600 dark:text-zinc-300 truncate">🚗 {x.carro}</p>}
                  <div className="flex flex-wrap gap-1 text-[10px] font-semibold">
                    <span className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-700">{ORIGENS[x.origem] ?? x.origem}</span>
                    {x.valorCents && <span className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-700">{reais(x.valorCents)}</span>}
                    {x.nota !== null && <span className={`px-1.5 py-0.5 rounded ${x.nota >= 7 ? "bg-emerald-500/15 text-emerald-700" : x.nota >= 5 ? "bg-yellow-400/25 text-yellow-800" : "bg-red-500/15 text-red-600"}`}>atendimento {x.nota}/10</span>}
                    {x.prox && <span className={`px-1.5 py-0.5 rounded ${x.atrasado ? "bg-red-500/15 text-red-600" : "bg-sky-500/15 text-sky-700"}`}>⏰ {x.prox}</span>}
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                    <span className="flex-1">{x.ultima ? `última msg ${x.ultima}` : "sem conversa ainda"}</span>
                    <span className={`font-bold px-1.5 py-0.5 rounded ${x.vendedor ? "bg-black text-yellow-400" : "bg-zinc-100 dark:bg-zinc-700"}`}>👤 {x.vendedor ?? "sem vendedor"}</span>
                  </div>
                  <select onClick={(ev) => { ev.preventDefault(); ev.stopPropagation(); }} onChange={(ev) => { ev.preventDefault(); if (ev.target.value) mover(x.id, ev.target.value); }} value="" className="lg:hidden text-xs rounded-lg border border-zinc-300 dark:border-zinc-600 bg-transparent px-2 py-1.5">
                    <option value="">Mover para…</option>
                    {ETAPAS.filter((y) => y.id !== x.etapa).map((y) => <option key={y.id} value={y.id}>{y.nome}</option>)}
                  </select>
                </Link>
              ))}
            </section>
          );
        })}
      </div>
      {perda && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center" onClick={() => setPerda(null)}>
          <div className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl bg-white dark:bg-zinc-900 p-5 flex flex-col gap-2" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-bold">Por que perdeu?</h3>
            {MOTIVOS_DE_PERDA.map((m) => <button key={m} onClick={() => { mover(perda, "perdido", m); setPerda(null); }} className="text-left px-4 py-3 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:border-yellow-400 text-sm">{m}</button>)}
          </div>
        </div>
      )}
    </>
  );
}

export function NovoLead() {
  const [aberto, setAberto] = useState(false);
  const [f, setF] = useState({ nome: "", telefone: "", origem: "loja", carroInteresse: "" });
  const [erro, setErro] = useState<string | null>(null);
  const [pend, start] = useTransition();
  if (!aberto) return <button onClick={() => setAberto(true)} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-yellow-400 text-black text-sm font-black"><Plus size={16} /> Novo lead</button>;
  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center" onClick={() => setAberto(false)}>
      <form className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-zinc-900 text-foreground p-5 flex flex-col gap-3" onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await criarLead(f); if (r.ok) { setAberto(false); setF({ nome: "", telefone: "", origem: "loja", carroInteresse: "" }); window.location.reload(); } else setErro(r.erro); }); }}>
        <div className="flex items-center justify-between"><h3 className="font-bold text-lg">Novo lead</h3><button type="button" onClick={() => setAberto(false)}><X size={18} /></button></div>
        <input className={campo} placeholder="Nome do cliente" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />
        <input className={campo} placeholder="WhatsApp (com DDD)" inputMode="tel" value={f.telefone} onChange={(e) => setF({ ...f, telefone: e.target.value })} />
        <input className={campo} placeholder="Carro de interesse" value={f.carroInteresse} onChange={(e) => setF({ ...f, carroInteresse: e.target.value })} />
        <select className={campo} value={f.origem} onChange={(e) => setF({ ...f, origem: e.target.value })}>{Object.entries(ORIGENS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        {erro && <p className="text-sm text-red-600">{erro}</p>}
        <button disabled={pend} className="py-3 rounded-xl bg-yellow-400 text-black font-black disabled:opacity-50">{pend ? "Salvando…" : "Criar lead"}</button>
      </form>
    </div>
  );
}
