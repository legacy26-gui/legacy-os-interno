"use client";

import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { salvarAjustesDaLoja } from "@/lib/actions/loja";
import { CORES_DE_ETAPA, ETAPAS_FIXAS, type Etapa } from "@/lib/loja/crm";
import { BANCOS_DA_SIMULACAO, type Acordo } from "@/lib/loja/acordos";

type Inicial = { etapas: Etapa[]; retornoPct: number; acordos: Record<string, Acordo>; iaAtende: boolean; rodizio: boolean; assinar: boolean; confirmarVisitas: boolean; repasseMin: number; repasseHorario: boolean; comissao: { tipo: "nenhuma" | "valor" | "pct"; valor: number } };
const campo = "w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-yellow-400";
const bloco = "rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 flex flex-col gap-3";

function Chave({ on, set, titulo, sub }: { on: boolean; set: (v: boolean) => void; titulo: string; sub: string }) {
  return (
    <button type="button" onClick={() => set(!on)} className="flex items-start gap-3 text-left">
      <span className={`mt-0.5 w-11 h-6 rounded-full p-0.5 shrink-0 transition-colors ${on ? "bg-yellow-400" : "bg-zinc-300 dark:bg-zinc-700"}`}><span className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${on ? "translate-x-5" : ""}`} /></span>
      <span><b className="text-sm">{titulo}</b><span className="block text-xs text-zinc-500">{sub}</span></span>
    </button>
  );
}

export function Ajustes({ inicial, vendedores, comAquila }: { inicial: Inicial; vendedores: string[]; comAquila: boolean }) {
  const [f, setF] = useState(inicial);
  const [msg, setMsg] = useState<string | null>(null);
  const [pend, start] = useTransition();
  const etapa = (i: number, d: Partial<Etapa>) => setF({ ...f, etapas: f.etapas.map((e, j) => (j === i ? { ...e, ...d } : e)) });
  const mover = (i: number, k: number) => { const l = [...f.etapas]; [l[i], l[i + k]] = [l[i + k], l[i]]; setF({ ...f, etapas: l }); };
  const acordo = (b: string, d: Partial<Acordo>) => setF({ ...f, acordos: { ...f.acordos, [b]: { ...f.acordos[b], ...d } } });
  const salvar = () => start(async () => { const r = await salvarAjustesDaLoja(f); setMsg(r.ok ? "Salvo" : r.erro); setTimeout(() => setMsg(null), 3000); });
  const meio = f.etapas.filter((e) => e.id !== "vendido" && e.id !== "perdido");

  return (
    <div className="flex flex-col gap-5 pb-24">
      <section className={bloco}>
        <div><h2 className="font-semibold text-lg">Funil do CRM</h2><p className="text-xs text-zinc-500">Renomeie, mude a cor, a ordem ou crie etapas do jeito que a loja trabalha. &quot;Novo&quot;, &quot;Vendido&quot; e &quot;Perdido&quot; podem ser renomeadas, mas não apagadas.</p></div>
        {f.etapas.map((e, i) => {
          const fixa = ETAPAS_FIXAS.includes(e.id);
          const podeSubir = i > 0 && i < meio.length && e.id !== "novo" && f.etapas[i - 1].id !== "novo";
          const podeDescer = i < meio.length - 1 && e.id !== "novo";
          return (
            <div key={e.id} className="flex items-center gap-2">
              <select value={e.cor} onChange={(ev) => etapa(i, { cor: ev.target.value })} className={`w-8 h-8 rounded-full ${e.cor} text-transparent appearance-none cursor-pointer shrink-0`} aria-label="Cor">
                {CORES_DE_ETAPA.map((c) => <option key={c} value={c} className="text-black">{c.replace("bg-", "").replace("-500", "").replace("-400", "")}</option>)}
              </select>
              <input className={campo} value={e.nome} onChange={(ev) => etapa(i, { nome: ev.target.value })} />
              <button type="button" disabled={!podeSubir} onClick={() => mover(i, -1)} className="p-2 disabled:opacity-20" aria-label="Subir"><ArrowUp size={16} /></button>
              <button type="button" disabled={!podeDescer} onClick={() => mover(i, 1)} className="p-2 disabled:opacity-20" aria-label="Descer"><ArrowDown size={16} /></button>
              <button type="button" disabled={fixa} onClick={() => setF({ ...f, etapas: f.etapas.filter((_, j) => j !== i) })} className="p-2 text-red-500 disabled:opacity-20" aria-label="Apagar"><Trash2 size={16} /></button>
            </div>
          );
        })}
        <button type="button" onClick={() => { const l = [...f.etapas]; l.splice(meio.length, 0, { id: `e_${Date.now().toString(36)}`, nome: "Nova etapa", cor: "bg-teal-500" }); setF({ ...f, etapas: l }); }} className="self-start inline-flex items-center gap-1.5 text-sm font-semibold px-3 py-2 rounded-lg border border-dashed border-zinc-400"><Plus size={15} /> Nova etapa</button>
        <p className="text-[11px] text-zinc-500">Leads de uma etapa apagada voltam pra &quot;{f.etapas[0]?.nome}&quot;.</p>
      </section>

      <section className={bloco}>
        <h2 className="font-semibold text-lg">Atendimento</h2>
        <Chave on={f.rodizio} set={(v) => setF({ ...f, rodizio: v })} titulo="Rodízio de leads" sub={vendedores.length ? `Cada lead novo do WhatsApp vai pro próximo vendedor (${vendedores.join(", ")}), que recebe o aviso no app.` : "Cadastre vendedores pra usar o rodízio."} />
        <div className="flex flex-col gap-2 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 p-3">
          <p className="text-sm font-semibold">Repasse de lead <span className="font-normal text-xs text-zinc-500">— vendedor não atendeu a tempo, o lead vai pro próximo</span></p>
          <div className="flex flex-wrap gap-1.5">
            {[0, 5, 10, 15, 30, 60].map((m) => <button key={m} type="button" onClick={() => setF({ ...f, repasseMin: m })} className={`text-sm font-semibold px-3 py-1.5 rounded-lg border ${f.repasseMin === m ? "bg-yellow-400 text-[#090B0D] border-yellow-400" : "border-zinc-300 dark:border-zinc-700"}`}>{m ? `${m} min` : "Desligado"}</button>)}
          </div>
          {f.repasseMin > 0 && <p className="text-xs text-zinc-500">Se o vendedor não <b>assumir</b> nem <b>responder</b> o lead novo em {f.repasseMin} minutos, ele passa pro próximo vendedor (que recebe o aviso), e assim por diante. Se ninguém pegar, o dono é avisado.</p>}
          {f.repasseMin > 0 && <Chave on={f.repasseHorario} set={(v) => setF({ ...f, repasseHorario: v })} titulo="Só em horário comercial (8h às 20h)" sub="Lead que chega de madrugada espera a loja abrir antes de começar a contar." />}
        </div>
        {/* Com a Áquila completa ligada, a IA simples do app some daqui: duas IAs responderiam o mesmo cliente. */}
        {!comAquila && <Chave on={f.iaAtende} set={(v) => setF({ ...f, iaAtende: v })} titulo="Áquila faz o primeiro atendimento" sub="Ela responde o cliente na hora, manda foto e preço do estoque, e passa pro vendedor quando o cliente quer visitar, simular ou negociar. Para sozinha quando alguém da loja responde." />}
        <Chave on={f.confirmarVisitas} set={(v) => setF({ ...f, confirmarVisitas: v })} titulo="Confirmar visitas pelo WhatsApp" sub="Na véspera a loja pergunta &quot;posso confirmar sua visita amanhã às 15h?&quot; e 2h antes manda um lembrete. Se o cliente responder que não vem, o vendedor é avisado. (Se a loja usa a Áquila pra isso, deixe desligado.)" />
        <Chave on={f.assinar} set={(v) => setF({ ...f, assinar: v })} titulo="Assinar mensagens com o nome do vendedor" sub="O cliente vê &quot;Carlos:&quot; em cima da mensagem." />
      </section>

      <section className={bloco}>
        <div><h2 className="font-semibold text-lg">Comissão do vendedor</h2><p className="text-xs text-zinc-500">Entra sozinha como custo em todo carro (margem e DRE). Em um carro específico dá pra tirar ou lançar outro valor.</p></div>
        <div className="flex flex-wrap gap-1.5">
          {([["nenhuma", "Sem comissão"], ["pct", "% do preço de venda"], ["valor", "Valor fixo por carro"]] as const).map(([k, r]) => <button key={k} type="button" onClick={() => setF({ ...f, comissao: { tipo: k, valor: k === f.comissao.tipo ? f.comissao.valor : 0 } })} className={`text-sm font-semibold px-3 py-2 rounded-lg border ${f.comissao.tipo === k ? "bg-yellow-400 text-[#090B0D] border-yellow-400" : "border-zinc-300 dark:border-zinc-700"}`}>{r}</button>)}
        </div>
        {f.comissao.tipo !== "nenhuma" && (
          <label className="text-xs font-semibold text-zinc-500 flex flex-col gap-1 max-w-xs">{f.comissao.tipo === "pct" ? "Porcentagem (%)" : "Valor por carro (R$)"}
            <input className={campo} inputMode="decimal" defaultValue={f.comissao.valor ? String(f.comissao.valor / 100).replace(".", ",") : ""} key={f.comissao.tipo} placeholder={f.comissao.tipo === "pct" ? "1,5" : "500"} onChange={(e) => setF({ ...f, comissao: { ...f.comissao, valor: Math.round((Number(e.target.value.replace(/\./g, "").replace(",", ".")) || 0) * 100) } })} />
          </label>
        )}
      </section>

      <section className={bloco}>
        <div><h2 className="font-semibold text-lg">Financiamento: retorno e acordos</h2><p className="text-xs text-zinc-500">Só o dono vê quanto a loja ganha em cada simulação.</p></div>
        <label className="text-xs font-semibold text-zinc-500 flex flex-col gap-1">Retorno padrão da loja
          <div className="grid grid-cols-7 gap-1 max-w-md">{[0, 1, 2, 3, 4, 5, 6].map((p) => <button key={p} type="button" onClick={() => setF({ ...f, retornoPct: p })} className={`py-2 rounded-lg border text-sm font-semibold ${f.retornoPct === p ? "bg-yellow-400 text-[#090B0D] border-yellow-400" : "border-zinc-300 dark:border-zinc-700 text-foreground"}`}>{p}%</button>)}</div>
        </label>
        <div className="overflow-x-auto -mx-5 px-5">
          <table className="w-full text-sm min-w-[560px]">
            <thead><tr className="text-left text-[11px] text-zinc-500 uppercase"><th className="py-2">Banco</th><th>Retorno máx. %</th><th>Bônus por contrato (R$)</th><th>Pontos por contrato</th><th>Observação</th></tr></thead>
            <tbody>
              {BANCOS_DA_SIMULACAO.map((b) => {
                const a = f.acordos[b];
                return (
                  <tr key={b} className="border-t border-zinc-100 dark:border-zinc-800">
                    <td className="py-2 font-semibold pr-2 whitespace-nowrap">{b}</td>
                    <td className="pr-2"><input className={campo} inputMode="decimal" value={a.retornoMaxPct} onChange={(e) => acordo(b, { retornoMaxPct: Number(e.target.value.replace(",", ".")) || 0 })} /></td>
                    <td className="pr-2"><input className={campo} inputMode="decimal" value={a.bonusCents / 100 || ""} placeholder="0" onChange={(e) => acordo(b, { bonusCents: Math.round((Number(e.target.value.replace(",", ".")) || 0) * 100) })} /></td>
                    <td className="pr-2"><input className={campo} inputMode="numeric" value={a.pontos || ""} placeholder="0" onChange={(e) => acordo(b, { pontos: Number(e.target.value) || 0 })} /></td>
                    <td><input className={campo} value={a.obs} placeholder="ex.: campanha dezembro" onChange={(e) => acordo(b, { obs: e.target.value })} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <div className="fixed bottom-20 lg:bottom-6 right-4 sm:right-8 flex items-center gap-3 z-30">
        {msg && <span className="text-sm font-semibold bg-zinc-900 text-white dark:bg-white dark:text-[#090B0D] rounded-lg px-3 py-2">{msg}</span>}
        <button disabled={pend} onClick={salvar} className="px-6 py-3 rounded-xl bg-yellow-400 text-[#090B0D] font-semibold shadow-lg disabled:opacity-50">{pend ? "Salvando…" : "Salvar ajustes"}</button>
      </div>
    </div>
  );
}
