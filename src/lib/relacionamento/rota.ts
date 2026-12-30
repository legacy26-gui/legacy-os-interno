import "server-only";

import { prisma } from "@/lib/prisma";
import { diaDaCasa, diaDaCasaComoData } from "@/lib/dia-da-casa";
import { carteiraDoRelacionamento, DIAS_SEM_CONTATO, type ClienteRel } from "./dados";
import { pautaDaVisita } from "./pauta";

// A rota do dia de quem visita as lojas: as visitas marcadas, na ordem do horário, com o que conversar em cada uma — e quais
// lojas perto dali também estão pedindo visita.

const DIA = 86_400_000;
const PARADO_DIAS = 30;

export interface Parada {
  registroId: string;
  hora: string | null;
  /** Era pra ter sido em outro dia: "23/12". */
  atrasadaDe: string | null;
  loja: { id: string; nome: string; cidade: string | null; dono: string; whatsapp: string | null };
  /** De quem é a visita. */
  responsavel: string | null;
  recado: string | null;
  porque: string[];
  pauta: string[];
}

export interface LojaSugerida {
  id: string;
  nome: string;
  cidade: string | null;
  motivo: string;
  /** Já tem visita hoje nessa cidade. */
  noCaminho: boolean;
}

export interface RotaDoDia {
  paradas: Parada[];
  feitas: { id: string; loja: string; satisfacao: number | null }[];
  sugeridas: LojaSugerida[];
}

const cidadeDe = (c: { cidade: string | null; estado: string | null }) => [c.cidade, c.estado].filter(Boolean).join("/") || null;
const mesmaCidade = (a: string | null, b: string | null) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

export async function rotaDoDia(agora: Date = new Date(), limiteDeSugestoes = 6): Promise<RotaDoDia> {
  const hoje = diaDaCasa(agora);
  // Meia-noite de hoje e de amanhã em Brasília (UTC-3 o ano todo).
  const inicio = new Date(diaDaCasaComoData(agora).getTime() + 3 * 3_600_000);
  const fim = new Date(inicio.getTime() + DIA);

  const [marcadas, feitas, carteira] = await Promise.all([
    prisma.relRegistro.findMany({
      where: { tipo: "visita", status: { in: ["aberto", "andamento"] }, quando: { lt: fim }, clientId: { not: null } },
      orderBy: { quando: "asc" },
      select: { id: true, quando: true, descricao: true, clientId: true, responsavel: { select: { name: true } } },
    }),
    prisma.relRegistro.findMany({
      where: { tipo: "visita", status: "resolvido", feitoEm: { gte: inicio, lt: fim }, clientId: { not: null } },
      orderBy: { feitoEm: "asc" },
      select: { id: true, dados: true, client: { select: { companyName: true } } },
    }),
    carteiraDoRelacionamento(agora),
  ]);

  const porId = new Map(carteira.map((c) => [c.id, c]));
  // Loja que saiu da carteira não entra na rota, mesmo com visita esquecida na agenda.
  const visitas = marcadas.filter((m) => porId.has(m.clientId!));
  const ids = [...new Set(visitas.map((m) => m.clientId!))];
  const detalhes = await detalhesDasLojas(ids, agora);

  // As de hoje primeiro, pelo horário; as atrasadas vêm depois, porque já não têm hora certa.
  const ehHoje = (q: Date) => diaDaCasa(q) === hoje;
  const ordenadas = [...visitas.filter((v) => ehHoje(v.quando!)), ...visitas.filter((v) => !ehHoje(v.quando!))];

  const paradas = ordenadas.map((m): Parada => {
    const c = porId.get(m.clientId!)!;
    const d = detalhes.get(c.id)!;
    const deHoje = ehHoje(m.quando!);
    return {
      registroId: m.id,
      hora: deHoje ? m.quando!.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }) : null,
      atrasadaDe: deHoje ? null : m.quando!.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" }),
      loja: { id: c.id, nome: c.nome, cidade: cidadeDe(c), dono: d.dono, whatsapp: d.whatsapp },
      responsavel: m.responsavel?.name.split(" ")[0] ?? null,
      recado: m.descricao,
      porque: c.saude.motivos,
      pauta: pautaDaVisita({ ...d, satisfacao: c.satisfacao }),
    };
  });

  const cidadesDeHoje = paradas.map((p) => p.loja.cidade);
  const sugeridas = carteira
    .filter((c) => !ids.includes(c.id) && precisaDeVisita(c))
    .map((c) => ({ c, noCaminho: cidadesDeHoje.some((x) => mesmaCidade(x, cidadeDe(c))) }))
    .sort((a, b) => Number(b.noCaminho) - Number(a.noCaminho) || a.c.saude.nota - b.c.saude.nota)
    .slice(0, limiteDeSugestoes)
    .map(({ c, noCaminho }) => ({ id: c.id, nome: c.nome, cidade: cidadeDe(c), motivo: c.saude.motivos.join(", "), noCaminho }));

  return {
    paradas,
    feitas: feitas.map((f) => ({ id: f.id, loja: f.client?.companyName ?? "Loja", satisfacao: (f.dados as { satisfacao?: number } | null)?.satisfacao ?? null })),
    sugeridas,
  };
}

function precisaDeVisita(c: ClienteRel): boolean {
  return c.diasSemContato === null || c.diasSemContato > DIAS_SEM_CONTATO || c.saude.faixa === "atencao" || c.saude.faixa === "critica";
}

/** O que a pauta precisa saber de cada loja da rota, numa busca só por assunto (e não uma por loja). */
export async function detalhesDasLojas(ids: string[], agora: Date) {
  const trinta = new Date(agora.getTime() - 30 * DIA);
  const [lojas, abertos, vendas, ultimas, leads, videos, parados] = await Promise.all([
    prisma.client.findMany({ where: { id: { in: ids } }, select: { id: true, contactName: true, donoNome: true, whatsapp: true, phone: true } }),
    prisma.relRegistro.findMany({
      where: { clientId: { in: ids }, tipo: { in: ["intervencao", "oportunidade"] }, status: { in: ["aberto", "andamento"] } },
      orderBy: { criadoEm: "desc" },
      select: { clientId: true, tipo: true, titulo: true },
    }),
    prisma.clientSale.groupBy({ by: ["clientId"], where: { clientId: { in: ids }, soldAt: { gte: trinta } }, _count: { _all: true } }),
    prisma.clientSale.groupBy({ by: ["clientId"], where: { clientId: { in: ids } }, _max: { soldAt: true } }),
    prisma.metaAdAccount.findMany({
      where: { clientId: { in: ids }, active: true },
      select: { clientId: true, insights: { where: { date: { gte: trinta } }, select: { leads: true } } },
    }),
    prisma.gravacao.groupBy({ by: ["clientId"], where: { clientId: { in: ids }, gravadoEm: { lte: agora } }, _max: { gravadoEm: true } }),
    lojasComParadoSemAnuncio(ids, agora),
  ]);
  const dias = (d: Date | null | undefined) => (d ? Math.max(0, Math.floor((agora.getTime() - d.getTime()) / DIA)) : null);

  return new Map(
    lojas.map((l) => {
      const meus = abertos.filter((a) => a.clientId === l.id);
      return [
        l.id,
        {
          dono: l.donoNome ?? l.contactName,
          whatsapp: l.whatsapp ?? l.phone,
          problemas: meus.filter((a) => a.tipo === "intervencao").map((a) => a.titulo),
          oportunidades: meus.filter((a) => a.tipo === "oportunidade").map((a) => a.titulo),
          vendas30Dias: vendas.find((v) => v.clientId === l.id)?._count._all ?? 0,
          diasSemVenda: dias(ultimas.find((v) => v.clientId === l.id)?._max.soldAt),
          leads30Dias: leads.filter((c) => c.clientId === l.id).reduce((t, c) => t + c.insights.reduce((s, i) => s + i.leads, 0), 0),
          diasSemVideo: dias(videos.find((v) => v.clientId === l.id)?._max.gravadoEm),
          paradosSemAnuncio: parados.get(l.id) ?? 0,
        },
      ] as const;
    }),
  );
}

/** Carros há 30+ dias no site e com certeza sem anúncio. A regra de "sem anúncio" é a mesma da ficha da loja. */
async function lojasComParadoSemAnuncio(ids: string[], agora: Date): Promise<Map<string, number>> {
  const { estoqueDaFicha } = await import("@/lib/estoque/da-loja");
  const pares = await Promise.all(
    ids.map(async (id) => {
      const e = await estoqueDaFicha(id, agora);
      // Sem conta de anúncio ligada, TODO carro apareceria como "sem anúncio": não é informação.
      return [id, e.temConta ? e.carros.filter((c) => c.dias >= PARADO_DIAS && c.anuncio.tipo === "sem").length : 0] as const;
    }),
  );
  return new Map(pares);
}
