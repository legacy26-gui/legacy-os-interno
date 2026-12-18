import Link from "next/link";
import { exigirLojista } from "@/lib/loja/sessao";
import { painelDoFalcao, reais, PARADO_DIAS, type CarroDoFalcao } from "@/lib/loja/falcao";
import { BotaoSair } from "./formularios";
import { ConversaComFalcao } from "./conversa";

export const metadata = { title: "Falcão — Painel" };

const TOM = {
  urgente: "border-red-500/40 bg-red-500/5",
  atencao: "border-amber-500/40 bg-amber-500/5",
  destaque: "border-emerald-500/40 bg-emerald-500/5",
  ok: "border-border",
} as const;

// O painel do dono: o estoque visto pelo Falcão. Vendedor vê o mesmo, sem os valores financeiros da loja.
export default async function PainelDoFalcao() {
  const l = await exigirLojista();
  const p = await painelDoFalcao(l.clientId);
  const cards: { rotulo: string; valor: string; sub?: string; so?: "dono" }[] = [
    { rotulo: "Carros em estoque", valor: String(p.estoque), sub: p.ticketMedioCents ? `ticket médio ${reais(p.ticketMedioCents)}` : undefined },
    { rotulo: "Valor do estoque", valor: p.valorEstoqueCents ? reais(p.valorEstoqueCents) : "—", so: "dono" },
    { rotulo: "Tempo médio em estoque", valor: p.diasMedioEmEstoque !== null ? `${p.diasMedioEmEstoque} dias` : "—" },
    { rotulo: "Giro médio (até sair)", valor: p.giroMedio !== null ? `${p.giroMedio} dias` : "—", sub: "últimos 6 meses" },
    { rotulo: "Saídas em 30 dias", valor: String(p.saidas30), sub: p.coberturaMeses ? `estoque pra ${p.coberturaMeses} mês(es)` : undefined },
    { rotulo: `Parados +${PARADO_DIAS} dias`, valor: String(p.parados.length) },
    { rotulo: "Acima da FIPE", valor: String(p.acimaFipe.length), sub: p.semFipe ? `${p.semFipe} sem FIPE ainda` : undefined },
    { rotulo: "📉 FIPE caiu", valor: String(p.fipeCaiu.length), sub: "últimos 45 dias" },
    { rotulo: "Vendas marcadas no mês", valor: String(p.vendasNoMes), sub: p.vendidoNoMesCents && l.ehDono ? reais(p.vendidoNoMesCents) : undefined },
  ];
  const estrategias = p.carros.filter((c) => c.estrategia).sort((a, b) => ordem(a) - ordem(b)).slice(0, 12);

  return (
    <div className="min-h-dvh bg-background">
      <header className="bg-gradient-to-br from-zinc-900 via-zinc-900 to-orange-900 text-white px-4 sm:px-6 pt-5 pb-6">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-orange-300/80 font-semibold">Falcão · Legacy</p>
            <h1 className="text-xl sm:text-2xl font-bold">🦅 {l.client.companyName}</h1>
            <p className="text-xs text-white/60">Olá, {l.nome.split(" ")[0]} · {l.ehDono ? "dono" : "vendedor"}</p>
          </div>
          <BotaoSair />
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 -mt-3 pb-16 flex flex-col gap-5">
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-2 sm:gap-3">
          {cards.filter((c) => !c.so || l.ehDono).map((c) => (
            <div key={c.rotulo} className="rounded-2xl border border-border bg-surface p-3 sm:p-4 shadow-sm">
              <p className="text-2xl sm:text-3xl font-bold tabular-nums">{c.valor}</p>
              <p className="text-xs text-foreground-muted font-medium">{c.rotulo}</p>
              {c.sub && <p className="text-[11px] text-foreground-muted mt-0.5">{c.sub}</p>}
            </div>
          ))}
        </div>

        <ConversaComFalcao nome={l.nome} />

        <section className="rounded-3xl border border-orange-500/30 bg-gradient-to-br from-orange-500/10 to-transparent bg-surface p-4 sm:p-5 flex flex-col gap-3">
          <h2 className="font-bold">🦅 Estratégia do Falcão</h2>
          {estrategias.length === 0 ? <p className="text-sm text-emerald-600 dark:text-emerald-400">Estoque saudável — nenhum carro pedindo ação agora.</p> : (
            <div className="grid md:grid-cols-2 gap-2">
              {estrategias.map((c) => <Cartao key={c.id} c={c} />)}
            </div>
          )}
        </section>

        <div className="grid lg:grid-cols-2 gap-5 items-start">
          <section className="rounded-3xl border border-border bg-surface p-4 sm:p-5 flex flex-col gap-2">
            <h2 className="font-bold">🏆 O que mais vende aqui <span className="text-xs font-normal text-foreground-muted">(saídas, 6 meses)</span></h2>
            {p.maisVendidos.length === 0 ? <p className="text-sm text-foreground-muted">Ainda sem saídas registradas.</p> : p.maisVendidos.map((m, i) => (
              <div key={m.modelo} className="flex items-center gap-3 text-sm border-b border-border last:border-0 py-1.5">
                <span className="w-6 text-foreground-muted font-bold">{i + 1}</span>
                <span className="flex-1 font-semibold truncate">{m.modelo}</span>
                <span className="text-foreground-muted">{m.saidas} saída(s)</span>
                <span className="text-xs text-foreground-muted w-20 text-right">~{m.diasMedio} dias</span>
              </div>
            ))}
            {p.faixaTop && <p className="text-xs text-foreground-muted mt-1">Faixa de preço que mais sai: <b>{p.faixaTop.rotulo}</b> ({p.faixaTop.n} saídas).</p>}
          </section>

          {p.fipeCaiu.length > 0 && (
            <section className="lg:col-span-2 rounded-3xl border border-red-500/30 bg-red-500/5 p-4 sm:p-5 flex flex-col gap-2">
              <h2 className="font-bold">📉 Alerta: a FIPE caiu</h2>
              {p.fipeCaiu.map((c) => (
                <a key={c.id} href={c.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 text-sm border-b border-border last:border-0 py-1.5">
                  <span className="flex-1 truncate font-semibold">{c.titulo}</span>
                  <span className="text-xs text-foreground-muted">FIPE {reais(c.fipeAntesCents!)} → {reais(c.fipeCents!)} · seu preço {c.precoCents ? reais(c.precoCents) : "—"}</span>
                  <span className="text-xs font-bold text-red-500 w-14 text-right">−{c.quedaFipe}%</span>
                </a>
              ))}
            </section>
          )}
          <section className="rounded-3xl border border-border bg-surface p-4 sm:p-5 flex flex-col gap-2">
            <h2 className="font-bold">💲 Acima da FIPE</h2>
            {p.acimaFipe.length === 0 ? <p className="text-sm text-foreground-muted">{p.semFipe ? "Nenhum carro acima da FIPE entre os que já têm FIPE conferida." : "Nenhum carro acima da FIPE."}</p> : p.acimaFipe.slice(0, 10).map((c) => (
              <a key={c.id} href={c.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 text-sm border-b border-border last:border-0 py-1.5 hover:bg-surface-muted rounded">
                <span className="flex-1 truncate font-semibold">{c.titulo}</span>
                <span className="text-xs text-foreground-muted">{c.precoCents ? reais(c.precoCents) : "—"} · FIPE {c.fipeCents ? reais(c.fipeCents) : "—"}</span>
                <span className={`text-xs font-bold w-14 text-right ${c.vsFipe! >= 10 ? "text-red-500" : "text-amber-600"}`}>+{c.vsFipe}%</span>
              </a>
            ))}
          </section>
        </div>

        <section className="rounded-3xl border border-border bg-surface p-4 sm:p-5 flex flex-col gap-2">
          <h2 className="font-bold">🚗 Estoque por tempo parado</h2>
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-2">
            {p.carros.map((c) => (
              <a key={c.id} href={c.url} target="_blank" rel="noreferrer" className="flex gap-3 items-center rounded-2xl border border-border p-2.5 hover:shadow-md">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {c.foto ? <img src={c.foto} alt="" className="w-16 h-12 rounded-lg object-cover shrink-0" /> : <div className="w-16 h-12 rounded-lg bg-surface-muted shrink-0" />}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold truncate">{c.titulo}</p>
                  <p className="text-xs text-foreground-muted">{c.precoCents ? reais(c.precoCents) : "—"}{c.vsFipe !== null ? ` · FIPE ${c.vsFipe > 0 ? "+" : ""}${c.vsFipe}%` : ""}{c.baixouPreco ? " · ⬇ já baixou" : ""}</p>
                </div>
                <span className={`text-xs font-bold px-2 py-1 rounded-full shrink-0 ${c.dias >= 90 ? "bg-red-500/15 text-red-600" : c.dias >= PARADO_DIAS ? "bg-amber-500/15 text-amber-600" : "bg-surface-muted text-foreground-muted"}`}>{c.dias}d</span>
              </a>
            ))}
          </div>
          {p.estoque === 0 && <p className="text-sm text-foreground-muted">O estoque desta loja ainda não está ligado. Fale com a Legacy pra conectar o site/sistema de estoque.</p>}
        </section>
        <p className="text-[11px] text-foreground-muted text-center">“Saídas” = carros que saíram do site da loja (quase sempre vendidos). Dados lidos do estoque do site várias vezes por dia. <Link href="/loja" className="underline">atualizar</Link></p>
      </main>
    </div>
  );
}

const ordem = (c: CarroDoFalcao) => ({ urgente: 0, atencao: 1, destaque: 2, ok: 3 })[c.estrategia?.tom ?? "ok"];

function Cartao({ c }: { c: CarroDoFalcao }) {
  return (
    <a href={c.url} target="_blank" rel="noreferrer" className={`rounded-2xl border p-3 flex gap-3 hover:shadow-md ${TOM[c.estrategia!.tom]}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {c.foto ? <img src={c.foto} alt="" className="w-20 h-16 rounded-xl object-cover shrink-0" /> : <div className="w-20 h-16 rounded-xl bg-surface-muted shrink-0" />}
      <div className="min-w-0">
        <p className="text-sm font-semibold truncate">{c.titulo}</p>
        <p className="text-xs mt-0.5">{c.estrategia!.texto}</p>
      </div>
    </a>
  );
}
