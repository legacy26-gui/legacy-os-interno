"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { mudarVisita } from "@/lib/actions/loja";

export function BotoesDaVisita({ id, status }: { id: string; status: string }) {
  const router = useRouter();
  const [pend, start] = useTransition();
  const ir = (s: string) => start(async () => { await mudarVisita(id, s); router.refresh(); });
  const botoes = ["agendada", "confirmada"].includes(status)
    ? [...(status === "agendada" ? [{ s: "confirmada", r: "Confirmar", c: "bg-emerald-500 text-white" }] : []), { s: "veio", r: "Veio", c: "bg-black text-yellow-400 dark:bg-yellow-400 dark:text-black" }, { s: "nao_veio", r: "Não veio", c: "border border-zinc-300 dark:border-zinc-700" }, { s: "cancelada", r: "Cancelar", c: "text-zinc-500" }]
    : [{ s: "agendada", r: "Reabrir", c: "border border-zinc-300 dark:border-zinc-700" }];
  return (
    <div className={`flex flex-wrap gap-1.5 shrink-0 ${pend ? "opacity-50" : ""}`}>
      {botoes.map((b) => <button key={b.s} disabled={pend} onClick={() => ir(b.s)} className={`text-xs font-semibold px-3 py-2 rounded-lg ${b.c}`}>{b.r}</button>)}
    </div>
  );
}
