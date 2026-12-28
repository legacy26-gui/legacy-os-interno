import Link from "next/link";
import { ArrowRight, FilePlus2 } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { veTodaACarteira, type PessoaDaCasa } from "@/lib/carteira";
import { saldoEmReais, tempoDesde } from "@/lib/meta/saldo";
import { formatDateTime } from "@/lib/labels";
import { BlocoMetaAds, type ContaNaTela } from "../meta-ads";

// Aba "Anúncios": saldo e conta da loja, o caminho pras campanhas e o que já foi mexido. A tabela de campanhas continua em
// Meta Ads: são muitas colunas e ela precisa da tela inteira.

const VERBO: Record<string, string> = { ACTIVE: "Ligou", PAUSED: "Pausou" };

export async function AbaAnuncios({ id, user }: { id: string; user: PessoaDaCasa }) {
  const [loja, acoes] = await Promise.all([
    prisma.client.findUniqueOrThrow({
      where: { id },
      select: {
        gastoMensalPrevistoCents: true,
        whatsappGrupoId: true,
        // take: 1 no saldo porque a tela só mostra o número de agora.
        metaAdAccounts: {
          where: { active: true },
          orderBy: { createdAt: "asc" },
          select: {
            id: true, metaAccountId: true, isPrepay: true, lastSyncedAt: true, lastSyncError: true,
            balanceSnapshots: { orderBy: { capturedAt: "desc" }, take: 1, select: { availableCents: true, capturedAt: true } },
          },
        },
      },
    }),
    prisma.metaAcao.findMany({
      where: { clientId: id },
      orderBy: { criadoEm: "desc" },
      take: 10,
      select: { id: true, tipo: true, nome: true, statusPedido: true, ok: true, origem: true, pedidoPor: true, criadoEm: true, quem: { select: { name: true } } },
    }),
  ]);

  // "Atualizado há X" conta a idade do NÚMERO (quando o saldo foi capturado), não da tentativa. Se a última busca falhou, o
  // saldo na tela continua sendo o de ontem — e dizer "atualizado agora" em cima dele seria mentira.
  const contas: ContaNaTela[] = loja.metaAdAccounts.map((c) => {
    const ultimo = c.balanceSnapshots[0] ?? null;
    const quando = c.isPrepay ? (ultimo?.capturedAt ?? null) : c.lastSyncedAt;
    return {
      id: c.id,
      metaAccountId: c.metaAccountId,
      isPrepay: c.isPrepay,
      saldoTexto: ultimo ? saldoEmReais(ultimo.availableCents) : null,
      atualizadoTexto: quando ? tempoDesde(quando) : null,
      erro: c.lastSyncError,
    };
  });

  return (
    <div className="flex flex-col gap-5">
      {contas.length > 0 && (
        <div className="flex flex-wrap gap-2.5">
          <Link href={`/meta-ads/${id}`} className="min-h-11 px-5 rounded-xl inline-flex items-center gap-2 font-semibold bg-accent text-accent-foreground hover:brightness-105">
            Abrir campanhas <ArrowRight size={17} aria-hidden />
          </Link>
          <Link href={`/meta-ads/${id}/subir`} className="min-h-11 px-5 rounded-xl inline-flex items-center gap-2 font-semibold border border-border bg-surface hover:bg-surface-muted">
            <FilePlus2 size={17} aria-hidden /> Subir anúncio
          </Link>
        </div>
      )}

      <BlocoMetaAds
        clientId={id}
        contas={contas}
        // Vincular conta é da direção; ver o saldo é de quem cuida da loja.
        podeVincular={veTodaACarteira(user)}
        gastoMensalTexto={
          loja.gastoMensalPrevistoCents === null
            ? ""
            : (loja.gastoMensalPrevistoCents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        }
        grupoDoWhatsapp={loja.whatsappGrupoId ?? ""}
      />

      <section className="rounded-2xl border border-border bg-surface p-5">
        <h2 className="font-semibold">Últimas mudanças</h2>
        {acoes.length === 0 ? (
          <p className="mt-2 text-sm text-foreground-muted">Ninguém mexeu nos anúncios desta loja pelo sistema ainda.</p>
        ) : (
          <ul className="mt-3 divide-y divide-border">
            {acoes.map((a) => (
              <li key={a.id} className="py-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
                <p className="min-w-0">
                  <span className="font-semibold">{a.ok ? (a.tipo === "status" ? (VERBO[a.statusPedido] ?? "Mexeu em") : a.tipo === "verba" ? "Mudou a verba de" : "Mexeu em") : "Não conseguiu mexer em"}</span> {a.nome}
                </p>
                <p className="text-foreground-muted">{a.quem?.name ?? (a.origem === "whatsapp" ? `Robô, a pedido de ${a.pedidoPor ?? "alguém do grupo"}` : "Sistema")} · {formatDateTime(a.criadoEm)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
