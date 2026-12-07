import Link from "next/link";
import { Voltar } from "@/components/voltar";
import { prisma } from "@/lib/prisma";
import { requireModuleAccess } from "@/lib/dal";
import { exigirClienteDaCarteira } from "@/lib/carteira";
import { lerMolde } from "@/lib/meta/anuncio-pelo-molde";
import { TresTelas } from "./tres-telas";
import { ConfigurarLoja } from "./configurar";

// Subir anúncios igual ao Gerenciador: 1) Campanha → 2) Conjuntos (quantos quiser, sem foto) → 3) Anúncios (cada foto um
// anúncio, e escolhe o conjunto de cada um). Tudo nasce PAUSADO.

export const maxDuration = 120;

export default async function SubirPage({ params, searchParams }: { params: Promise<{ clientId: string }>; searchParams: Promise<{ configurar?: string }> }) {
  const { configurar } = await searchParams;
  const user = await requireModuleAccess("clientes");
  const { clientId } = await params;
  const loja = await exigirClienteDaCarteira(user, clientId, { id: true, companyName: true });
  const [cfg, molde] = await Promise.all([prisma.anuncioDaLoja.findUnique({ where: { clientId } }), lerMolde()]);
  const contas = await prisma.metaAdAccount.findMany({ where: { clientId, active: true }, select: { id: true, name: true, metaAccountId: true } });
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
      <div className="flex items-center justify-between gap-2"><Voltar href={`/meta-ads/${clientId}`}>{loja.companyName}</Voltar>{cfg && !configurar && <Link href={`/meta-ads/${clientId}/subir?configurar=1`} className="text-xs text-foreground-muted underline">conta / página / WhatsApp da loja</Link>}</div>
      <div>
        <h1 className="text-xl font-bold">Subir anúncios — {loja.companyName}</h1>
        <p className="text-sm text-foreground-muted">Igual ao Gerenciador: campanha, depois os conjuntos, depois os anúncios. Tudo nasce <b>pausado</b>.</p>
      </div>
      {contas.length === 0 ? (
        <p className="rounded-2xl border border-border bg-surface p-6 text-sm text-foreground-muted">Esta loja não tem conta de anúncio ligada. Vincule em Meta Ads → Vincular.</p>
      ) : !cfg || !conta || configurar ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm rounded-xl bg-accent/5 border border-accent/30 p-3">Primeira vez desta loja: confirme a <b>conta de anúncio</b>, a <b>página</b> e o <b>WhatsApp</b>. É só uma vez.</p>
          <ConfigurarLoja
            clientId={clientId}
            loja={loja.companyName}
            contas={contas.map((c) => ({ id: c.id, nome: c.name ?? c.metaAccountId }))}
            config={cfg ? { contaId: cfg.contaId, contaMeta: conta?.metaAccountId ?? null, paginaId: cfg.paginaId, paginaNome: cfg.paginaNome, whatsapp: cfg.whatsapp, cidade: cfg.cidadeChave && cfg.cidadeNome ? { chave: cfg.cidadeChave, nome: cfg.cidadeNome } : null, raioKm: cfg.raioKm } : null}
            raioPadrao={molde.raioKm}
          />
        </div>
      ) : (
        <TresTelas
          clientId={clientId}
          contaMeta={conta!.metaAccountId}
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
