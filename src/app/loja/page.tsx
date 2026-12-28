import { exigirLojista } from "@/lib/loja/sessao";
import { painelDoFalcao, reais, PARADO_DIAS, type CarroDoFalcao } from "@/lib/loja/falcao";
import { BotaoSair } from "./formularios";
import { IconeDaAquila } from "./aquila-marca";
import { SUGESTOES_DO_DONO } from "./sugestoes";
import Link from "next/link";
import { CascaDaLoja } from "./casca";
import { HojeDoVendedor } from "./hoje-do-vendedor";
import { recadosDaAquila } from "@/lib/loja/recado";

export const metadata = { title: "Painel — Legacy One" };

/** Dinheiro que cabe no card: acima de R$ 1 mi vira "R$ 2,50 mi". */
const curto = (cents: number) => (cents >= 100_000_000 ? `R$ ${(cents / 100_000_000).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} mi` : reais(cents));

const TOM = {
  urgente: { barra: "bg-red-500", chip: "bg-red-500/10 text-red-600 dark:text-red-400", rotulo: "Urgente" },
  atencao: { barra: "bg-amber-500", chip: "bg-amber-500/10 text-amber-700 dark:text-amber-400", rotulo: "Atenção" },
  destaque: { barra: "bg-emerald-500", chip: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400", rotulo: "Oportunidade" },
  ok: { barra: "bg-zinc-400", chip: "bg-zinc-500/10 text-foreground-muted", rotulo: "" },
} as const;

type Card = { rotulo: string; valor: string; explica: string; destaque?: "bom" | "ruim" };

export default async function PainelDaLoja() {
  const l = await exigirLojista();
  if (!l.ehDono) return <HojeDoVendedor l={l} />;
  const p = await painelDoFalcao(l.clientId);
  const estrategias = p.carros.filter((c) => c.estrategia).sort((a, b) => ordem(a) - ordem(b));
  const urgentes = estrategias.filter((c) => c.estrategia!.tom === "urgente").length;
  const recados = recadosDaAquila(p, l.ehDono);
  const nomeLoja = l.client.nomeNoApp || l.client.companyName;
  const hoje = new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", day: "2-digit", month: "long" });

  const estoque: Card[] = [
    { rotulo: "Carros em estoque", valor: String(p.estoque), explica: p.ticketMedioCents ? `Preço médio ${reais(p.ticketMedioCents)}` : "Carros no site hoje" },
    ...(l.ehDono ? [{ rotulo: "Valor em estoque", valor: p.valorEstoqueCents ? curto(p.valorEstoqueCents) : "—", explica: "Soma dos preços anunciados" }] : []),
    { rotulo: "Tempo médio parado", valor: p.diasMedioEmEstoque !== null ? `${p.diasMedioEmEstoque} dias` : "—", explica: "Há quanto tempo, em média, os carros de hoje estão no estoque" },
    { rotulo: "Giro médio", valor: p.giroMedio !== null ? `${p.giroMedio} dias` : "—", explica: "Quanto um carro leva, em média, da entrada até sair (6 meses)", destaque: p.giroMedio !== null && p.giroMedio <= 30 ? "bom" : undefined },
  ];
  const custoVenda = p.vendasNoMes && p.investimentoMesCents ? Math.round(p.investimentoMesCents / p.vendasNoMes) : null;
  const retorno = p.investimentoMesCents && p.vendidoNoMesCents ? Math.round(p.vendidoNoMesCents / p.investimentoMesCents) : null;
  const trafego: Card[] = l.ehDono
    ? [
        { rotulo: "Investido em tráfego", valor: reais(p.investimentoMesCents), explica: "Anúncios pagos (Meta) neste mês" },
        { rotulo: "Leads do tráfego", valor: String(p.leadsMes), explica: "Pessoas que chamaram pelos anúncios no mês" },
        { rotulo: "Vendas do tráfego", valor: String(p.vendasNoMes), explica: p.vendidoNoMesCents ? `${reais(p.vendidoNoMesCents)} vendidos por clientes que vieram dos anúncios` : "Vendas de clientes que vieram dos anúncios" },
        { rotulo: retorno ? "Retorno do tráfego" : "Custo por venda", valor: retorno ? `${retorno}x` : custoVenda ? reais(custoVenda) : "—", explica: retorno ? `Cada R$ 1 investido virou R$ ${retorno} em vendas${custoVenda ? ` · ${reais(custoVenda)} por venda` : ""}` : "Investimento ÷ vendas do tráfego", destaque: retorno && retorno >= 10 ? "bom" : undefined },
      ]
    : [{ rotulo: "Vendas do tráfego", valor: String(p.vendasNoMes), explica: "Vendas de clientes que vieram dos anúncios no mês" }];
  const alertas: Card[] = [
    { rotulo: `Parados +${PARADO_DIAS} dias`, valor: String(p.parados.length), explica: "Carros que já passaram do tempo normal de venda", destaque: p.parados.length ? "ruim" : undefined },
    { rotulo: "Acima da FIPE", valor: String(p.acimaFipe.length), explica: p.semFipe ? `Preço maior que a tabela · ${p.semFipe} ainda sem FIPE` : "Preço anunciado maior que a tabela FIPE", destaque: p.acimaFipe.length ? "ruim" : undefined },
    { rotulo: "FIPE caiu", valor: String(p.fipeCaiu.length), explica: "Carros cuja FIPE baixou nos últimos 45 dias", destaque: p.fipeCaiu.length ? "ruim" : undefined },
    { rotulo: "Saídas em 30 dias", valor: String(p.saidas30), explica: p.coberturaMeses ? `Nesse ritmo, o estoque gira em ${p.coberturaMeses} mês(es)` : "Carros que saíram do site (vendidos)" },
  ];

  return (
    <CascaDaLoja>
      {/* Cabeçalho institucional (campanha "Legacy — A Evolução"): fundo profundo, título leve e espaçado */}
      <header className="bg-[#FFFFFF] dark:bg-[#0C0E11] text-zinc-900 dark:text-[#F5F5F5] border-b border-zinc-200 dark:border-[#282C32]">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-8 py-7 sm:py-10 flex flex-col lg:flex-row lg:items-end gap-6 lg:gap-10">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/loja/l1.webp" alt="Legacy One" className="h-6 w-6 lg:hidden" />
              <p className="lo-rotulo text-zinc-600 dark:text-[#9298A1]">{hoje}</p>
            </div>
            <h1 className="lo-titulo text-xl sm:text-3xl mt-3 truncate">{nomeLoja}</h1>
            <div className="text-[13px] text-zinc-600 dark:text-[#9298A1] mt-2 flex items-center gap-3">Olá, {l.nome.split(" ")[0]} · {l.ehDono ? "Dono" : "Vendedor"} <span className="text-zinc-300 dark:text-[#282C32]">|</span><BotaoSair /></div>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:gap-3 lg:w-[420px]">
            {[
              { n: urgentes, r: "Urgentes", cor: urgentes ? "text-red-600 dark:text-red-400" : "" },
              { n: p.saidas30, r: "Saídas · 30 dias", cor: "" },
              { n: p.giroMedio ?? "—", r: "Dias de giro", cor: "text-[#FFD000]" },
            ].map((x) => (
              <div key={x.r} className="rounded-2xl border border-zinc-200 dark:border-[#282C32] bg-[#FFFFFF] dark:bg-[#111419] px-4 py-3.5">
                <p className="lo-rotulo text-zinc-600 dark:text-[#9298A1] !text-[9px]">{x.r}</p>
                <p className={`text-2xl font-light tabular-nums mt-1 ${x.cor}`}>{x.n}</p>
              </div>
            ))}
          </div>
        </div>
      </header>

      <div className="max-w-[1400px] mx-auto px-4 sm:px-8 py-6 flex flex-col gap-6">
        {/* A Áquila vem primeiro: perguntar é mais rápido que procurar nos quadros. */}
        <section className="rounded-2xl bg-yellow-400 text-[#090B0D] p-5 sm:p-6 flex flex-col gap-4">
          <div className="flex items-center gap-3.5">
            <IconeDaAquila size={44} />
            <h2 className="text-lg sm:text-xl font-semibold">O que você quer resolver hoje, {l.nome.split(" ")[0]}?</h2>
          </div>
          <form action="/loja/aquila" className="flex gap-2">
            <input name="p" required maxLength={800} aria-label="Pergunte à Áquila" placeholder="Pergunte à Áquila" className="flex-1 min-w-0 px-4 py-3 rounded-xl bg-white text-[#090B0D] placeholder:text-zinc-500 text-base outline-none focus:ring-2 focus:ring-[#090B0D]" />
            <button className="px-5 rounded-xl bg-[#090B0D] text-white font-semibold">Perguntar</button>
          </form>
          <div className="flex flex-wrap gap-2">
            {SUGESTOES_DO_DONO.slice(0, 3).map((x) => <Link key={x} href={`/loja/aquila?p=${encodeURIComponent(x)}`} prefetch={false} className="min-h-11 px-4 py-2 inline-flex items-center rounded-xl text-sm font-medium border border-[#090B0D]/25 hover:border-[#090B0D]">{x}</Link>)}
          </div>
        </section>
        <main className="flex flex-col gap-6 min-w-0">
          {recados.length > 0 && (
            <section className="relative overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-[#FFFFFF] dark:bg-black text-zinc-900 dark:text-white p-4 sm:p-5 sm:pr-56 flex flex-col gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/loja/aquila.webp" alt="" aria-hidden className="hidden sm:block absolute bottom-0 right-3 h-40 my-auto top-0 invert dark:invert-0 opacity-10 dark:opacity-20 w-auto object-contain object-bottom pointer-events-none select-none" />
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/loja/aquila-rosto.webp" alt="" className="w-10 h-10 rounded-xl" />
                <div>
                  <h2 className="text-sm font-semibold uppercase tracking-widest text-yellow-700 dark:text-yellow-400">Recado da Áquila</h2>
                  
                </div>
              </div>
              <div className="grid md:grid-cols-2 gap-3 relative">
                {recados.map((x) => (
                  <div key={x.titulo} className={`rounded-xl p-3.5 border-l-4 bg-zinc-900/[0.05] dark:bg-white/[0.05] ${x.tipo === "puxao" ? "border-red-500" : x.tipo === "elogio" ? "border-emerald-400" : "border-yellow-400"}`}>
                    <p className="font-semibold text-sm">{x.tipo === "puxao" ? "" : x.tipo === "elogio" ? "" : ""}{x.titulo}</p>
                    <p className="text-sm text-zinc-700 dark:text-white/75 mt-1 leading-relaxed">{x.texto}</p>
                  </div>
                ))}
              </div>
            </section>
          )}
          <Grupo titulo="Estoque" cards={estoque} />
          <Grupo titulo={l.ehDono ? "Tráfego pago · este mês" : "Tráfego · este mês"} cards={trafego} />
          <Grupo titulo="Alertas" cards={alertas} />

          {/* O que fazer com cada carro */}
          <section className="flex flex-col gap-3">
            <div className="flex items-end justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold tracking-tight">O que fazer com cada carro</h2>
                <p className="text-sm text-foreground-muted">Os mais urgentes primeiro</p>
              </div>
              <span className="text-xs text-foreground-muted shrink-0">{estrategias.length} carro(s)</span>
            </div>
            {estrategias.length === 0 ? <p className="text-sm text-emerald-600 rounded-2xl border border-border bg-surface p-4">Estoque saudável — nenhum carro pedindo ação agora.</p> : (
              <div className="rounded-2xl border border-border bg-surface divide-y divide-border overflow-hidden">
                {estrategias.slice(0, 15).map((c) => <LinhaDeEstrategia key={c.id} c={c} />)}
              </div>
            )}
          </section>

          <div className="grid xl:grid-cols-2 gap-6 items-start">
            <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5 flex flex-col gap-2">
              <h2 className="font-semibold">O que mais vende aqui <span className="text-xs font-normal text-foreground-muted">(saídas, 6 meses)</span></h2>
              {p.maisVendidos.length === 0 ? <p className="text-sm text-foreground-muted">Ainda sem saídas registradas.</p> : p.maisVendidos.map((m, i) => (
                <div key={m.modelo} className="flex items-center gap-3 text-sm border-b border-border last:border-0 py-1.5">
                  <span className="w-6 text-foreground-muted font-semibold">{i + 1}</span>
                  <span className="flex-1 font-semibold truncate">{m.modelo}</span>
                  <span className="text-foreground-muted">{m.saidas} saída(s)</span>
                  <span className="text-xs text-foreground-muted w-16 text-right">~{m.diasMedio} dias</span>
                </div>
              ))}
              {p.faixaTop && <p className="text-xs text-foreground-muted mt-1">Faixa de preço que mais sai: <b>{p.faixaTop.rotulo}</b> ({p.faixaTop.n} saídas).</p>}
            </section>
            <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5 flex flex-col gap-2">
              <h2 className="font-semibold">Acima da FIPE</h2>
              {p.acimaFipe.length === 0 ? <p className="text-sm text-foreground-muted">Nenhum carro acima da FIPE.</p> : p.acimaFipe.slice(0, 10).map((c) => (
                <a key={c.id} href={c.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 text-sm border-b border-border last:border-0 py-1.5 hover:bg-surface-muted rounded min-w-0">
                  <span className="flex-1 truncate font-semibold min-w-0">{c.titulo}</span>
                  <span className="text-xs text-foreground-muted shrink-0 hidden sm:inline">{c.precoCents ? reais(c.precoCents) : "—"} · FIPE {c.fipeCents ? reais(c.fipeCents) : "—"}</span>
                  <span className={`text-xs font-semibold w-14 text-right shrink-0 ${c.vsFipe! >= 10 ? "text-red-500" : "text-amber-600"}`}>+{c.vsFipe}%</span>
                </a>
              ))}
            </section>
          </div>

          {p.fipeCaiu.length > 0 && (
            <section className="rounded-2xl border border-red-500/30 bg-red-500/5 p-4 sm:p-5 flex flex-col gap-2">
              <h2 className="font-semibold">A FIPE caiu</h2>
              {p.fipeCaiu.map((c) => (
                <a key={c.id} href={c.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 text-sm border-b border-border last:border-0 py-1.5 min-w-0">
                  <span className="flex-1 truncate font-semibold min-w-0">{c.titulo}</span>
                  <span className="text-xs text-foreground-muted shrink-0 hidden sm:inline">FIPE {reais(c.fipeAntesCents!)} → {reais(c.fipeCents!)} · seu preço {c.precoCents ? reais(c.precoCents) : "—"}</span>
                  <span className="text-xs font-semibold text-red-500 w-14 text-right shrink-0">−{c.quedaFipe}%</span>
                </a>
              ))}
            </section>
          )}

          <section className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold tracking-tight">Estoque por tempo parado</h2>
            <div className="grid sm:grid-cols-2 2xl:grid-cols-3 gap-2">
              {p.carros.map((c) => (
                <a key={c.id} href={c.url} target="_blank" rel="noreferrer" className="flex gap-3 items-center rounded-xl border border-border bg-surface p-2.5 hover:shadow-md min-w-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {c.foto ? <img src={c.foto} alt="" className="w-16 h-12 rounded-lg object-cover shrink-0" /> : <div className="w-16 h-12 rounded-lg bg-surface-muted shrink-0" />}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold truncate">{c.titulo}</p>
                    <p className="text-xs text-foreground-muted truncate">{c.precoCents ? reais(c.precoCents) : "—"}{c.vsFipe !== null ? ` · FIPE ${c.vsFipe > 0 ? "+" : ""}${c.vsFipe}%` : ""}{c.baixouPreco ? " · ⬇ já baixou" : ""}</p>
                  </div>
                  <span className={`text-xs font-semibold px-2 py-1 rounded-full shrink-0 ${c.dias >= 90 ? "bg-red-500/15 text-red-600" : c.dias >= PARADO_DIAS ? "bg-amber-500/15 text-amber-700" : "bg-surface-muted text-foreground-muted"}`}>{c.dias}d</span>
                </a>
              ))}
            </div>
            {p.estoque === 0 && <p className="text-sm text-foreground-muted">O estoque desta loja ainda não está ligado. Fale com a Legacy pra conectar o site/sistema de estoque.</p>}
          </section>
          <p className="text-[11px] text-foreground-muted">“Saídas” = carros que saíram do site da loja (quase sempre vendidos). “Vendas do tráfego” = vendas registradas como vindas dos anúncios.</p>
        </main>

      </div>
    </CascaDaLoja>
  );
}

const ordem = (c: CarroDoFalcao) => ({ urgente: 0, atencao: 1, destaque: 2, ok: 3 })[c.estrategia?.tom ?? "ok"] * 1000 - c.dias;

function Grupo({ titulo, cards }: { titulo: string; cards: Card[] }) {
  const cols = cards.length >= 4 ? "lg:grid-cols-4" : cards.length === 3 ? "lg:grid-cols-3" : cards.length === 2 ? "lg:grid-cols-2" : "lg:grid-cols-1";
  return (
    <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
      <h2 className="px-4 sm:px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.2em] bg-zinc-100 dark:bg-zinc-800/60 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-2"><span className="w-1.5 h-4 rounded-full bg-yellow-400" aria-hidden />{titulo}</h2>
      <div className={`grid grid-cols-2 ${cols}`}>
        {cards.map((c, i) => (
          <div key={c.rotulo} className={`p-4 sm:p-5 flex flex-col gap-1 min-w-0 border-zinc-200 dark:border-zinc-800 ${i % 2 === 1 ? "border-l" : ""} ${i >= 2 ? "border-t lg:border-t-0" : ""} ${i > 0 ? "lg:border-l" : "lg:border-l-0"}`}>
            <p className="text-xs font-semibold text-zinc-500">{c.rotulo}</p>
            <p className={`text-2xl sm:text-[28px] font-semibold tabular-nums tracking-tight leading-none mt-1 ${c.destaque === "ruim" ? "text-red-600 dark:text-red-400" : c.destaque === "bom" ? "text-emerald-600 dark:text-emerald-400" : ""}`}>{c.valor}</p>
            <p className="text-[11px] leading-snug text-zinc-500 mt-1">{c.explica}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function LinhaDeEstrategia({ c }: { c: CarroDoFalcao }) {
  const e = c.estrategia!;
  const t = TOM[e.tom];
  return (
    <a href={c.url} target="_blank" rel="noreferrer" className="relative flex gap-3 sm:gap-4 p-3 sm:p-4 hover:bg-surface-muted/60 transition-colors">
      <span className={`absolute left-0 top-0 bottom-0 w-1 ${t.barra}`} aria-hidden />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {c.foto ? <img src={c.foto} alt="" className="w-20 h-16 sm:w-24 sm:h-[72px] rounded-xl object-cover shrink-0" /> : <div className="w-20 h-16 rounded-xl bg-surface-muted shrink-0" />}
      <div className="min-w-0 flex-1 flex flex-col gap-1">
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full ${t.chip}`}>{t.rotulo}</span>
          <span className="text-sm font-semibold">{e.titulo}</span>
        </div>
        <p className="text-sm font-semibold leading-snug line-clamp-1">{c.titulo}</p>
        <div className="flex flex-wrap gap-1.5 text-[11px]">
          <span className="px-1.5 py-0.5 rounded bg-surface-muted">{c.dias} dias</span>
          {c.precoCents && <span className="px-1.5 py-0.5 rounded bg-surface-muted">{reais(c.precoCents)}</span>}
          {c.vsFipe !== null && <span className={`px-1.5 py-0.5 rounded ${c.vsFipe > 0 ? "bg-red-500/10 text-red-600" : "bg-surface-muted"}`}>FIPE {c.vsFipe > 0 ? "+" : ""}{c.vsFipe}%</span>}
        </div>
        <p className="text-xs text-foreground-muted leading-relaxed"><b className="text-foreground">Por quê:</b> {e.porque}</p>
        <p className="text-xs leading-relaxed"><b>O que fazer:</b> {e.acao}</p>
      </div>
    </a>
  );
}
