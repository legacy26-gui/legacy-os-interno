import Link from "next/link";
import { redirect } from "next/navigation";
import { Sparkles } from "lucide-react";
import { Voltar } from "@/components/voltar";
import { prisma } from "@/lib/prisma";
import { requireModuleAccess } from "@/lib/dal";
import { exigirClienteDaCarteira } from "@/lib/carteira";
import { lerMolde } from "@/lib/meta/anuncio-pelo-molde";
import { Assistente } from "./assistente";

// Anúncio novo pelo MOLDE DA AGÊNCIA, passo a passo e com prévia. Não duplica nada da Meta: cria o conjunto (cidade do carro)
// e o anúncio do zero, com o que o molde manda (orçamento, idade, gênero, conversa do WhatsApp). Tudo nasce PAUSADO.

export const maxDuration = 120;

export default async function AnuncioNovoPage({ params, searchParams }: { params: Promise<{ clientId: string }>; searchParams: Promise<{ carro?: string; configurar?: string }> }) {
  const user = await requireModuleAccess("clientes");
  const { clientId } = await params;
  const { carro, configurar } = await searchParams;
  const loja = await exigirClienteDaCarteira(user, clientId, { id: true, companyName: true, city: true });

  const [contas, cfg, molde, estoque] = await Promise.all([
    prisma.metaAdAccount.findMany({ where: { clientId, active: true }, select: { id: true, name: true, metaAccountId: true } }),
    prisma.anuncioDaLoja.findUnique({ where: { clientId } }),
    lerMolde(),
    prisma.estoqueCarro.findMany({
      where: { clientId, sumiuEm: null },
      orderBy: { titulo: "asc" },
      select: { id: true, titulo: true, anoModelo: true, km: true, cor: true, precoCents: true, foto: true },
      take: 300,
    }),
  ]);
  // A tela de subir agora é a de 3 passos (campanha → conjuntos → anúncios). Esta fica só pra configurar a loja (1ª vez) e
  // pro carro vindo do estoque.
  if (cfg && !carro && !configurar) redirect(`/meta-ads/${clientId}/subir`);
  const contaMeta = cfg ? contas.find((c) => c.id === cfg.contaId)?.metaAccountId ?? null : null;
  const FORA = ["ARCHIVED", "DELETED"];
  const [campanhas, conjuntos] = cfg
    ? await Promise.all([
        prisma.metaCampaign.findMany({ where: { adAccountId: cfg.contaId, NOT: { status: { in: FORA } } }, orderBy: { name: "asc" }, select: { campaignId: true, name: true, status: true, dailyBudgetCents: true, lifetimeBudgetCents: true } }),
        prisma.metaAdset.findMany({ where: { adAccountId: cfg.contaId, NOT: { status: { in: FORA } } }, orderBy: { name: "asc" }, select: { adsetId: true, campaignId: true, name: true, status: true, dailyBudgetCents: true } }),
      ])
    : [[], []];

  return (
    <div className="flex flex-col gap-5">
      <Voltar href={`/meta-ads/${clientId}`}>{loja.companyName}</Voltar>
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-xl font-semibold flex items-center gap-2">
            <Sparkles size={19} className="text-accent" /> Anúncio novo — {loja.companyName}
          </h1>
          <p className="text-sm text-foreground-muted mt-0.5">
            Pelo molde da agência: escolhe o carro, as fotos e a cidade. O conjunto e o anúncio nascem <strong>pausados</strong>.
          </p>
        </div>
        {(user.role === "ADMIN" || user.role === "GERENTE") && (
          <Link href="/meta-ads/molde" className="text-sm font-medium px-3 py-2 rounded-lg border border-border hover:bg-surface-muted">
            Molde da agência
          </Link>
        )}
      </div>
      {contas.length === 0 ? (
        <p className="rounded-2xl border border-border bg-surface p-6 text-sm text-foreground-muted">Esta loja não tem conta de anúncio ligada. Vincule em Meta Ads → Vincular.</p>
      ) : (
        <Assistente
          clientId={clientId}
          loja={loja.companyName}
          contas={contas.map((c) => ({ id: c.id, nome: c.name ?? c.metaAccountId }))}
          config={
            cfg
              ? {
                  contaId: cfg.contaId,
                  contaMeta,
                  paginaId: cfg.paginaId,
                  paginaNome: cfg.paginaNome,
                  whatsapp: cfg.whatsapp,
                  cidade: cfg.cidadeChave && cfg.cidadeNome ? { chave: cfg.cidadeChave, nome: cfg.cidadeNome } : null,
                  raioKm: cfg.raioKm,
                }
              : null
          }
          molde={{
            objetivo: molde.objetivo,
            orcamentoCents: molde.orcamentoCents,
            idadeMin: molde.idadeMin,
            idadeMax: molde.idadeMax,
            genero: molde.genero,
            raioKm: molde.raioKm,
          }}
          estoque={estoque.map((c) => ({ id: c.id, titulo: c.titulo, ano: c.anoModelo, km: c.km, cor: c.cor, precoCents: c.precoCents, foto: c.foto }))}
          carroInicial={carro ?? null}
          campanhas={campanhas.map((c) => ({ id: c.campaignId, nome: c.name, ativa: c.status === "ACTIVE", cboCents: c.dailyBudgetCents ?? c.lifetimeBudgetCents ?? null }))}
          conjuntos={conjuntos.map((c) => ({ id: c.adsetId, campanhaId: c.campaignId, nome: c.name, ativo: c.status === "ACTIVE", orcamentoCents: c.dailyBudgetCents }))}
          campanhaDaLoja={cfg?.campanhaId ?? null}
        />
      )}
    </div>
  );
}
