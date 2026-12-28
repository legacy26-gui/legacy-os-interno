"use client";

import { useMemo, useState, useTransition } from "react";
import { Plus, Trash2 } from "lucide-react";
import { salvarDatasDaLoja } from "@/lib/actions/relacionamento";

export interface LojaDatas { id: string; nome: string; donoNome: string; donoAniversario: string; lojaAniversario: string; outras: { rotulo: string; data: string }[] }

const campo = "w-full px-3 py-2.5 rounded-xl border border-border bg-background text-base sm:text-sm";
const SUGESTOES = ["Aniversário da esposa/marido", "Aniversário do gerente", "Aniversário do filho(a)", "Inauguração da filial", "Casamento"];

/** Cadastro das datas: escolhe a loja, preenche, salva. As que faltam ficam em destaque. */
export function CadastroDeDatas({ lojas }: { lojas: LojaDatas[] }) {
  const [busca, setBusca] = useState("");
  const [id, setId] = useState<string>("");
  const [ok, setOk] = useState<string | null>(null);
  const loja = lojas.find((l) => l.id === id) ?? null;
  const [f, setF] = useState<LojaDatas | null>(null);
  const [pend, start] = useTransition();
  const faltando = lojas.filter((l) => !l.donoAniversario);
  const achadas = useMemo(() => (busca.trim() ? lojas.filter((l) => l.nome.toLowerCase().includes(busca.toLowerCase())).slice(0, 8) : []), [busca, lojas]);
  const abrir = (l: LojaDatas) => { setId(l.id); setF(structuredClone(l)); setBusca(""); setOk(null); };

  return (
    <section className="rounded-3xl border border-border bg-surface p-4 sm:p-5 flex flex-col gap-3">
      <h3 className="font-bold">✍️ Cadastrar datas</h3>
      <input className={campo} value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="🔎 Buscar loja…" />
      {achadas.length > 0 && (
        <div className="flex flex-col border border-border rounded-xl divide-y divide-border">
          {achadas.map((l) => <button key={l.id} type="button" onClick={() => abrir(l)} className="text-left px-3 py-2.5 text-sm hover:bg-surface-muted">{l.nome}{!l.donoAniversario && <span className="text-xs text-amber-600 dark:text-amber-400"> · sem aniversário do dono</span>}</button>)}
        </div>
      )}
      {!f && faltando.length > 0 && (
        <div>
          <p className="text-xs text-foreground-muted mb-1.5">Faltam {faltando.length} loja(s) sem aniversário do dono — toque pra preencher:</p>
          <div className="flex flex-wrap gap-1.5">{faltando.slice(0, 30).map((l) => <button key={l.id} type="button" onClick={() => abrir(l)} className="text-xs px-2.5 py-1.5 rounded-full border border-amber-500/40 bg-amber-500/5 hover:bg-amber-500/15">{l.nome}</button>)}</div>
        </div>
      )}
      {f && loja && (
        <form className="flex flex-col gap-3 rounded-2xl border border-accent/40 bg-accent/5 p-3" onSubmit={(e) => { e.preventDefault(); start(async () => { await salvarDatasDaLoja(f.id, f); setOk(`Datas da ${f.nome} salvas ✓`); setF(null); setId(""); }); }}>
          <div className="flex items-center justify-between"><p className="font-semibold">{f.nome}</p><button type="button" onClick={() => { setF(null); setId(""); }} className="text-xs text-foreground-muted">fechar</button></div>
          <label className="text-xs font-semibold flex flex-col gap-1">Nome do dono<input className={campo} value={f.donoNome} onChange={(e) => setF({ ...f, donoNome: e.target.value })} /></label>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs font-semibold flex flex-col gap-1">🎂 Aniversário do dono<input type="date" className={campo} value={f.donoAniversario} onChange={(e) => setF({ ...f, donoAniversario: e.target.value })} /></label>
            <label className="text-xs font-semibold flex flex-col gap-1">🏪 Aniversário da loja<input type="date" className={campo} value={f.lojaAniversario} onChange={(e) => setF({ ...f, lojaAniversario: e.target.value })} /></label>
          </div>
          <p className="text-xs font-semibold">Outras datas (se repetem todo ano)</p>
          {f.outras.map((o, i) => (
            <div key={i} className="flex gap-2">
              <input className={campo} value={o.rotulo} list="sugestoes-datas" placeholder="O que é (ex.: aniversário da esposa)" onChange={(e) => setF({ ...f, outras: f.outras.map((x, k) => (k === i ? { ...x, rotulo: e.target.value } : x)) })} />
              <input type="date" className={`${campo} max-w-40`} value={o.data} onChange={(e) => setF({ ...f, outras: f.outras.map((x, k) => (k === i ? { ...x, data: e.target.value } : x)) })} />
              <button type="button" aria-label="Tirar" onClick={() => setF({ ...f, outras: f.outras.filter((_, k) => k !== i) })} className="px-2 text-foreground-muted hover:text-red-500"><Trash2 size={16} /></button>
            </div>
          ))}
          <datalist id="sugestoes-datas">{SUGESTOES.map((s) => <option key={s} value={s} />)}</datalist>
          <button type="button" onClick={() => setF({ ...f, outras: [...f.outras, { rotulo: "", data: "" }] })} className="self-start text-xs font-semibold text-accent-texto inline-flex items-center gap-1"><Plus size={14} /> Adicionar data</button>
          <button disabled={pend} className="self-start px-5 py-2.5 rounded-xl bg-accent text-accent-foreground font-semibold disabled:opacity-50">{pend ? "Salvando…" : "Salvar datas"}</button>
        </form>
      )}
      {ok && <p className="text-sm text-emerald-600 dark:text-emerald-400 font-semibold">{ok}</p>}
    </section>
  );
}
