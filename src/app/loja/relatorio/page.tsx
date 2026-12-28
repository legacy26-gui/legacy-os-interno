import Link from "next/link";
import { redirect } from "next/navigation";
import { exigirLojista } from "@/lib/loja/sessao";
import { mesAtual } from "@/lib/loja/financeiro";
import { relatorioDoMes } from "@/lib/loja/relatorio";
import { LogoLegacyOne } from "../logo";
import { CascaDaLoja } from "../casca";
import { Imprimir } from "./imprimir";

export const metadata = { title: "Relatório do mês — Legacy One" };
const R = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const varia = (a: number, b: number) => (b ? Math.round(((a - b) / Math.abs(b)) * 100) : null);
function Delta({ a, b, inverso }: { a: number; b: number; inverso?: boolean }) {
  const d = varia(a, b);
  if (d === null || d === 0) return null;
  const bom = inverso ? d < 0 : d > 0;
  return <span className={`text-[11px] font-semibold ${bom ? "text-emerald-600" : "text-red-600"}`}>{d > 0 ? "▲" : "▼"} {Math.abs(d)}% vs mês anterior</span>;
}
const bloco = "rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 break-inside-avoid print:border-zinc-300";

export default async function Relatorio({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const l = await exigirLojista();
  if (!l.ehDono) redirect("/loja");
  const { m } = await searchParams;
  const atual = mesAtual();
  const [ano, mes] = /^\d{4}-\d{2}$/.test(m ?? "") ? m!.split("-").map(Number) : [atual.ano, atual.mes];
  const r = await relatorioDoMes(l.clientId, ano, mes);
  const loja = l.client.nomeNoApp || l.client.companyName;
  const ant = mes === 1 ? `${ano - 1}-12` : `${ano}-${String(mes - 1).padStart(2, "0")}`;
  const prox = mes === 12 ? `${ano + 1}-01` : `${ano}-${String(mes + 1).padStart(2, "0")}`;
  const cpl = r.trafego.leads ? r.trafego.investidoCents / r.trafego.leads : null;
  const conv = r.leads.total ? Math.round((r.leads.vendidos / r.leads.total) * 1000) / 10 : null;
  return (
    <CascaDaLoja>
      <header className="bg-[#FFFFFF] dark:bg-black text-zinc-900 dark:text-white border-b-2 border-yellow-400 print:bg-white print:text-black">
        <div className="max-w-[1100px] mx-auto px-4 sm:px-8 py-5 flex items-center gap-3 flex-wrap">
          <div className="flex-1 min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <LogoLegacyOne className="h-3.5 w-auto mb-2 print:invert" />
            <h1 className="text-2xl sm:text-3xl font-semibold">Relatório de {r.nome}</h1>
            <p className="text-sm text-zinc-500 dark:text-white/50 print:text-zinc-500">{loja}</p>
          </div>
          <div className="flex gap-1.5 print:hidden">
            <Link href={`/loja/relatorio?m=${ant}`} className="px-3 py-2 rounded-lg bg-zinc-900/10 dark:bg-white/10 text-sm">‹</Link>
            {!(ano === atual.ano && mes === atual.mes) && <Link href={`/loja/relatorio?m=${prox}`} className="px-3 py-2 rounded-lg bg-zinc-900/10 dark:bg-white/10 text-sm">›</Link>}
            <Imprimir />
          </div>
        </div>
      </header>
      <div className="max-w-[1100px] mx-auto px-4 sm:px-8 py-5 flex flex-col gap-4 print:px-0">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            { r: "Carros vendidos", v: String(r.dre.vendas.length), d: <Delta a={r.dre.vendas.length} b={r.dreAnt.vendas.length} /> },
            { r: "Faturamento", v: R(r.dre.receitaCents), d: <Delta a={r.dre.receitaCents} b={r.dreAnt.receitaCents} /> },
            { r: "Lucro líquido", v: r.dre.lucroLiquidoCents === null ? "—" : R(r.dre.lucroLiquidoCents), d: r.dre.lucroLiquidoCents !== null && r.dreAnt.lucroLiquidoCents !== null ? <Delta a={r.dre.lucroLiquidoCents} b={r.dreAnt.lucroLiquidoCents} /> : null, cor: r.dre.lucroLiquidoCents === null ? "" : r.dre.lucroLiquidoCents >= 0 ? "text-emerald-600" : "text-red-600" },
            { r: "Leads", v: String(r.leads.total), d: <Delta a={r.leads.total} b={r.leads.anterior} /> },
          ].map((c) => <div key={c.r} className={bloco}><p className={`text-2xl font-semibold ${c.cor ?? ""}`}>{c.v}</p><p className="text-xs text-zinc-500 font-semibold">{c.r}</p>{c.d}</div>)}
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <section className={bloco}>
            <h2 className="font-semibold mb-2">Resultado (DRE)</h2>
            {[
              ["Receita de vendas", r.dre.receitaCents], ["(−) Custo dos carros", -r.dre.cmvCents], ["= Lucro bruto", r.dre.lucroBrutoCents], ["(+) Retorno financiamento", r.dre.retornoCents],
              ["(−) Despesas da loja", -r.dre.despesasCents], ["(−) Tráfego pago", -r.dre.trafegoCents], ["= Lucro líquido", r.dre.lucroLiquidoCents],
            ].map(([t, v]) => <p key={t as string} className={`flex justify-between text-sm py-1 border-b border-zinc-100 dark:border-zinc-800 last:border-0 ${(t as string).startsWith("=") ? "font-semibold" : ""}`}><span>{t}</span><span className="tabular-nums">{v === null ? "Falta a compra" : R(v as number)}</span></p>)}
            {r.dre.margemPct !== null && <p className="text-xs text-zinc-500 mt-2">Margem líquida: <b>{String(r.dre.margemPct).replace(".", ",")}%</b></p>}
            {r.dre.semCompra > 0 && <p className="text-xs text-zinc-500 mt-2">{r.dre.semCompra === 1 ? "1 carro vendido está" : `${r.dre.semCompra} carros vendidos estão`} sem o valor de compra. Sem ele o lucro não é calculado.</p>}
          </section>
          <section className={bloco}>
            <h2 className="font-semibold mb-2">Leads e atendimento</h2>
            <p className="text-sm">Conversão lead → venda: <b>{conv === null ? "—" : `${String(conv).replace(".", ",")}%`}</b> · leads quentes (nota 7+): <b>{r.leads.quentes}</b></p>
            <p className="text-sm">1ª resposta (mediana): <b>{r.leads.primeiraRespostaMin === null ? "—" : r.leads.primeiraRespostaMin < 60 ? `${Math.round(r.leads.primeiraRespostaMin)} min` : `${(r.leads.primeiraRespostaMin / 60).toFixed(1).replace(".", ",")} h`}</b></p>
            <h3 className="text-xs font-semibold text-zinc-500 uppercase mt-3 mb-1">De onde vieram</h3>
            {r.leads.porOrigem.map((o) => <p key={o.origem} className="flex justify-between text-sm"><span>{o.origem}</span><span><b>{o.leads}</b> leads · {o.vendas} venda{o.vendas === 1 ? "" : "s"}</span></p>)}
            {r.leads.perdas.length > 0 && (<><h3 className="text-xs font-semibold text-zinc-500 uppercase mt-3 mb-1">Por que perdemos</h3>{r.leads.perdas.slice(0, 5).map(([k, n]) => <p key={k} className="flex justify-between text-sm"><span>{k}</span><b>{n}</b></p>)}</>)}
          </section>
        </div>

        <section className={bloco}>
          <h2 className="font-semibold mb-2">Vendedores</h2>
          {r.vendedores.length === 0 ? <p className="text-sm text-zinc-500">Sem leads atribuídos a vendedores neste mês.</p> : (
            <div className="overflow-x-auto"><table className="w-full text-sm min-w-[480px]">
              <thead><tr className="text-left text-[11px] text-zinc-500 uppercase"><th className="py-1">Vendedor</th><th>Leads</th><th>Vendas</th><th>Conversão</th><th>Visitas (vieram)</th><th>Nota atendimento</th></tr></thead>
              <tbody>{r.vendedores.map((v, i) => <tr key={v.nome + i} className="border-t border-zinc-100 dark:border-zinc-800"><td className="py-1.5 font-semibold">{i === 0 && v.vendidos > 0 ? "" : ""}{v.nome}</td><td>{v.leads}</td><td className="font-semibold">{v.vendidos}</td><td>{v.leads ? `${Math.round((v.vendidos / v.leads) * 100)}%` : "—"}</td><td>{v.visitas} ({v.vieram})</td><td>{v.notaAtendimento ?? "—"}</td></tr>)}</tbody>
            </table></div>
          )}
        </section>

        <div className="grid md:grid-cols-3 gap-4">
          <section className={bloco}>
            <h2 className="font-semibold mb-2">Visitas</h2>
            <p className="text-sm">Marcadas: <b>{r.visitas.total}</b></p>
            <p className="text-sm">Vieram: <b>{r.visitas.vieram}</b> · não vieram: <b>{r.visitas.naoVieram}</b></p>
            <p className="text-sm">Comparecimento: <b>{r.visitas.comparecimentoPct === null ? "—" : `${r.visitas.comparecimentoPct}%`}</b></p>
          </section>
          <section className={bloco}>
            <h2 className="font-semibold mb-2">Tráfego pago</h2>
            <p className="text-sm">Investido: <b>{R(r.trafego.investidoCents)}</b> <Delta a={r.trafego.investidoCents} b={r.trafego.investidoAntCents} /></p>
            <p className="text-sm">Leads do anúncio: <b>{r.trafego.leads}</b>{cpl ? <> · <b>{R(cpl)}</b> por lead</> : null}</p>
            <p className="text-sm">Vendas vindas do tráfego: <b>{r.trafego.vendasDoTrafego}</b></p>
          </section>
          <section className={bloco}>
            <h2 className="font-semibold mb-2">Estoque</h2>
            <p className="text-sm">No pátio: <b>{r.estoque.carros}</b> · {R(r.estoque.valorCents)}</p>
            <p className="text-sm">Saíram no mês: <b>{r.estoque.saidas}</b></p>
            <p className="text-sm">Parados há +60 dias: <b className={r.estoque.parados ? "text-red-600" : ""}>{r.estoque.parados}</b></p>
          </section>
        </div>

        {r.dre.vendas.length > 0 && (
          <section className={bloco}>
            <h2 className="font-semibold mb-2">Carros vendidos</h2>
            {r.dre.vendas.map((v) => <p key={v.id} className="flex justify-between gap-3 text-sm py-1 border-b border-zinc-100 dark:border-zinc-800 last:border-0"><span className="truncate">{v.titulo}{v.dias !== null ? <span className="text-zinc-500"> · {v.dias} dias</span> : null}</span><span className="shrink-0">{R(v.vendaCents)} · {v.lucroCents === null ? <span className="text-zinc-500">falta a compra</span> : <b className={v.lucroCents >= 0 ? "text-emerald-600" : "text-red-600"}>{R(v.lucroCents)}</b>}</span></p>)}
          </section>
        )}
        <p className="text-[11px] text-zinc-400 text-center">Gerado pelo Legacy One em {new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</p>
      </div>
    </CascaDaLoja>
  );
}
