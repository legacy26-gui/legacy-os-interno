import "server-only";

import { prisma } from "@/lib/prisma";
import { segundaDaSemana } from "@/lib/dia-da-casa";
import { estoqueDaFicha, type CarroDaFicha } from "@/lib/estoque/da-loja";
import { leituraDasLojas, type LeituraDaLoja } from "@/lib/inteligencia/leitura-da-carteira";
import { medirAtendimento, type Atendimento } from "./atendimento";
import { carteiraDoRelacionamento, type ClienteRel } from "./dados";
import { pautaDaVisita } from "./pauta";
import { detalhesDasLojas } from "./rota";
import type { DadosRel } from "./tipos";

// O documento que o CS leva pra cada visita: tudo que o sistema sabe da loja, numa folha.
//
// É montado na hora de abrir, e não quando a visita é marcada: marcada na segunda e lida na sexta, os números são os de sexta.
// Nada aqui é escrito por modelo de IA, e o que não tem dado aparece como "sem dado", com o motivo.
//
// A mensalidade e qualquer cobrança da Legacy ficam FORA: o documento anda no celular e pode ser aberto na frente do lojista.

const DIA = 86_400_000;
const PARADO_DIAS = 30;

export interface Dossie {
  loja: ClienteRel & { dono: string; site: boolean };
  vendas: {
    ultimos30: number;
    porMes: { mes: string; quantidade: number }[];
    /** Média dos 3 meses fechados. */
    media: number;
    ultima: { em: Date; oQue: string | null } | null;
    /** Carros que saíram do site por mês. Quase sempre é venda, mas pode ser troca ou devolução. */
    sairamDoSitePorMes: number | null;
  };
  anuncios: LeituraDaLoja | null;
  leads30: number;
  atendimento: Atendimento | null;
  estoque: { total: number; semAnuncio: number | null; parados: number; acimaDaFipe: number; valorCents: number; mediaDeDias: number; destaques: CarroDaFicha[] } | null;
  ultimaVisita: { em: Date; quem: string | null; dados: DadosRel; descricao: string | null } | null;
  abertos: { tipo: string; titulo: string; desde: Date }[];
  diasSemVideo: number | null;
  pauta: string[];
}

const doMes = (d: Date, menos: number) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - menos, 1));

export async function dossiesDasLojas(ids: string[], agora = new Date()): Promise<Dossie[]> {
  if (ids.length === 0) return [];
  const [carteira, detalhes, leituras] = await Promise.all([
    carteiraDoRelacionamento(agora),
    detalhesDasLojas(ids, agora),
    leituraDasLojas({ id: { in: ids } }, agora),
  ]);
  const porId = new Map(carteira.map((c) => [c.id, c]));
  const prontos: Dossie[] = [];
  // Uma loja por vez: a semana inteira de uma vez abriria consultas demais no banco.
  for (const id of ids) {
    const c = porId.get(id);
    const d = detalhes.get(id);
    if (!c || !d) continue;
    const trinta = new Date(agora.getTime() - 30 * DIA);
    const [vendas, estoque, ligado, sairam, leadsDaLoja, visita, abertos] = await Promise.all([
      prisma.clientSale.findMany({ where: { clientId: id }, orderBy: { soldAt: "desc" }, take: 400, select: { soldAt: true, description: true } }),
      estoqueDaFicha(id, agora),
      prisma.estoqueDaLoja.findUnique({ where: { clientId: id }, select: { criadoEm: true } }),
      prisma.estoqueCarro.count({ where: { clientId: id, sumiuEm: { gte: new Date(agora.getTime() - 90 * DIA) } } }),
      prisma.lojaLead.findMany({
        where: { clientId: id, criadoEm: { gte: trinta } },
        select: { mensagens: { where: { de: { in: ["cliente", "loja"] } }, orderBy: { criadoEm: "asc" }, take: 40, select: { de: true, via: true, criadoEm: true } } },
      }),
      prisma.relRegistro.findFirst({
        where: { clientId: id, tipo: "visita", status: "resolvido" },
        orderBy: { feitoEm: "desc" },
        select: { feitoEm: true, descricao: true, dados: true, responsavel: { select: { name: true } } },
      }),
      prisma.relRegistro.findMany({
        where: { clientId: id, tipo: { in: ["intervencao", "oportunidade"] }, status: { in: ["aberto", "andamento"] } },
        orderBy: { criadoEm: "asc" },
        select: { tipo: true, titulo: true, criadoEm: true },
      }),
    ]);

    const meses = [3, 2, 1].map((n) => {
      const [de, ate] = [doMes(agora, n), doMes(agora, n - 1)];
      return { mes: de.toLocaleDateString("pt-BR", { timeZone: "UTC", month: "long" }), quantidade: vendas.filter((v) => v.soldAt >= de && v.soldAt < ate).length };
    });
    const diasLigado = ligado ? Math.min(90, (agora.getTime() - ligado.criadoEm.getTime()) / DIA) : 0;
    const atendimento = medirAtendimento(leadsDaLoja.map((l) => l.mensagens));
    const parados = estoque.carros.filter((x) => x.dias >= PARADO_DIAS);

    prontos.push({
      loja: { ...c, dono: d.dono, site: estoque.ligado },
      vendas: {
        ultimos30: d.vendas30Dias,
        porMes: meses,
        media: meses.reduce((s, m) => s + m.quantidade, 0) / meses.length,
        ultima: vendas[0] ? { em: vendas[0].soldAt, oQue: vendas[0].description } : null,
        sairamDoSitePorMes: diasLigado >= 30 ? (sairam / diasLigado) * 30 : null,
      },
      anuncios: leituras.find((l) => l.id === id) ?? null,
      leads30: d.leads30Dias,
      atendimento: atendimento.conversas > 0 ? atendimento : null,
      estoque: estoque.ligado && estoque.carros.length > 0
        ? {
            total: estoque.carros.length,
            semAnuncio: estoque.temConta ? estoque.carros.filter((x) => x.anuncio.tipo === "sem").length : null,
            parados: parados.length,
            acimaDaFipe: estoque.carros.filter((x) => (x.fipe?.pct ?? 0) >= 0.1).length,
            valorCents: estoque.carros.reduce((s, x) => s + (x.precoCents ?? 0), 0),
            mediaDeDias: Math.round(estoque.carros.reduce((s, x) => s + x.dias, 0) / estoque.carros.length),
            destaques: [...parados].sort((a, b) => b.dias - a.dias).slice(0, 8),
          }
        : null,
      ultimaVisita: visita?.feitoEm ? { em: visita.feitoEm, quem: visita.responsavel?.name.split(" ")[0] ?? null, dados: (visita.dados as DadosRel | null) ?? {}, descricao: visita.descricao } : null,
      abertos: abertos.map((a) => ({ tipo: a.tipo, titulo: a.titulo, desde: a.criadoEm })),
      diasSemVideo: d.diasSemVideo,
      pauta: pautaDaVisita({ ...d, satisfacao: c.satisfacao }),
    });
  }
  return prontos;
}

export interface VisitaDaSemana {
  id: string;
  quando: Date;
  loja: { id: string; nome: string; cidade: string | null };
  responsavel: string | null;
}

/** As visitas marcadas de segunda a domingo. `pular` = 0 esta semana, 1 a próxima. */
export async function visitasDaSemana(pular: 0 | 1, agora = new Date()): Promise<{ de: Date; ate: Date; visitas: VisitaDaSemana[] }> {
  // Meia-noite de segunda em Brasília (UTC-3 o ano todo).
  const de = new Date(segundaDaSemana(agora).getTime() + 3 * 3_600_000 + pular * 7 * DIA);
  const ate = new Date(de.getTime() + 7 * DIA);
  const visitas = await prisma.relRegistro.findMany({
    where: { tipo: "visita", status: { in: ["aberto", "andamento"] }, quando: { gte: de, lt: ate }, clientId: { not: null } },
    orderBy: { quando: "asc" },
    select: { id: true, quando: true, client: { select: { id: true, companyName: true, city: true } }, responsavel: { select: { name: true } } },
  });
  return {
    de,
    ate,
    visitas: visitas.flatMap((v) =>
      v.client && v.quando ? [{ id: v.id, quando: v.quando, loja: { id: v.client.id, nome: v.client.companyName, cidade: v.client.city }, responsavel: v.responsavel?.name.split(" ")[0] ?? null }] : [],
    ),
  };
}
