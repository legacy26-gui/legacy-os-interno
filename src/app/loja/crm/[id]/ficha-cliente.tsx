"use client";

import { useState, useTransition } from "react";
import { RefreshCw } from "lucide-react";
import { lerConversaAgora, salvarFicha } from "@/lib/actions/loja";

const CAMPOS: { k: string; r: string; ph?: string }[] = [
  { k: "cpf", r: "CPF", ph: "000.000.000-00" }, { k: "nascimento", r: "Nascimento", ph: "dd/mm/aaaa" }, { k: "email", r: "E-mail" }, { k: "cidade", r: "Cidade" },
  { k: "pagamento", r: "Pagamento", ph: "à vista, financiado…" }, { k: "entradaReais", r: "Entrada (R$)" }, { k: "troca", r: "Carro na troca", ph: "modelo" }, { k: "trocaAno", r: "Ano da troca" },
  { k: "trocaKm", r: "Km da troca" }, { k: "renda", r: "Renda / profissão" }, { k: "paraQuem", r: "Pra quem é o carro" }, { k: "observacoes", r: "Observações" },
];

// Ficha do cliente — preenchida SOZINHA pela conversa (a cada mensagem do cliente); dá pra corrigir na mão.
export function FichaDoCliente({ id, ficha, nota, notaMotivo }: { id: string; ficha: Record<string, unknown>; nota: number | null; notaMotivo: string | null }) {
  const [f, setF] = useState<Record<string, string>>(() => Object.fromEntries(CAMPOS.map((c) => [c.k, ficha[c.k] === undefined || ficha[c.k] === null ? "" : String(ficha[c.k])])));
  const [msg, setMsg] = useState<string | null>(null);
  const [pend, start] = useTransition();
  const preenchidos = CAMPOS.filter((c) => f[c.k]).length;
  const campo = "w-full min-w-0 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-yellow-400";
  return (
    <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 flex flex-col gap-3 mt-5">
      <div className="flex items-start gap-3 flex-wrap">
        <div className="flex-1 min-w-48">
          <h2 className="font-semibold">Ficha do cliente <span className="text-xs font-normal text-zinc-500">· {preenchidos}/{CAMPOS.length} preenchidos sozinhos pela conversa</span></h2>
          {nota !== null && <p className="text-sm mt-1"><b>Nota do lead: {nota}/10</b> <span className="text-zinc-500">— {notaMotivo}</span></p>}
        </div>
        <button disabled={pend} onClick={() => start(async () => { const r = await lerConversaAgora(id); setMsg(r.ok ? "Atualizado — recarregando…" : r.erro); if (r.ok) setTimeout(() => location.reload(), 800); })} className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 hover:border-yellow-400 hover:text-yellow-500 disabled:opacity-50"><RefreshCw size={13} className={pend ? "animate-spin" : ""} /> Ler conversa de novo</button>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        {CAMPOS.map((c) => (
          <label key={c.k} className={`text-[11px] font-semibold text-zinc-500 flex flex-col gap-1 ${c.k === "observacoes" ? "col-span-2 lg:col-span-4" : ""}`}>{c.r}
            <input className={`${campo} ${f[c.k] ? "border-emerald-400/60" : ""}`} placeholder={c.ph} value={f[c.k]} onChange={(e) => setF({ ...f, [c.k]: e.target.value })} />
          </label>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <button disabled={pend} onClick={() => start(async () => { await salvarFicha(id, f); setMsg("Salvo"); setTimeout(() => setMsg(null), 2000); })} className="px-4 py-2 rounded-lg bg-zinc-900 text-white dark:bg-white dark:text-[#090B0D] text-sm font-medium disabled:opacity-50">Salvar ficha</button>
        {msg && <span className="text-sm text-zinc-500">{msg}</span>}
      </div>
    </section>
  );
}
