"use client";

import { useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { salvarMoldeDaAgencia, type MoldeNaTela } from "@/lib/actions/anuncio-pelo-molde";

const campo = "w-full px-3 py-2.5 rounded-lg border border-border bg-background text-sm";
const rotulo = "text-xs font-medium text-foreground-muted";
const RAIOS = [17, 25, 30, 40, 50, 65, 80];

export function FormularioDoMolde({ inicial }: { inicial: MoldeNaTela }) {
  const [m, setM] = useState(inicial);
  const [reaisDia, setReaisDia] = useState(String(inicial.orcamentoCents / 100).replace(".", ","));
  const [salvando, setSalvando] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const muda = <K extends keyof MoldeNaTela>(k: K, v: MoldeNaTela[K]) => setM((x) => ({ ...x, [k]: v }));

  async function salvar() {
    setSalvando(true);
    setMsg(null);
    const r = await salvarMoldeDaAgencia({ ...m, orcamentoCents: Math.round(Number(reaisDia.replace(/\./g, "").replace(",", ".")) * 100) });
    setSalvando(false);
    setMsg(r.ok ? { ok: true, texto: "Molde salvo. Os próximos anúncios já saem assim." } : { ok: false, texto: r.erro ?? "Não salvou." });
  }

  return (
    <div className="rounded-2xl border border-border bg-surface p-5 flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <span className={rotulo}>Objetivo</span>
        <div className="flex gap-2">
          <Chip ativo={m.objetivo === "leads"} onClick={() => muda("objetivo", "leads")}>Leads (WhatsApp)</Chip>
          <Chip ativo={m.objetivo === "engajamento"} onClick={() => muda("objetivo", "engajamento")}>Engajamento (WhatsApp)</Chip>
        </div>
      </div>
      <label className="flex flex-col gap-1.5">
        <span className={rotulo}>Orçamento por carro (R$ por dia)</span>
        <input className={`${campo} max-w-[180px]`} inputMode="decimal" value={reaisDia} onChange={(e) => setReaisDia(e.target.value)} />
      </label>
      <div className="grid grid-cols-2 gap-3 max-w-sm">
        <label className="flex flex-col gap-1.5">
          <span className={rotulo}>Idade mínima</span>
          <input className={campo} type="number" min={18} max={64} value={m.idadeMin} onChange={(e) => muda("idadeMin", Number(e.target.value))} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className={rotulo}>Idade máxima</span>
          <input className={campo} type="number" min={19} max={65} value={m.idadeMax} onChange={(e) => muda("idadeMax", Number(e.target.value))} />
        </label>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className={rotulo}>Gênero</span>
        <div className="flex gap-2">
          {(["todos", "homens", "mulheres"] as const).map((g) => (
            <Chip key={g} ativo={m.genero === g} onClick={() => muda("genero", g)}>{g[0].toUpperCase() + g.slice(1)}</Chip>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className={rotulo}>Raio padrão em volta da cidade</span>
        <div className="flex gap-1.5 flex-wrap">
          {RAIOS.map((r) => <Chip key={r} ativo={m.raioKm === r} onClick={() => muda("raioKm", r)}>+{r} km</Chip>)}
        </div>
      </div>
      <label className="flex flex-col gap-1.5">
        <span className={rotulo}>Boas-vindas no WhatsApp (opcional)</span>
        <input className={campo} value={m.boasVindas} maxLength={300} placeholder="Oi! Como podemos ajudar?" onChange={(e) => muda("boasVindas", e.target.value)} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className={rotulo}>Mensagem pronta do cliente ({"{carro}"} vira o nome do carro)</span>
        <input className={campo} value={m.mensagemPronta} maxLength={300} placeholder="Olá! Posso ter mais informações sobre o {carro}?" onChange={(e) => muda("mensagemPronta", e.target.value)} />
      </label>
      <p className="text-xs text-foreground-muted">Sempre: tudo nasce pausado, &quot;alcançar mais pessoas&quot; (Advantage+) desligado, aprimoramentos automáticos desligados.</p>
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => void salvar()} disabled={salvando} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-accent text-accent-foreground text-sm font-semibold disabled:opacity-50">
          {salvando ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} Salvar molde
        </button>
        {msg && <span className={`text-sm ${msg.ok ? "text-emerald-600 dark:text-emerald-400" : "text-red-500"}`}>{msg.texto}</span>}
      </div>
    </div>
  );
}

function Chip({ ativo, onClick, children }: { ativo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={`px-3.5 py-2 rounded-lg border text-sm font-medium ${ativo ? "bg-accent text-accent-foreground border-accent" : "border-border hover:bg-surface-muted"}`}>
      {children}
    </button>
  );
}
