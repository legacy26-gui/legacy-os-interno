import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { exigirLojista } from "@/lib/loja/sessao";
import { dreDoMes, limitesDoMes, mesAtual } from "@/lib/loja/financeiro";
import { FORMAS_DE_VENDA } from "@/lib/loja/financeiro-tipos";
import { CascaDaLoja, TopoDaTela } from "../casca";
import { DespesaDaLoja, ApagarDespesa } from "./despesa";
import { DespesasFixas } from "./fixas";
import { configDaLoja } from "@/lib/loja/config";

export const metadata = { title: "Financeiro — Legacy One" };
const R = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

export default async function Financeiro({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const l = await exigirLojista();
  if (!l.ehDono) redirect("/loja");
  const { m } = await searchParams;
  const atual = mesAtual();
  const [ano, mes] = /^\d{4}-\d{2}$/.test(m ?? "") ? m!.split("-").map(Number) : [atual.ano, atual.mes];
  const d = await dreDoMes(l.clientId, ano, mes);
  const { de, ate } = limitesDoMes(ano, mes);
  const cfg = await configDaLoja(l.clientId);
  const despesas = await prisma.lojaCusto.findMany({ where: { clientId: l.clientId, carroId: null, data: { gte: de, lt: ate } }, orderBy: { data: "desc" } });
  const ant = mes === 1 ? `${ano - 1}-12` : `${ano}-${String(mes - 1).padStart(2, "0")}`;
  const prox = mes === 12 ? `${ano + 1}-01` : `${ano}-${String(mes + 1).padStart(2, "0")}`;
  const ehAtual = ano === atual.ano && mes === atual.mes;
  const linhas: { r: string; v: number | null; forte?: boolean; menos?: boolean; sub?: string }[] = [
    { r: "Receita de vendas", v: d.receitaCents, sub: `${d.vendas.length} carro${d.vendas.length === 1 ? "" : "s"}` },
    { r: "Custo dos carros vendidos", v: -d.cmvCents, menos: true, sub: `compra + gastos${cfg.comissao.tipo !== "nenhuma" ? " + comissão" : ""} de cada carro${d.semCompra ? " (incompleto)" : ""}` },
    { r: "Lucro bruto", v: d.lucroBrutoCents, forte: true },
    { r: "Retorno de financiamento", v: d.retornoCents },
    ...d.despesas.map((x) => ({ r: x.categoria, v: -x.valorCents, menos: true, sub: cfg.despesasFixas.some((f) => f.categoria === x.categoria) ? "despesa da loja (inclui fixa)" : "despesa da loja" })),
    { r: "Tráfego pago (Meta)", v: -d.trafegoCents, menos: true, sub: "investido em anúncios" },
    { r: "Lucro líquido", v: d.lucroLiquidoCents, forte: true },
  ];
  return (
    <CascaDaLoja>
      <TopoDaTela titulo="Financeiro" sub={`DRE de ${d.nome}`} acao={
        <div className="flex items-center gap-1 shrink-0">
          <Link href={`/loja/relatorio?m=${ano}-${String(mes).padStart(2, "0")}`} className="px-3 py-1.5 rounded-lg bg-yellow-400 text-[#090B0D] text-sm font-semibold mr-1">Relatório</Link>
          <Link href={`/loja/financeiro?m=${ant}`} className="px-3 py-1.5 rounded-lg bg-zinc-900/10 dark:bg-white/10 text-sm">‹</Link>
          {!ehAtual && <Link href={`/loja/financeiro?m=${prox}`} className="px-3 py-1.5 rounded-lg bg-zinc-900/10 dark:bg-white/10 text-sm">›</Link>}
        </div>
      } />
      <div className="max-w-[1200px] mx-auto px-4 sm:px-8 py-5 grid lg:grid-cols-[minmax(0,1fr)_380px] gap-5 items-start">
        <div className="flex flex-col gap-4 min-w-0">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { r: "Vendas", v: String(d.vendas.length) },
              { r: "Faturamento", v: R(d.receitaCents) },
              { r: "Lucro líquido", v: d.lucroLiquidoCents === null ? "—" : R(d.lucroLiquidoCents), cor: d.lucroLiquidoCents === null ? "" : d.lucroLiquidoCents >= 0 ? "text-emerald-600" : "text-red-600" },
              { r: "Margem", v: d.margemPct === null ? "—" : `${String(d.margemPct).replace(".", ",")}%` },
            ].map((c) => <div key={c.r} className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4"><p className={`text-xl sm:text-2xl font-semibold ${c.cor ?? ""}`}>{c.v}</p><p className="text-xs text-zinc-500 font-semibold">{c.r}</p></div>)}
          </div>
          {d.semCompra > 0 && (
            <div className="rounded-xl bg-white dark:bg-[#111419] border border-zinc-200 dark:border-zinc-800 border-l-2 border-l-yellow-400 px-4 py-3 text-sm">
              <p className="font-semibold">Falta o valor de compra para calcular o lucro</p>
              <ul className="mt-1.5 flex flex-col gap-1">
                {d.vendas.filter((v) => v.semCompra).map((v) => (
                  <li key={v.id}>{v.carroId ? <Link href={`/loja/estoque/${v.carroId}`} className="underline underline-offset-2 hover:text-yellow-600 dark:hover:text-yellow-400">{v.titulo}</Link> : v.titulo}</li>
                ))}
              </ul>
            </div>
          )}
          <section className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 overflow-hidden">
            <h2 className="font-semibold px-5 pt-4 pb-2">DRE — {d.nome}</h2>
            {linhas.map((x) => (
              <div key={x.r + x.sub} className={`flex items-center gap-3 px-5 py-2.5 border-t border-zinc-100 dark:border-zinc-800 ${x.forte ? "bg-zinc-50 dark:bg-zinc-800/50" : ""}`}>
                <span className={`flex-1 ${x.forte ? "font-semibold" : x.menos ? "pl-3" : ""}`}>{x.menos ? "(−) " : ""}{x.r}{x.sub && <span className="block text-[11px] text-zinc-500 font-normal">{x.sub}</span>}</span>
                <span className={`font-semibold tabular-nums ${x.v === null ? "text-sm text-amber-700 dark:text-amber-400" : x.forte ? (x.v >= 0 ? "text-emerald-600 text-lg" : "text-red-600 text-lg") : x.v < 0 ? "text-zinc-600 dark:text-zinc-300" : ""}`}>{x.v === null ? "Falta a compra" : R(x.v)}</span>
              </div>
            ))}
          </section>
          <section className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5">
            <h2 className="font-semibold mb-2">Carros vendidos no mês</h2>
            {d.vendas.length === 0 && <p className="text-sm text-zinc-500">Nenhuma venda registrada. Registre em Estoque → carro → Registrar venda (ou pelo WhatsApp: &quot;vendi o Compass por 135 mil&quot;).</p>}
            {d.vendas.map((v) => (
              <Link key={v.id} href={v.carroId ? `/loja/estoque/${v.carroId}` : "#"} className="flex items-center gap-3 text-sm border-b border-zinc-100 dark:border-zinc-800 last:border-0 py-2.5">
                <span className="flex-1 min-w-0"><b className="block truncate">{v.titulo}</b><span className="text-[11px] text-zinc-500">{FORMAS_DE_VENDA[v.forma] ?? v.forma}{v.dias !== null ? ` · ${v.dias} dias no pátio` : ""}{v.semCompra ? "" : ` · custo ${R(v.custoCents)}`}</span></span>
                <span className="text-right"><b>{R(v.vendaCents)}</b><span className={`block text-xs font-semibold ${v.lucroCents === null ? "text-amber-700 dark:text-amber-400" : v.lucroCents >= 0 ? "text-emerald-600" : "text-red-600"}`}>{v.lucroCents === null ? "Lançar compra" : R(v.lucroCents)}</span></span>
              </Link>
            ))}
          </section>
        </div>
        <aside className="flex flex-col gap-4">
          <DespesaDaLoja />
          <DespesasFixas inicial={cfg.despesasFixas} />
          <section className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5">
            <h2 className="font-semibold mb-1">Despesas do mês</h2>
            {despesas.length === 0 && <p className="text-sm text-zinc-500">Nenhuma ainda.</p>}
            {despesas.map((x) => (
              <div key={x.id} className="flex items-center gap-2 text-sm py-2 border-b border-zinc-100 dark:border-zinc-800 last:border-0">
                <span className="flex-1 min-w-0"><b>{x.categoria}</b>{x.descricao ? <span className="text-zinc-500"> · {x.descricao}</span> : null}<span className="block text-[11px] text-zinc-500">{x.data.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}{x.origem === "whatsapp" ? " · pelo WhatsApp" : ""}</span></span>
                <b>{R(x.valorCents)}</b><ApagarDespesa id={x.id} />
              </div>
            ))}
          </section>
          <p className="text-xs text-zinc-500 px-1">Dá pra lançar pelo WhatsApp com a Áquila: &quot;gastei 800 de funilaria no Compass&quot;, &quot;paguei 5 mil de aluguel&quot;, &quot;vendi o Onix por 62 mil&quot;, &quot;como tá o mês?&quot;.</p>
        </aside>
      </div>
    </CascaDaLoja>
  );
}
