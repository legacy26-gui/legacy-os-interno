import Link from "next/link";
import { Car, CircleCheck, MapPinCheck, Phone, Pin, Target, Users, Video, Wallet, type LucideIcon } from "lucide-react";
import { prisma } from "@/lib/prisma";
import type { PessoaDaCasa } from "@/lib/carteira";
import { canAccessModule } from "@/lib/permissions";
import { diaDaCasaComoData } from "@/lib/dia-da-casa";
import { janelaDeDias, reais } from "@/lib/meta/insights";
import { saldoEmReais } from "@/lib/meta/saldo";
import { formatDate } from "@/lib/labels";
import { enderecoDaLoja } from "@/lib/loja-abas";
import { sugestoesDaCarteira } from "@/lib/inteligencia/sugestoes-da-carteira";
import { HistoricoDaLoja } from "../../historico-da-loja";
import { VisitaCliente } from "../../visita-cliente";

// Aba "Resumo": a loja em uma olhada. Quatro números, o que fazer nela agora, e o que a equipe precisa ter à mão.

const SUGESTOES_NO_RESUMO = 4;

export async function AbaResumo({ id, user }: { id: string; user: PessoaDaCasa & { email?: string | null } }) {
  const hoje = diaDaCasaComoData();
  const inicioDoMes = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), 1));
  const { de, ate } = janelaDeDias(7);
  const veGravacoes = canAccessModule(user.role, "gravacoes", user.email);

  const [loja, semana, vendasNoMes, ultimaVenda, { lojas }, gravacao] = await Promise.all([
    prisma.client.findUniqueOrThrow({
      where: { id },
      select: {
        companyName: true, contactName: true, phone: true, whatsapp: true, ultimaVisitaEm: true,
        pinnedInfo: { orderBy: { createdAt: "asc" }, select: { id: true, label: true, value: true } },
        metaAdAccounts: {
          where: { active: true },
          select: { isPrepay: true, balanceSnapshots: { orderBy: { capturedAt: "desc" }, take: 1, select: { availableCents: true } } },
        },
      },
    }),
    prisma.metaInsightDaily.aggregate({ where: { date: { gte: de, lte: ate }, adAccount: { active: true, clientId: id } }, _sum: { leads: true, spendCents: true } }),
    prisma.clientSale.count({ where: { clientId: id, soldAt: { gte: inicioDoMes } } }),
    prisma.clientSale.findFirst({ where: { clientId: id }, orderBy: { soldAt: "desc" }, select: { soldAt: true } }),
    sugestoesDaCarteira(user, { clientId: id }),
    veGravacoes ? prisma.gravacao.findFirst({ where: { clientId: id, entregueEm: { not: null } }, orderBy: { gravadoEm: "desc" }, select: { gravadoEm: true, quantidade: true } }) : null,
  ]);

  const leads = semana._sum.leads ?? 0;
  const gasto = semana._sum.spendCents ?? 0;
  const prepagas = loja.metaAdAccounts.filter((c) => c.isPrepay);
  const saldos = prepagas.flatMap((c) => c.balanceSnapshots.map((s) => s.availableCents));
  // Só soma quando TODAS têm leitura: somar metade mostraria um saldo menor que o de verdade, e alguém cobraria a loja à toa.
  const saldo = prepagas.length > 0 && saldos.length === prepagas.length ? saldoEmReais(saldos.reduce((t, s) => t + s, 0)) : null;

  const numeros: { icone: LucideIcon; valor: string; rotulo: string }[] = [
    { icone: Users, valor: String(leads), rotulo: "Leads em 7 dias" },
    { icone: Target, valor: leads > 0 ? reais(Math.round(gasto / leads)) : "—", rotulo: "Custo por lead" },
    { icone: Car, valor: String(vendasNoMes), rotulo: "Vendidos no mês" },
    { icone: Wallet, valor: saldo ?? "—", rotulo: prepagas.length > 0 ? "Saldo de anúncio" : "Saldo (paga no cartão)" },
  ];
  if (loja.metaAdAccounts.length === 0) numeros[3].rotulo = "Sem conta de anúncio";

  const estoqueLigado = lojas.length > 0;
  const sugestoes = lojas[0]?.sugestoes ?? [];
  const telefone = loja.whatsapp ?? loja.phone;

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {numeros.map(({ icone: Icone, valor, rotulo }) => (
          <div key={rotulo} className="rounded-2xl border border-border bg-surface p-4 flex flex-col sm:flex-row sm:items-center gap-3">
            <span className="shrink-0 w-11 h-11 rounded-xl bg-accent/20 dark:bg-accent/15 text-accent-texto flex items-center justify-center"><Icone size={20} aria-hidden /></span>
            <div className="min-w-0">
              <p className="text-lg sm:text-xl font-bold tracking-tight tabular-nums">{valor}</p>
              <p className="text-[13px] leading-tight text-foreground-muted">{rotulo}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-[3fr_2fr] gap-5 items-start [&>*]:min-w-0">
        <section className="rounded-2xl border border-border bg-surface overflow-hidden">
          <header className="px-5 py-4 flex items-baseline justify-between gap-3">
            <h2 className="text-lg font-semibold">O que fazer nesta loja</h2>
            {sugestoes.length > SUGESTOES_NO_RESUMO && canAccessModule(user.role, "gestao-contas", user.email) && (
              <Link href={`/inteligencia-comercial/sugestoes?loja=${id}`} className="text-sm font-semibold text-accent-texto hover:underline">Ver as {sugestoes.length}</Link>
            )}
          </header>
          {!estoqueLigado ? (
            <p className="px-5 pb-6 text-sm text-foreground-muted">O site da loja não está ligado, então o sistema não sabe quais carros ela tem.</p>
          ) : sugestoes.length === 0 ? (
            <p className="px-5 pb-6 text-sm flex items-center gap-2"><CircleCheck size={18} className="text-emerald-600 dark:text-emerald-400" /> Nada para mexer agora.</p>
          ) : (
            <ul className="divide-y divide-border border-t border-border">
              {sugestoes.slice(0, SUGESTOES_NO_RESUMO).map((s, i) => (
                <li key={`${s.tipo}-${s.carro?.id ?? i}`} className="px-5 py-4">
                  <p className="font-semibold">{s.titulo}</p>
                  <p className="mt-0.5 text-sm text-foreground-muted">{s.detalhe}</p>
                  <p className="mt-1.5 text-sm font-medium">{s.acao}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="flex flex-col gap-5">
          <section className="rounded-2xl border border-border bg-surface p-5 flex flex-col gap-4">
            <Linha icone={Phone} titulo={loja.contactName} detalhe={telefone ?? "Sem telefone"} />
            <Linha icone={Car} titulo="Última venda" detalhe={ultimaVenda ? formatDate(ultimaVenda.soldAt) : "Nenhuma registrada"} />
            {veGravacoes && (
              <Linha icone={Video} titulo="Últimos vídeos" detalhe={gravacao ? `${formatDate(gravacao.gravadoEm)} · ${gravacao.quantidade} ${gravacao.quantidade === 1 ? "vídeo" : "vídeos"}` : "Nenhuma entrega registrada"} />
            )}
            <div className="border-t border-border pt-4">
              <p className="font-semibold flex items-center gap-2"><MapPinCheck size={17} className="text-accent-texto" aria-hidden /> Última visita</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <VisitaCliente
                  clientId={id}
                  ultimaVisitaEm={loja.ultimaVisitaEm?.toISOString() ?? null}
                  dataForm={loja.ultimaVisitaEm ? loja.ultimaVisitaEm.toISOString().slice(0, 10) : ""}
                  dataLabel={formatDate(loja.ultimaVisitaEm)}
                />
                <HistoricoDaLoja clientId={id} nomeDaLoja={loja.companyName} rotulo />
              </div>
            </div>
          </section>

          {loja.pinnedInfo.length > 0 && (
            <section className="rounded-2xl border border-border bg-surface p-5">
              <h2 className="font-semibold flex items-center gap-2"><Pin size={16} className="text-accent-texto" aria-hidden /> Bom saber</h2>
              <dl className="mt-3 flex flex-col gap-2.5 text-sm">
                {loja.pinnedInfo.map((i) => (
                  <div key={i.id} className="flex justify-between gap-4">
                    <dt className="text-foreground-muted">{i.label}</dt>
                    <dd className="font-medium text-right">{i.value}</dd>
                  </div>
                ))}
              </dl>
              {canAccessModule(user.role, "gestao-contas", user.email) && (
                <Link href={enderecoDaLoja(id, "rotina")} className="mt-3 inline-block text-sm font-semibold text-accent-texto hover:underline">Editar</Link>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

function Linha({ icone: Icone, titulo, detalhe }: { icone: LucideIcon; titulo: string; detalhe: string }) {
  return (
    <div className="flex items-start gap-3">
      <Icone size={17} className="shrink-0 mt-1 text-accent-texto" aria-hidden />
      <div className="min-w-0">
        <p className="font-semibold break-words">{titulo}</p>
        <p className="text-sm text-foreground-muted">{detalhe}</p>
      </div>
    </div>
  );
}
