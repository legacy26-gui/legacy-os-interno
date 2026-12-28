"use client";

import { useState, useTransition } from "react";
import { Check, Loader2, ShieldCheck, X } from "lucide-react";
import { simularFinanciamento } from "@/lib/actions/loja";

type Res = { banco: string; status: "aprovado" | "parcial" | "recusado"; taxaMes: number; prazo: number; financiadoCents: number; parcelaCents: number | null; entradaMinimaCents: number | null; motivo: string | null; retornoPct?: number; retornoCents?: number; bonusCents?: number; pontos?: number };
const reais = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const num = (s: string) => Math.round(Number(s.replace(/\./g, "").replace(",", ".").replace(/[^\d.]/g, "")) * 100) || 0;
const campo = "w-full min-w-0 appearance-none px-4 py-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-yellow-400";
const rot = "text-xs font-semibold text-zinc-500 flex flex-col gap-1 min-w-0";

export function Simulador({ carros, lead, retornoPadrao, verGanho }: { carros: { titulo: string; precoCents: number | null }[]; lead: { id: string; nome: string; telefone: string; valorCents: number | null } | null; retornoPadrao: number; verGanho: boolean }) {
  const [retorno, setRetorno] = useState(retornoPadrao);
  const [f, setF] = useState({ clienteNome: lead?.nome ?? "", cpf: "", nascimento: "", telefone: lead?.telefone ?? "", valor: lead?.valorCents ? String(lead.valorCents / 100) : "", entrada: "", prazo: 48, consentiu: false });
  const [res, setRes] = useState<Res[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pend, start] = useTransition();
  const cpfFmt = (v: string) => v.replace(/\D/g, "").slice(0, 11).replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");
  const simular = () => start(async () => {
    setErro(null);
    const r = await simularFinanciamento({ ...f, valorCents: num(f.valor), entradaCents: num(f.entrada), leadId: lead?.id ?? null, retornoPct: retorno });
    if (!r.ok) { setErro(r.erro); return; }
    setRes(r.resultado);
  });
  const ordem = { aprovado: 0, parcial: 1, recusado: 2 } as const;
  const lista = res ? [...res].sort((a, b) => ordem[a.status] - ordem[b.status] || (a.parcelaCents ?? 9e12) - (b.parcelaCents ?? 9e12)) : [];
  const melhor = lista.find((r) => r.status === "aprovado");

  return (
    <div className="grid lg:grid-cols-[420px_minmax(0,1fr)] gap-6 items-start">
      <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 flex flex-col gap-3">
        <h2 className="font-semibold">Dados do cliente</h2>
        <label className={rot}>Nome<input className={campo} value={f.clienteNome} onChange={(e) => setF({ ...f, clienteNome: e.target.value })} placeholder="Nome do cliente" /></label>
        <div className="grid grid-cols-2 gap-2">
          <label className={rot}>CPF<input className={campo} inputMode="numeric" value={f.cpf} onChange={(e) => setF({ ...f, cpf: cpfFmt(e.target.value) })} placeholder="000.000.000-00" /></label>
          <label className={rot}>Nascimento<input className={campo} type="date" value={f.nascimento} onChange={(e) => setF({ ...f, nascimento: e.target.value })} /></label>
        </div>
        <label className={rot}>Telefone<input className={campo} inputMode="tel" value={f.telefone} onChange={(e) => setF({ ...f, telefone: e.target.value })} placeholder="(42) 99999-9999" /></label>
        <h2 className="font-semibold mt-2">O carro</h2>
        {carros.length > 0 && (
          <select className={campo} defaultValue="" onChange={(e) => { const c = carros[Number(e.target.value)]; if (c?.precoCents) setF({ ...f, valor: String(c.precoCents / 100) }); }}>
            <option value="">Puxar do estoque…</option>
            {carros.map((c, i) => <option key={i} value={i}>{c.titulo}{c.precoCents ? ` — ${reais(c.precoCents)}` : ""}</option>)}
          </select>
        )}
        <div className="grid grid-cols-2 gap-2">
          <label className={rot}>Valor do carro (R$)<input className={campo} inputMode="decimal" value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} placeholder="65.900" /></label>
          <label className={rot}>Entrada (R$)<input className={campo} inputMode="decimal" value={f.entrada} onChange={(e) => setF({ ...f, entrada: e.target.value })} placeholder="15.000" /></label>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {[24, 36, 48, 60].map((p) => <button key={p} type="button" onClick={() => setF({ ...f, prazo: p })} className={`py-2.5 rounded-xl border text-sm font-semibold ${f.prazo === p ? "bg-zinc-900 text-white dark:bg-white dark:text-[#090B0D] border-black" : "border-zinc-300 dark:border-zinc-700"}`}>{p}x</button>)}
        </div>
        <div className={rot}>
          <span>Retorno da loja <span className="font-normal">(entra na parcela do cliente)</span></span>
          <div className="grid grid-cols-7 gap-1">
            {[0, 1, 2, 3, 4, 5, 6].map((p) => <button key={p} type="button" onClick={() => setRetorno(p)} className={`py-2 rounded-lg border text-sm font-semibold ${retorno === p ? "bg-yellow-400 text-[#090B0D] border-yellow-400" : "border-zinc-300 dark:border-zinc-700 text-foreground"}`}>{p}%</button>)}
          </div>
        </div>
        <label className="flex gap-2.5 items-start text-sm mt-1 cursor-pointer">
          <input type="checkbox" className="mt-1 accent-yellow-500" checked={f.consentiu} onChange={(e) => setF({ ...f, consentiu: e.target.checked })} />
          <span><b>O cliente autorizou</b> a consulta de crédito nos bancos <span className="text-zinc-500">(obrigatório pela LGPD)</span></span>
        </label>
        {erro && <p className="text-sm text-red-600">{erro}</p>}
        <button disabled={pend} onClick={simular} className="mt-1 py-3.5 rounded-xl bg-yellow-400 text-[#090B0D] font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-2">{pend ? <><Loader2 size={18} className="animate-spin" /> Consultando 9 bancos…</> : "Simular nos bancos"}</button>
        <p className="text-[11px] text-zinc-500 flex items-center gap-1.5"><ShieldCheck size={13} /> Cada simulação custa R$ 1,00. Só os 3 últimos números do CPF ficam guardados.</p>
      </section>

      <section className="flex flex-col gap-3 min-w-0">
        <div className="rounded-xl bg-white dark:bg-[#111419] border border-zinc-200 dark:border-zinc-800 border-l-2 border-l-yellow-400 px-4 py-3 text-[13px] text-zinc-600 dark:text-zinc-300">MODO TESTE — resultados simulados. A consulta real nos bancos entra quando a plataforma de crédito for ligada.</div>
        {!res ? (
          <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-700 p-10 text-center text-sm text-zinc-500">Preencha os dados e clique em <b>Simular nos bancos</b>. O resultado de todos os bancos aparece aqui, do melhor pro pior.</div>
        ) : (
          <>
            {melhor && (
              <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-[#FFFFFF] dark:bg-black text-zinc-900 dark:text-white p-5 flex flex-wrap items-center gap-4">
                <div className="flex-1 min-w-0"><p className="text-xs uppercase tracking-widest text-yellow-700 dark:text-yellow-400 font-semibold">Melhor condição</p><p className="text-2xl font-semibold">{melhor.banco}</p><p className="text-sm text-zinc-700 dark:text-white/60">{melhor.prazo}x · {melhor.taxaMes.toFixed(2).replace(".", ",")}% a.m. · financiando {reais(melhor.financiadoCents)}</p></div>
                <p className="text-3xl sm:text-4xl font-semibold text-yellow-700 dark:text-yellow-400">{reais(melhor.parcelaCents!)}<span className="text-base text-zinc-500 dark:text-white/50">/mês</span></p>
              </div>
            )}
            {verGanho && melhor && (
              <div className="grid grid-cols-3 gap-2">
                {[
                  { r: "Retorno", v: `${reais(melhor.retornoCents ?? 0)}`, s: `${(melhor.retornoPct ?? 0).toString().replace(".", ",")}% no ${melhor.banco}` },
                  { r: "Acordo / bônus", v: reais(melhor.bonusCents ?? 0), s: "fixo por contrato" },
                  { r: "Pontos", v: String(melhor.pontos ?? 0), s: "no programa do banco" },
                ].map((c) => <div key={c.r} className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-3"><p className="text-[11px] font-semibold text-zinc-500">{c.r}</p><p className="text-xl font-semibold text-emerald-600">{c.v}</p><p className="text-[10px] text-zinc-500">{c.s}</p></div>)}
                <p className="col-span-3 text-xs text-zinc-500">A loja ganha <b className="text-emerald-600">{reais((melhor.retornoCents ?? 0) + (melhor.bonusCents ?? 0))}</b> fechando no {melhor.banco}. Acordos e retorno máximo de cada banco ficam em <b>Ajustes</b>.</p>
              </div>
            )}
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 divide-y divide-zinc-200 dark:divide-zinc-800 overflow-hidden">
              {lista.map((r) => (
                <div key={r.banco} className={`flex items-center gap-3 p-4 ${r.status === "recusado" ? "opacity-60" : ""}`}>
                  <span className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${r.status === "aprovado" ? "bg-emerald-500/15 text-emerald-600" : r.status === "parcial" ? "bg-yellow-400/25 text-yellow-700" : "bg-red-500/15 text-red-600"}`}>{r.status === "recusado" ? <X size={16} /> : <Check size={16} />}</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{r.banco} <span className={`text-[10px] font-semibold uppercase ml-1 ${r.status === "aprovado" ? "text-emerald-600" : r.status === "parcial" ? "text-yellow-700" : "text-red-600"}`}>{r.status === "parcial" ? "aprovado com condição" : r.status}</span></p>
                    <p className="text-xs text-zinc-500">{r.status === "recusado" ? r.motivo : `${r.prazo}x · ${r.taxaMes.toFixed(2).replace(".", ",")}% a.m. · financia ${reais(r.financiadoCents)}${r.entradaMinimaCents ? ` · entrada mínima ${reais(r.entradaMinimaCents)}` : ""}`}</p>
                    {r.status === "parcial" && r.motivo && <p className="text-xs text-yellow-700 dark:text-yellow-400">{r.motivo}</p>}
                    {verGanho && r.status !== "recusado" && ((r.retornoCents ?? 0) + (r.bonusCents ?? 0) > 0 || (r.pontos ?? 0) > 0) && <p className="text-xs text-emerald-600 font-semibold">loja ganha {reais((r.retornoCents ?? 0) + (r.bonusCents ?? 0))}{r.retornoPct ? ` (retorno ${String(r.retornoPct).replace(".", ",")}%)` : ""}{r.pontos ? ` · ${r.pontos} pontos` : ""}</p>}
                  </div>
                  {r.parcelaCents && <p className="text-right shrink-0"><span className="text-lg font-semibold">{reais(r.parcelaCents)}</span><span className="block text-[11px] text-zinc-500">por mês</span></p>}
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
