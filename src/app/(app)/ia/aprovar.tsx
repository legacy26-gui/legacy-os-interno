import Link from "next/link";
import { CircleCheck, PauseCircle, Rocket } from "lucide-react";
import { prisma } from "@/lib/prisma";
import type { PessoaDaCasa } from "@/lib/carteira";
import { decisoesDas } from "@/lib/ia/decisoes";
import { sugestoesDaCarteira } from "@/lib/inteligencia/sugestoes-da-carteira";
import { AnunciarAgora } from "../clientes/[id]/anunciar-agora";
import { AgoraNao, PausarAnuncios } from "./botoes";
import { Trocas } from "./trocas";

const QUANTAS = 12;

/** O que ela quer fazer e não faz sem um ok. */
export async function Aprovar({ user }: { user: PessoaDaCasa }) {
  const agora = new Date();
  const [{ lojas, semEstoque }, adiadas] = await Promise.all([
    sugestoesDaCarteira(user, { agora }),
    prisma.alertaEstado.findMany({ where: { userId: user.id, chave: { startsWith: "ia:" }, silenciadoAte: { gt: agora } }, select: { chave: true } }),
  ]);
  const fora = new Set(adiadas.map((a) => a.chave));
  const decisoes = decisoesDas(lojas.flatMap((l) => l.sugestoes)).filter((d) => !fora.has(d.chave));

  return (
    <div className="flex flex-col gap-4">
      {decisoes.length === 0 ? (
        <section className="rounded-2xl border border-border bg-surface p-10 text-center">
          <CircleCheck size={32} className="mx-auto text-emerald-600 dark:text-emerald-400" aria-hidden />
          <p className="mt-3 text-lg font-semibold">Nada esperando você</p>
          <p className="text-sm text-foreground-muted mt-1">Quando ela achar um anúncio para pausar ou um carro para anunciar, aparece aqui.</p>
        </section>
      ) : (
        <ul className="flex flex-col gap-4">
          {decisoes.slice(0, QUANTAS).map(({ chave, acao, sugestao: s }) => (
            <li key={chave} className="rounded-2xl border border-border bg-surface p-5 flex gap-4">
              <span className="hidden sm:flex shrink-0 w-11 h-11 rounded-xl bg-accent/20 dark:bg-accent/15 text-accent-texto items-center justify-center">
                {acao === "pausar" ? <PauseCircle size={21} aria-hidden /> : <Rocket size={21} aria-hidden />}
              </span>
              <div className="min-w-0 flex-1">
                <Link href={`/clientes/${s.lojaId}`} className="text-sm font-semibold text-foreground-muted hover:text-accent-texto">{s.loja}</Link>
                <p className="text-lg font-semibold leading-snug">{s.titulo}</p>
                <p className="mt-1 text-sm text-foreground-muted">{s.detalhe}</p>
                {acao === "pausar" && <p className="mt-1 text-sm text-foreground-muted">Anúncio: {s.anuncios.map((a) => a.nome).join(", ")}</p>}
                <Trocas trocas={s.trocas} />
                <div className="mt-4 flex flex-wrap items-start gap-2.5">
                  {acao === "pausar" ? (
                    <PausarAnuncios clientId={s.lojaId} loja={s.loja} anuncios={s.anuncios} />
                  ) : (
                    <AnunciarAgora carroId={s.carro!.id} carro={s.carro!.titulo} grande />
                  )}
                  <AgoraNao chave={chave} />
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {decisoes.length > QUANTAS && <p className="text-sm text-foreground-muted">Mostrando as {QUANTAS} mais urgentes de {decisoes.length}. Resolvendo estas, aparecem as próximas.</p>}
      {semEstoque.length > 0 && (
        <p className="text-sm text-foreground-muted">
          {semEstoque.length} {semEstoque.length === 1 ? "loja está" : "lojas estão"} fora porque o site {semEstoque.length === 1 ? "dela" : "delas"} não está ligado em{" "}
          <Link href="/inteligencia-comercial/estoque" className="font-semibold text-accent-texto hover:underline">Estoque</Link>.
        </p>
      )}
    </div>
  );
}
