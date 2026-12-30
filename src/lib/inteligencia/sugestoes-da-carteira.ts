import "server-only";

import { prisma } from "@/lib/prisma";
import { CARTEIRA, escopoDaCarteira, type PessoaDaCasa } from "@/lib/carteira";
import { lerModelo } from "./modelo";
import { gerarSugestoes, REGUA, type DadosDaLoja, type Sugestao } from "./sugestoes";

// Busca no banco o que o motor das sugestões precisa (sugestoes.ts), loja por loja da carteira de quem pergunta.
// Só lojas com o site de estoque ligado: sem estoque não há carro pra cruzar com anúncio.

const DIA = 86_400_000;

export interface SugestoesDaLoja {
  loja: { id: string; nome: string };
  carrosNoSite: number;
  sugestoes: Sugestao[];
}

export async function sugestoesDaCarteira(
  pessoa: PessoaDaCasa,
  opcoes: { clientId?: string; agora?: Date } = {},
): Promise<{ lojas: SugestoesDaLoja[]; semEstoque: { id: string; nome: string }[] }> {
  const agora = opcoes.agora ?? new Date();
  const limite = new Date(agora.getTime() - 30 * DIA);

  const lojas = await prisma.client.findMany({
    where: { ...CARTEIRA, ...escopoDaCarteira(pessoa), ...(opcoes.clientId ? { id: opcoes.clientId } : {}) },
    orderBy: { companyName: "asc" },
    select: {
      id: true,
      companyName: true,
      estoqueDaLoja: { select: { criadoEm: true } },
      metaAdAccounts: { where: { active: true }, select: { id: true } },
      estoqueCarros: {
        where: { OR: [{ sumiuEm: null }, { sumiuEm: { gte: limite } }] },
        select: {
          id: true,
          titulo: true,
          anoModelo: true,
          km: true,
          precoCents: true,
          url: true,
          primeiraVezEm: true,
          sumiuEm: true,
          precos: { orderBy: { vistoEm: "asc" }, select: { precoCents: true, vistoEm: true } },
          fipeTipo: true,
          fipeCents: true,
          fipeMaxCents: true,
          fipeReferencia: true,
        },
      },
    },
  });

  const procura = lojas.some((l) => l.estoqueDaLoja) ? await procuraPorModelo(limite) : new Map<string, number>();
  const diasAtras = (n: number) => new Date(agora.getTime() - n * DIA);

  const resultado: SugestoesDaLoja[] = [];
  const semEstoque: { id: string; nome: string }[] = [];

  for (const l of lojas) {
    if (!l.estoqueDaLoja) {
      semEstoque.push({ id: l.id, nome: l.companyName });
      continue;
    }
    const contas = l.metaAdAccounts.map((c) => c.id);
    const somar = (desde: Date) =>
      prisma.metaInsightDaily.groupBy({ by: ["adId"], where: { adAccountId: { in: contas }, date: { gte: desde } }, _sum: { spendCents: true, leads: true } });
    const [criativos, vidas, vendas, campanhas, d90, d7, dCbo] = await Promise.all([
      prisma.metaAdCreative.findMany({
        // O "status: null" é de propósito: no banco, "não é ARCHIVED" descarta também quem está sem valor, e aí um carro
        // anunciado parecia livre pra ser sugerido.
        where: { adAccountId: { in: contas }, OR: [{ status: null }, { status: { notIn: ["ARCHIVED", "DELETED"] } }] },
        select: { adId: true, adName: true, effectiveStatus: true, titulo: true, legenda: true, campaignId: true },
      }),
      prisma.metaLifetime.findMany({ where: { adAccountId: { in: contas } }, select: { adId: true, spendCents: true, leads: true, desde: true, campaignId: true } }),
      prisma.clientSale.findMany({
        where: { clientId: l.id, anuncioIds: { not: null }, soldAt: { gte: new Date(agora.getTime() - 120 * DIA) } },
        select: { anuncioIds: true },
      }),
      prisma.metaCampaign.findMany({
        where: { adAccountId: { in: contas }, OR: [{ dailyBudgetCents: { gt: 0 } }, { lifetimeBudgetCents: { gt: 0 } }] },
        select: { campaignId: true },
      }),
      somar(diasAtras(90)),
      somar(diasAtras(7)),
      somar(diasAtras(REGUA.cboDias)),
    ]);
    // Verba na campanha = CBO. Na ABO a verba está no conjunto e a campanha vem sem valor.
    const comVerbaNaCampanha = new Set(campanhas.map((c) => c.campaignId));
    const [m90, m7, mCbo] = [d90, d7, dCbo].map((x) => new Map(x.map((g) => [g.adId, { gasto: g._sum.spendCents ?? 0, leads: g._sum.leads ?? 0 }])));
    const vida = new Map(vidas.map((v) => [v.adId, v]));
    const dados: DadosDaLoja = {
      loja: { id: l.id, nome: l.companyName },
      estoqueLigadoEm: l.estoqueDaLoja.criadoEm,
      carros: l.estoqueCarros,
      procura,
      anuncios: criativos.map((c) => {
        const campanhaId = c.campaignId ?? vida.get(c.adId)?.campaignId ?? null;
        return {
        adId: c.adId,
        nome: c.adName,
        textos: [c.titulo, c.legenda].filter((x): x is string => !!x),
        status: c.effectiveStatus,
        spendCents: vida.get(c.adId)?.spendCents ?? 0,
        leads: vida.get(c.adId)?.leads ?? 0,
        desde: vida.get(c.adId)?.desde ?? null,
        campanhaId,
        cbo: campanhaId !== null && comVerbaNaCampanha.has(campanhaId),
        recente: {
          gasto90Cents: m90.get(c.adId)?.gasto ?? 0,
          leads90: m90.get(c.adId)?.leads ?? 0,
          gasto7Cents: m7.get(c.adId)?.gasto ?? 0,
          leads7: m7.get(c.adId)?.leads ?? 0,
          gastoCboCents: mCbo.get(c.adId)?.gasto ?? 0,
          leadsCbo: mCbo.get(c.adId)?.leads ?? 0,
        },
        };
      }),
      anunciosVendidos: new Set(vendas.flatMap((v) => (v.anuncioIds ?? "").split(",").filter(Boolean))),
    };
    resultado.push({
      loja: dados.loja,
      carrosNoSite: l.estoqueCarros.filter((c) => !c.sumiuEm).length,
      sugestoes: gerarSugestoes(dados, agora),
    });
  }
  return { lojas: resultado, semEstoque };
}

/**
 * Quantos contatos cada modelo trouxe desde `desde`, somando TODAS as lojas da casa.
 *
 * Só a soma sai daqui: nenhuma loja descobre o número da outra.
 */
async function procuraPorModelo(desde: Date): Promise<Map<string, number>> {
  const anuncios = await prisma.metaInsightDaily.groupBy({
    by: ["adName"],
    where: { date: { gte: desde }, leads: { gt: 0 } },
    _sum: { leads: true },
  });
  const soma = new Map<string, number>();
  for (const a of anuncios) {
    const modelo = lerModelo(a.adName);
    if (modelo) soma.set(modelo.nome, (soma.get(modelo.nome) ?? 0) + (a._sum.leads ?? 0));
  }
  return soma;
}
