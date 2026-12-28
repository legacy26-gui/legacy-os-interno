import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { exigirLojista } from "@/lib/loja/sessao";
import { CascaDaLoja, TopoDaTela } from "../../casca";
import { FichaDoCarro } from "./ficha";
import { configDaLoja } from "@/lib/loja/config";
import { comissaoDoCarro } from "@/lib/loja/financeiro-tipos";

const R = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

export default async function Carro({ params }: { params: Promise<{ id: string }> }) {
  const l = await exigirLojista();
  const { id } = await params;
  const c = await prisma.estoqueCarro.findFirst({ where: { id, clientId: l.clientId }, include: { custos: { orderBy: { data: "desc" } }, venda: true } });
  if (!c) notFound();
  const cfg = await configDaLoja(l.clientId);
  const comissaoAuto = c.custos.some((x) => x.categoria === "Comissão") ? 0 : comissaoDoCarro(cfg.comissao, c.venda?.vendaCents ?? c.precoCents);
  const dias = Math.round(((c.venda?.vendidoEm ?? c.sumiuEm ?? new Date()).getTime() - c.primeiraVezEm.getTime()) / 86_400_000);
  const info = [
    { r: "Preço no site", v: c.precoCents ? R(c.precoCents) : "—" },
    { r: "FIPE", v: c.fipeCents ? R(c.fipeCents) : "—" },
    { r: "Dias no pátio", v: String(dias) },
    { r: "Ano / km", v: [c.anoModelo, c.km ? `${c.km.toLocaleString("pt-BR")} km` : null].filter(Boolean).join(" · ") || "—" },
  ];
  return (
    <CascaDaLoja>
      <TopoDaTela titulo={c.titulo} sub={c.venda ? `Vendido em ${c.venda.vendidoEm.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}` : c.sumiuEm ? "Saiu do site" : "No pátio"} acao={<Link href="/loja/estoque" className="text-sm text-yellow-700 dark:text-yellow-400 font-semibold shrink-0">← Estoque</Link>} />
      <div className="max-w-[1100px] mx-auto px-4 sm:px-8 py-5 grid lg:grid-cols-[380px_minmax(0,1fr)] gap-5 items-start">
        <section className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {c.foto ? <img src={c.foto} alt="" className="w-full aspect-[4/3] object-cover" /> : <div className="aspect-[4/3] bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-5xl"></div>}
          <div className="grid grid-cols-2 gap-px bg-zinc-200 dark:bg-zinc-800">
            {info.map((x) => <div key={x.r} className="bg-white dark:bg-zinc-900 p-3"><p className="text-[11px] text-zinc-500 font-semibold">{x.r}</p><p className="font-semibold">{x.v}</p></div>)}
          </div>
          <a href={c.url} target="_blank" rel="noreferrer" className="block text-center text-sm font-semibold py-3 text-yellow-700 dark:text-yellow-400">Ver no site da loja ↗</a>
        </section>
        {l.ehDono ? (
          <FichaDoCarro
            carroId={c.id} precoCents={c.precoCents} fipeCents={c.fipeCents} comissaoAutoCents={comissaoAuto} comissaoRegra={cfg.comissao.tipo === "pct" ? `${String(cfg.comissao.valor / 100).replace(".", ",")}% do preço` : cfg.comissao.tipo === "valor" ? "valor fixo da loja" : null}
            custos={c.custos.map((x) => ({ id: x.id, categoria: x.categoria, descricao: x.descricao, valorCents: x.valorCents, data: x.data.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }), origem: x.origem }))}
            venda={c.venda ? { vendaCents: c.venda.vendaCents, retornoCents: c.venda.retornoCents, forma: c.venda.forma, data: c.venda.vendidoEm.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) } : null}
          />
        ) : <p className="text-sm text-zinc-500">Custos e margem ficam só com o dono da loja.</p>}
      </div>
    </CascaDaLoja>
  );
}
