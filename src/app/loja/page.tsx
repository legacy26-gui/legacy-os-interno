import { exigirLojista } from "@/lib/loja/sessao";
import { painelDoFalcao, reais, PARADO_DIAS, type CarroDoFalcao } from "@/lib/loja/falcao";
import { BotaoSair } from "./formularios";
import { ConversaComFalcao } from "./conversa";
import { recadosDoFalcao } from "@/lib/loja/recado";

export const metadata = { title: "Falcão — Painel" };

/** Dinheiro que cabe no card: acima de R$ 1 mi vira "R$ 2,50 mi". */
const curto = (cents: number) => (cents >= 100_000_000 ? `R$ ${(cents / 100_000_000).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} mi` : reais(cents));

const TOM = {
  urgente: { barra: "bg-red-500", chip: "bg-red-500/10 text-red-600 dark:text-red-400", rotulo: "Urgente" },
  atencao: { barra: "bg-amber-500", chip: "bg-amber-500/10 text-amber-700 dark:text-amber-400", rotulo: "Atenção" },
  destaque: { barra: "bg-emerald-500", chip: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400", rotulo: "Oportunidade" },
  ok: { barra: "bg-zinc-400", chip: "bg-zinc-500/10 text-foreground-muted", rotulo: "" },
} as const;

type Card = { rotulo: string; valor: string; explica: string; destaque?: "bom" | "ruim" };

export default async function PainelDoFalcao() {
  const l = await exigirLojista();
  const p = await painelDoFalcao(l.clientId);
  const estrategias = p.carros.filter((c) => c.estrategia).sort((a, b) => ordem(a) - ordem(b));
  const urgentes = estrategias.filter((c) => c.estrategia!.tom === "urgente").length;
  const recados = recadosDoFalcao(p, l.ehDono);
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
    <div className="min-h-dvh bg-zinc-100 dark:bg-zinc-950">
      {/* Cabeçalho: preto com detalhe amarelo Legacy */}
      <header className="bg-black text-white border-b-2 border-yellow-400">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-8 py-5 sm:py-6 flex flex-col lg:flex-row lg:items-center gap-4 lg:gap-10">
          <div className="flex items-center gap-4 flex-1 min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/loja/falcao-rosto.webp" alt="Falcão" className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-yellow-400 object-cover shrink-0" />
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-[11px] font-bold tracking-[0.3em] uppercase text-yellow-400">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/loja/legacy-one.webp" alt="Legacy One" className="h-3.5 sm:h-4 w-auto" />
                <span className="text-white/25">·</span> Falcão <span className="text-white/30 tracking-normal font-medium normal-case hidden sm:inline">· {hoje}</span>
              </p>
              <h1 className="text-2xl sm:text-4xl font-black tracking-tight truncate">{nomeLoja}</h1>
              <p className="text-sm text-white/50">Olá, {l.nome.split(" ")[0]} · {l.ehDono ? "Dono" : "Vendedor"} <span className="mx-2 text-white/20">|</span><BotaoSair /></p>
            </div>
          </div>
          <div className="flex gap-2 sm:gap-3 overflow-x-auto [scrollbar-width:none]">
            {[
              { n: urgentes, r: "urgentes", cor: urgentes ? "text-red-400" : "text-white" },
              { n: p.saidas30, r: "saídas / 30 dias", cor: "text-yellow-400" },
              { n: p.giroMedio ?? "—", r: "dias de giro", cor: "text-yellow-400" },
            ].map((x) => (
              <div key={x.r} className="rounded-xl bg-white/[0.06] px-4 py-2.5 min-w-[104px] shrink-0">
                <p className={`text-2xl font-black tabular-nums ${x.cor}`}>{x.n}</p>
                <p className="text-[11px] text-white/50">{x.r}</p>
              </div>
            ))}
          </div>
        </div>
      </header>

      <div className="max-w-[1400px] mx-auto px-4 sm:px-8 py-6 grid lg:grid-cols-[minmax(0,1fr)_400px] gap-6 items-start">
        <main className="flex flex-col gap-6 min-w-0">
          {recados.length > 0 && (
            <section className="relative overflow-hidden rounded-2xl bg-black text-white p-4 sm:p-5 sm:pr-56 flex flex-col gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/loja/falcao.webp" alt="" aria-hidden className="hidden sm:block absolute bottom-0 right-3 h-[94%] max-h-64 w-auto object-contain object-bottom pointer-events-none select-none" />
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/loja/falcao-rosto.webp" alt="" className="sm:hidden w-10 h-10 rounded-xl bg-yellow-400" />
                <div>
                  <h2 className="text-sm font-bold uppercase tracking-widest text-yellow-400">Recado do Falcão</h2>
                  <p className="text-xs text-white/50">Sem enrolação: o que tá bom e o que precisa melhorar.</p>
                </div>
              </div>
              <div className="grid md:grid-cols-2 gap-3 relative">
                {recados.map((x) => (
                  <div key={x.titulo} className={`rounded-xl p-3.5 border-l-4 bg-white/[0.05] ${x.tipo === "puxao" ? "border-red-500" : x.tipo === "elogio" ? "border-emerald-400" : "border-yellow-400"}`}>
                    <p className="font-bold text-sm">{x.tipo === "puxao" ? "😤 " : x.tipo === "elogio" ? "👏 " : "💡 "}{x.titulo}</p>
                    <p className="text-sm text-white/75 mt-1 leading-relaxed">{x.texto}</p>
                  </div>
                ))}
              </div>
            </section>
          )}
          <Grupo titulo="Estoque" cards={estoque} />
          <Grupo titulo={l.ehDono ? "Tráfego pago · este mês" : "Tráfego · este mês"} cards={trafego} />
          <Grupo titulo="Alertas" cards={alertas} />

          {/* Estratégia do Falcão */}
          <section className="flex flex-col gap-3">
            <div className="flex items-end justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold tracking-tight">Estratégia do Falcão</h2>
                <p className="text-sm text-foreground-muted">O que fazer com cada carro, e por quê. Os mais urgentes primeiro.</p>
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
              <h2 className="font-bold">🏆 O que mais vende aqui <span className="text-xs font-normal text-foreground-muted">(saídas, 6 meses)</span></h2>
              {p.maisVendidos.length === 0 ? <p className="text-sm text-foreground-muted">Ainda sem saídas registradas.</p> : p.maisVendidos.map((m, i) => (
                <div key={m.modelo} className="flex items-center gap-3 text-sm border-b border-border last:border-0 py-1.5">
                  <span className="w-6 text-foreground-muted font-bold">{i + 1}</span>
                  <span className="flex-1 font-semibold truncate">{m.modelo}</span>
                  <span className="text-foreground-muted">{m.saidas} saída(s)</span>
                  <span className="text-xs text-foreground-muted w-16 text-right">~{m.diasMedio} dias</span>
                </div>
              ))}
              {p.faixaTop && <p className="text-xs text-foreground-muted mt-1">Faixa de preço que mais sai: <b>{p.faixaTop.rotulo}</b> ({p.faixaTop.n} saídas).</p>}
            </section>
            <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5 flex flex-col gap-2">
              <h2 className="font-bold">💲 Acima da FIPE</h2>
              {p.acimaFipe.length === 0 ? <p className="text-sm text-foreground-muted">Nenhum carro acima da FIPE.</p> : p.acimaFipe.slice(0, 10).map((c) => (
                <a key={c.id} href={c.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 text-sm border-b border-border last:border-0 py-1.5 hover:bg-surface-muted rounded min-w-0">
                  <span className="flex-1 truncate font-semibold min-w-0">{c.titulo}</span>
                  <span className="text-xs text-foreground-muted shrink-0 hidden sm:inline">{c.precoCents ? reais(c.precoCents) : "—"} · FIPE {c.fipeCents ? reais(c.fipeCents) : "—"}</span>
                  <span className={`text-xs font-bold w-14 text-right shrink-0 ${c.vsFipe! >= 10 ? "text-red-500" : "text-amber-600"}`}>+{c.vsFipe}%</span>
                </a>
              ))}
            </section>
          </div>

          {p.fipeCaiu.length > 0 && (
            <section className="rounded-2xl border border-red-500/30 bg-red-500/5 p-4 sm:p-5 flex flex-col gap-2">
              <h2 className="font-bold">📉 A FIPE caiu</h2>
              {p.fipeCaiu.map((c) => (
                <a key={c.id} href={c.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 text-sm border-b border-border last:border-0 py-1.5 min-w-0">
                  <span className="flex-1 truncate font-semibold min-w-0">{c.titulo}</span>
                  <span className="text-xs text-foreground-muted shrink-0 hidden sm:inline">FIPE {reais(c.fipeAntesCents!)} → {reais(c.fipeCents!)} · seu preço {c.precoCents ? reais(c.precoCents) : "—"}</span>
                  <span className="text-xs font-bold text-red-500 w-14 text-right shrink-0">−{c.quedaFipe}%</span>
                </a>
              ))}
            </section>
          )}

          <section className="flex flex-col gap-3">
            <h2 className="text-lg font-bold tracking-tight">Estoque por tempo parado</h2>
            <div className="grid sm:grid-cols-2 2xl:grid-cols-3 gap-2">
              {p.carros.map((c) => (
                <a key={c.id} href={c.url} target="_blank" rel="noreferrer" className="flex gap-3 items-center rounded-xl border border-border bg-surface p-2.5 hover:shadow-md min-w-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {c.foto ? <img src={c.foto} alt="" className="w-16 h-12 rounded-lg object-cover shrink-0" /> : <div className="w-16 h-12 rounded-lg bg-surface-muted shrink-0" />}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold truncate">{c.titulo}</p>
                    <p className="text-xs text-foreground-muted truncate">{c.precoCents ? reais(c.precoCents) : "—"}{c.vsFipe !== null ? ` · FIPE ${c.vsFipe > 0 ? "+" : ""}${c.vsFipe}%` : ""}{c.baixouPreco ? " · ⬇ já baixou" : ""}</p>
                  </div>
                  <span className={`text-xs font-bold px-2 py-1 rounded-full shrink-0 ${c.dias >= 90 ? "bg-red-500/15 text-red-600" : c.dias >= PARADO_DIAS ? "bg-amber-500/15 text-amber-700" : "bg-surface-muted text-foreground-muted"}`}>{c.dias}d</span>
                </a>
              ))}
            </div>
            {p.estoque === 0 && <p className="text-sm text-foreground-muted">O estoque desta loja ainda não está ligado. Fale com a Legacy pra conectar o site/sistema de estoque.</p>}
          </section>
          <p className="text-[11px] text-foreground-muted">“Saídas” = carros que saíram do site da loja (quase sempre vendidos). “Vendas do tráfego” = vendas registradas como vindas dos anúncios.</p>
        </main>

        <aside className="lg:sticky lg:top-4 order-first lg:order-none">
          <ConversaComFalcao nome={l.nome} />
        </aside>
      </div>
    </div>
  );
}

const ordem = (c: CarroDoFalcao) => ({ urgente: 0, atencao: 1, destaque: 2, ok: 3 })[c.estrategia?.tom ?? "ok"] * 1000 - c.dias;

function Grupo({ titulo, cards }: { titulo: string; cards: Card[] }) {
  const cols = cards.length >= 4 ? "lg:grid-cols-4" : cards.length === 3 ? "lg:grid-cols-3" : cards.length === 2 ? "lg:grid-cols-2" : "lg:grid-cols-1";
  return (
    <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
      <h2 className="px-4 sm:px-5 py-2.5 text-[11px] font-bold uppercase tracking-[0.2em] bg-zinc-100 dark:bg-zinc-800/60 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-2"><span className="w-1.5 h-4 rounded-full bg-yellow-400" aria-hidden />{titulo}</h2>
      <div className={`grid grid-cols-2 ${cols}`}>
        {cards.map((c, i) => (
          <div key={c.rotulo} className={`p-4 sm:p-5 flex flex-col gap-1 min-w-0 border-zinc-200 dark:border-zinc-800 ${i % 2 === 1 ? "border-l" : ""} ${i >= 2 ? "border-t lg:border-t-0" : ""} ${i > 0 ? "lg:border-l" : "lg:border-l-0"}`}>
            <p className="text-xs font-semibold text-zinc-500">{c.rotulo}</p>
            <p className={`text-2xl sm:text-[28px] font-black tabular-nums tracking-tight leading-none mt-1 ${c.destaque === "ruim" ? "text-red-600 dark:text-red-400" : c.destaque === "bom" ? "text-emerald-600 dark:text-emerald-400" : ""}`}>{c.valor}</p>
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
          <span className={`text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full ${t.chip}`}>{t.rotulo}</span>
          <span className="text-sm font-bold">{e.titulo}</span>
        </div>
        <p className="text-sm font-semibold leading-snug line-clamp-1">{c.titulo}</p>
        <div className="flex flex-wrap gap-1.5 text-[11px]">
          <span className="px-1.5 py-0.5 rounded bg-surface-muted">{c.dias} dias</span>
          {c.precoCents && <span className="px-1.5 py-0.5 rounded bg-surface-muted">{reais(c.precoCents)}</span>}
          {c.vsFipe !== null && <span className={`px-1.5 py-0.5 rounded ${c.vsFipe > 0 ? "bg-red-500/10 text-red-600" : "bg-surface-muted"}`}>FIPE {c.vsFipe > 0 ? "+" : ""}{c.vsFipe}%</span>}
        </div>
        <p className="text-xs text-foreground-muted leading-relaxed"><b className="text-foreground">Por quê:</b> {e.porque}</p>
        <p className="text-xs leading-relaxed"><b>👉 O que fazer:</b> {e.acao}</p>
      </div>
    </a>
  );
}
