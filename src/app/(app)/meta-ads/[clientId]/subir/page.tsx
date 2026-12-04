import Link from "next/link";
import { Voltar } from "@/components/voltar";
import { prisma } from "@/lib/prisma";
import { requireModuleAccess } from "@/lib/dal";
import { exigirClienteDaCarteira } from "@/lib/carteira";
import { lerMolde } from "@/lib/meta/anuncio-pelo-molde";
import { TresTelas } from "./tres-telas";

// Subir anúncios igual ao Gerenciador: 1) Campanha → 2) Conjuntos (quantos quiser, sem foto) → 3) Anúncios (cada foto um
// anúncio, e escolhe o conjunto de cada um). Tudo nasce PAUSADO.

export const maxDuration = 120;

export default async function SubirPage({ params }: { params: Promise<{ clientId: string }> }) {
  const user = await requireModuleAccess("clientes");
  const { clientId } = await params;
  const loja = await exigirClienteDaCarteira(user, clientId, { id: true, companyName: true });
  const [cfg, molde] = await Promise.all([prisma.anuncioDaLoja.findUnique({ where: { clientId } }), lerMolde()]);
  const conta = cfg ? await prisma.metaAdAccount.findFirst({ where: { id: cfg.contaId, clientId }, select: { metaAccountId: true } }) : null;
  const FORA = ["ARCHIVED", "DELETED"];
  const [campanhas, conjuntos] = cfg
    ? await Promise.all([
        prisma.metaCampaign.findMany({ where: { adAccountId: cfg.contaId, NOT: { status: { in: FORA } } }, orderBy: { name: "asc" }, select: { campaignId: true, name: true, status: true, dailyBudgetCents: true, lifetimeBudgetCents: true } }),
        prisma.metaAdset.findMany({ where: { adAccountId: cfg.contaId, NOT: { status: { in: FORA } } }, orderBy: { name: "asc" }, select: { adsetId: true, campaignId: true, name: true, status: true, dailyBudgetCents: true } }),
      ])
    : [[], []];

  return (
    <div className="flex flex-col gap-4 max-w-5xl">
      <Voltar href={`/meta-ads/${clientId}`}>{loja.companyName}</Voltar>
      <div>
        <h1 className="text-xl font-bold">Subir anúncios — {loja.companyName}</h1>
        <p className="text-sm text-foreground-muted">Igual ao Gerenciador: campanha, depois os conjuntos, depois os anúncios. Tudo nasce <b>pausado</b>.</p>
      </div>
      {!cfg || !conta ? (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/5 p-5 text-sm">
          Antes, configure a loja (conta de anúncio, página e WhatsApp) uma vez:{" "}
          <Link href={`/meta-ads/${clientId}/anuncio-novo?configurar=1`} className="font-semibold text-accent underline">configurar a loja</Link>.
        </div>
      ) : (
        <TresTelas
          clientId={clientId}
          contaMeta={conta.metaAccountId}
          loja={loja.companyName}
          molde={{ orcamentoCents: molde.orcamentoCents, idadeMin: molde.idadeMin, idadeMax: molde.idadeMax, genero: molde.genero, raioKm: molde.raioKm, objetivo: molde.objetivo }}
          cidadePadrao={cfg.cidadeChave && cfg.cidadeNome ? { chave: cfg.cidadeChave, nome: cfg.cidadeNome } : null}
          raioPadrao={cfg.raioKm ?? molde.raioKm}
          campanhas={campanhas.map((c) => ({ id: c.campaignId, nome: c.name, ativa: c.status === "ACTIVE", cboCents: c.dailyBudgetCents ?? c.lifetimeBudgetCents ?? null }))}
          conjuntos={conjuntos.map((c) => ({ id: c.adsetId, campanhaId: c.campaignId, nome: c.name, ativo: c.status === "ACTIVE", orcamentoCents: c.dailyBudgetCents }))}
        />
      )}
    </div>
  );
}
