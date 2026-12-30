import Link from "next/link";
import { CircleHelp, CircleCheck, CirclePause, TrendingDown, TrendingUp } from "lucide-react";
import type { PessoaDaCasa } from "@/lib/carteira";
import { leituraDaCarteira, type LeituraDaLoja } from "@/lib/inteligencia/leitura-da-carteira";
import type { Situacao } from "@/lib/inteligencia/leitura";

const reais = (cents: number | null) =>
  cents === null ? "—" : (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: cents < 10_000 ? 2 : 0 });

const VISUAL: Record<Situacao, { icone: typeof TrendingUp; cor: string }> = {
  parou: { icone: CirclePause, cor: "bg-red-500/15 text-red-700 dark:text-red-400" },
  piorou: { icone: TrendingDown, cor: "bg-amber-500/15 text-amber-700 dark:text-amber-400" },
  melhorou: { icone: TrendingUp, cor: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" },
  normal: { icone: CircleCheck, cor: "bg-surface-muted text-foreground-muted" },
  "sem-dados": { icone: CircleHelp, cor: "bg-surface-muted text-foreground-muted" },
};

/** Como estão os anúncios de cada loja, sem termo técnico. */
export async function LeituraDosAnuncios({ user }: { user: PessoaDaCasa }) {
  const lojas = await leituraDaCarteira(user);
  const comNoticia = lojas.filter((l) => ["parou", "piorou", "melhorou"].includes(l.leitura.situacao));
  const normais = lojas.filter((l) => l.leitura.situacao === "normal");
  const semDados = lojas.filter((l) => l.leitura.situacao === "sem-dados");

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-foreground-muted">Os últimos 7 dias de cada loja, comparados com uma semana normal dela mesma.</p>
      {comNoticia.length === 0 && (
        <section className="rounded-2xl border border-border bg-surface p-10 text-center">
          <CircleCheck size={32} className="mx-auto text-emerald-600 dark:text-emerald-400" aria-hidden />
          <p className="mt-3 text-lg font-semibold">Nenhuma mudança importante</p>
        </section>
      )}
      <ul className="flex flex-col gap-4">{comNoticia.map((l) => <Cartao key={l.id} loja={l} />)}</ul>
      <Resto titulo="Dentro do normal" lojas={normais} />
      <Resto titulo="Ainda sem número para avaliar" lojas={semDados} />
    </div>
  );
}

function Cartao({ loja: { id, nome, leitura: r, comecarPor } }: { loja: LeituraDaLoja }) {
  const { icone: Icone, cor } = VISUAL[r.situacao];
  const numeros = [
    ["Leads", String(r.leads), String(r.normal.leads)],
    ["Gasto", reais(r.gastoCents), reais(r.normal.gastoCents)],
    ["Custo por lead", reais(r.custoCents), reais(r.normal.custoCents)],
  ];
  return (
    <li className="rounded-2xl border border-border bg-surface p-5 flex gap-4">
      <span className={`hidden sm:flex shrink-0 w-11 h-11 rounded-xl items-center justify-center ${cor}`}><Icone size={21} aria-hidden /></span>
      <div className="min-w-0 flex-1">
        <Link href={`/meta-ads/${id}`} className="text-sm font-semibold text-foreground-muted hover:text-accent-texto">{nome}</Link>
        <p className="text-lg font-semibold leading-snug">{r.resumo}</p>
        <p className="mt-1 text-sm text-foreground-muted">{r.explicacao}</p>
        <dl className="mt-4 grid grid-cols-3 gap-2">
          {numeros.map(([rotulo, agora, antes]) => (
            <div key={rotulo} className="rounded-xl bg-background border border-border px-3 py-2.5 min-w-0">
              <dt className="text-xs text-foreground-muted">{rotulo}</dt>
              <dd className="text-base sm:text-lg font-semibold tabular-nums">{agora}</dd>
              <dd className="text-xs text-foreground-muted tabular-nums">normal: {antes}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-sm"><strong>O que fazer:</strong> {r.oQueFazer}</p>
        {comecarPor && r.situacao === "piorou" && (
          <p className="mt-1 text-sm"><strong>Comece por:</strong> {comecarPor.nome}, que gastou {reais(comecarPor.gastoCents)} na semana sem trazer lead.</p>
        )}
      </div>
    </li>
  );
}

function Resto({ titulo, lojas }: { titulo: string; lojas: LeituraDaLoja[] }) {
  if (lojas.length === 0) return null;
  return (
    <details className="rounded-2xl border border-border bg-surface px-5 py-4">
      <summary className="cursor-pointer font-semibold">{titulo} ({lojas.length})</summary>
      <ul className="mt-3 divide-y divide-border">
        {lojas.map((l) => (
          <li key={l.id} className="py-2.5 flex flex-wrap justify-between gap-x-4 text-sm">
            <Link href={`/meta-ads/${l.id}`} className="font-medium hover:text-accent-texto">{l.nome}</Link>
            <span className="text-foreground-muted tabular-nums">{l.leitura.leads} leads · {reais(l.leitura.gastoCents)} · {reais(l.leitura.custoCents)} por lead</span>
          </li>
        ))}
      </ul>
    </details>
  );
}
