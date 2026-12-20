import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { exigirLojista } from "@/lib/loja/sessao";
import { custosPorCarro } from "@/lib/loja/financeiro";
import { CascaDaLoja, TopoDaTela } from "../casca";

export const metadata = { title: "Estoque — Legacy One" };
const agoraMs = () => Date.now();
const R = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

export default async function Estoque({ searchParams }: { searchParams: Promise<{ aba?: string; q?: string }> }) {
  const l = await exigirLojista();
  const { aba, q } = await searchParams;
  const vendidos = aba === "vendidos";
  const sessenta = new Date(agoraMs() - 60 * 86_400_000);
  const carros = await prisma.estoqueCarro.findMany({
    where: {
      clientId: l.clientId,
      ...(vendidos ? { OR: [{ venda: { isNot: null } }, { sumiuEm: { gte: sessenta } }] } : { sumiuEm: null, venda: null }),
      ...(q ? { titulo: { contains: q, mode: "insensitive" as const } } : {}),
    },
    orderBy: vendidos ? { sumiuEm: { sort: "desc", nulls: "first" } } : { primeiraVezEm: "asc" },
    select: { id: true, titulo: true, anoModelo: true, km: true, precoCents: true, foto: true, primeiraVezEm: true, sumiuEm: true, fipeCents: true, venda: { select: { vendaCents: true, retornoCents: true, vendidoEm: true } } },
    take: 400,
  });
  const custos = l.ehDono ? await custosPorCarro(l.clientId, carros.map((c) => c.id), new Map(carros.map((c) => [c.id, c.venda?.vendaCents ?? c.precoCents]))) : new Map();
  const agora = agoraMs();
  const lista = carros.map((c) => {
    const k = custos.get(c.id) ?? { compraCents: 0, gastosCents: 0 };
    const custo = k.compraCents + k.gastosCents;
    const fim = c.venda?.vendidoEm ?? c.sumiuEm ?? new Date(agora);
    const preco = c.venda ? c.venda.vendaCents + c.venda.retornoCents : c.precoCents ?? 0;
    return { ...c, custo, compra: k.compraCents, dias: Math.round((fim.getTime() - c.primeiraVezEm.getTime()) / 86_400_000), margem: k.compraCents && preco ? preco - custo : null };
  });
  const semCompra = lista.filter((c) => !c.compra).length;
  const investido = lista.reduce((s, c) => s + c.custo, 0);
  const margemPrevista = lista.reduce((s, c) => s + (c.margem ?? 0), 0);
  return (
    <CascaDaLoja>
      <TopoDaTela titulo="Estoque" sub={vendidos ? "Vendidos e saídas dos últimos 60 dias" : `${lista.length} carros no pátio`} acao={l.ehDono ? <Link href="/loja/financeiro" className="text-sm bg-yellow-400 text-[#090B0D] font-semibold rounded-lg px-3 py-1.5 shrink-0">DRE</Link> : undefined} />
      <div className="max-w-[1400px] mx-auto px-4 sm:px-8 py-5 flex flex-col gap-4">
        <div className="flex flex-wrap gap-2 items-center">
          {[{ v: "", r: "No pátio" }, { v: "vendidos", r: "Vendidos" }].map((a) => <Link key={a.r} href={`/loja/estoque${a.v ? `?aba=${a.v}` : ""}`} className={`text-sm font-semibold px-4 py-2 rounded-full ${(aba ?? "") === a.v ? "bg-zinc-900 text-white dark:bg-white dark:text-[#090B0D]" : "bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800"}`}>{a.r}</Link>)}
          <form className="flex-1 min-w-48">{aba && <input type="hidden" name="aba" value={aba} />}<input name="q" defaultValue={q} placeholder="Buscar carro" className="w-full px-4 py-2 rounded-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-base sm:text-sm outline-none focus:ring-2 focus:ring-yellow-400" /></form>
        </div>
        {l.ehDono && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4"><p className="text-xl font-semibold">{R(investido)}</p><p className="text-xs text-zinc-500 font-semibold">{vendidos ? "Custo dos vendidos" : "Dinheiro investido no pátio"}</p></div>
            <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4"><p className={`text-xl font-semibold ${margemPrevista >= 0 ? "text-emerald-600" : "text-red-600"}`}>{R(margemPrevista)}</p><p className="text-xs text-zinc-500 font-semibold">{vendidos ? "Lucro nos carros" : "Lucro previsto (pelo preço do site)"}</p></div>
            {semCompra > 0 && <div className="col-span-2 sm:col-span-1 rounded-2xl bg-white dark:bg-[#111419] border border-zinc-200 dark:border-zinc-800 border-l-2 border-l-yellow-400 p-4"><p className="text-xl font-semibold">{semCompra}</p><p className="text-xs font-semibold">carros sem o valor de compra — lance pra ver a margem certa</p></div>}
          </div>
        )}
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {lista.map((c) => (
            <Link key={c.id} href={`/loja/estoque/${c.id}`} className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-yellow-400 overflow-hidden flex">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {c.foto ? <img src={c.foto} alt="" className="w-32 h-full min-h-28 object-cover shrink-0" /> : <div className="w-32 min-h-28 bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-3xl shrink-0"></div>}
              <div className="p-3 min-w-0 flex-1 flex flex-col gap-1">
                <p className="font-semibold text-sm leading-tight line-clamp-2">{c.titulo}</p>
                <p className="text-xs text-zinc-500">{[c.anoModelo, c.km ? `${c.km.toLocaleString("pt-BR")} km` : null].filter(Boolean).join(" · ")}</p>
                <p className="font-semibold flex items-baseline gap-2 flex-wrap">{c.venda ? <span className="text-emerald-600">vendido {R(c.venda.vendaCents)}</span> : c.precoCents ? R(c.precoCents) : "sem preço"}
                  {c.fipeCents && (c.venda?.vendaCents ?? c.precoCents) ? (() => { const d = Math.round((((c.venda?.vendaCents ?? c.precoCents)! - c.fipeCents) / c.fipeCents) * 100); return <span className="text-[11px] font-semibold text-zinc-500">FIPE {R(c.fipeCents)} <span className={d > 5 ? "text-red-600" : d < -5 ? "text-emerald-600" : ""}>({d > 0 ? "+" : ""}{d}%)</span></span>; })() : null}
                </p>
                <div className="flex flex-wrap gap-1 text-[10px] font-semibold mt-auto">
                  <span className={`px-1.5 py-0.5 rounded ${c.dias > 60 && !c.venda ? "bg-red-500/15 text-red-600" : "bg-zinc-100 dark:bg-zinc-800"}`}>{c.dias} dias</span>
                  {l.ehDono && (c.compra ? <span className={`px-1.5 py-0.5 rounded ${(c.margem ?? 0) >= 0 ? "bg-emerald-500/15 text-emerald-700" : "bg-red-500/15 text-red-600"}`}>margem {R(c.margem ?? 0)}</span> : <span className="px-1.5 py-0.5 rounded bg-yellow-400/25 text-yellow-800 dark:text-yellow-300">lançar compra</span>)}
                  {!c.venda && c.sumiuEm && <span className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800">saiu do site</span>}
                </div>
              </div>
            </Link>
          ))}
        </div>
        {lista.length === 0 && <p className="text-sm text-zinc-500 text-center py-10">Nenhum carro aqui.</p>}
      </div>
    </CascaDaLoja>
  );
}
