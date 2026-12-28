import "server-only";

import { prisma } from "@/lib/prisma";
import { CARTEIRA, type PessoaDaCasa } from "@/lib/carteira";
import { diaDaCasaComoData } from "@/lib/dia-da-casa";
import { numerosDaCarteira } from "@/lib/hoje/numeros";
import { sugestoesDaCarteira } from "@/lib/inteligencia/sugestoes-da-carteira";
import { descreverVerba, lojasComPoucaVerba } from "@/lib/meta/lojas-sem-verba";
import { carteiraDoRelacionamento, prioridades } from "@/lib/relacionamento/dados";
import { listaDoDia } from "@/lib/tarefas/dados";
import type { AgenteId } from "./gente";

// O que cada um sabe da casa, lido do sistema na hora.
//
// Tudo aqui é conta pronta, escrita em frase: o modelo recebe o fato e opina, nunca calcula. É o que impede número inventado.
// Mensalidade, telefone de lead e caixa ficam de fora de propósito: ninguém da equipe precisa disso pra trabalhar.
// Uma consulta que falha vira "não consegui ler", e não derruba as outras.

const DIA = 86_400_000;
const nome1 = (n: string) => n.trim().split(/\s+/)[0];
const lista = (itens: string[], max: number) => [...itens.slice(0, max), ...(itens.length > max ? [`e mais ${itens.length - max}`] : [])].map((i) => `- ${i}`).join("\n");
const dd = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "UTC", day: "2-digit", month: "2-digit" });

async function bloco(titulo: string, ler: () => Promise<string>): Promise<string> {
  try {
    return `${titulo}\n${(await ler()) || "- Nada."}`;
  } catch (e) {
    console.error(`[equipe-ia] ${titulo}`, e);
    return `${titulo}\n- Não consegui ler agora. Não opine sobre isto.`;
  }
}

const tarefasDaEquipe = (agora: Date) =>
  bloco("TAREFAS DE CADA PESSOA HOJE", async () => {
    const hoje = diaDaCasaComoData(agora);
    const gente = await prisma.user.findMany({ where: { active: true, empresas: { has: "AGENCIA" } }, select: { id: true, name: true }, orderBy: { name: "asc" } });
    const linhas = await Promise.all(
      gente.map(async (p) => {
        const abertas = (await listaDoDia(p.id, hoje)).filter((i) => !i.feita);
        const atrasadas = abertas.filter((i) => i.atrasada);
        return `${nome1(p.name)}: ${abertas.length} abertas, ${atrasadas.length} atrasadas${atrasadas.length ? ` (${atrasadas.slice(0, 3).map((i) => `"${i.titulo.slice(0, 80)}"${i.prazo ? `, era ${dd(i.prazo)}` : ""}`).join("; ")})` : ""}`;
      }),
    );
    return lista(linhas, 15);
  });

const videos = (agora: Date) =>
  bloco("GRAVAÇÕES E ENTREGAS", async () => {
    const hoje = diaDaCasaComoData(agora);
    const g = await prisma.gravacao.findMany({
      where: { empresa: "AGENCIA", entregueEm: null, gravadoEm: { gte: new Date(hoje.getTime() - 45 * DIA), lt: new Date(hoje.getTime() + 8 * DIA) } },
      select: { loja: true, quantidade: true, gravadoEm: true, entregaEm: true },
      orderBy: { gravadoEm: "asc" },
    });
    return lista(g.map((x) => `${x.loja}: ${x.quantidade} carro(s), gravação ${dd(x.gravadoEm)}, entrega ${dd(x.entregaEm)}${x.entregaEm < hoje ? " (ATRASADA)" : ""}`), 12);
  });

const campanhas = (dono: PessoaDaCasa, agora: Date) =>
  bloco("CAMPANHAS DAS LOJAS", async () => {
    const [n, verba] = await Promise.all([numerosDaCarteira(dono, "AGENCIA", agora), lojasComPoucaVerba(agora)]);
    const linhas = n ? [`${n.lojas} lojas. Últimos 7 dias, sem contar hoje: ${n.leads7Dias} contatos${n.custoPorLeadCents === null ? "" : `, custo médio de R$ ${(n.custoPorLeadCents / 100).toFixed(2).replace(".", ",")}`}. Carros vendidos registrados no mês: ${n.vendasNoMes}.`] : [];
    return lista([...linhas, ...verba.map((v) => `Verba, ${v.nome}: ${descreverVerba(v)}`)], 14);
  });

const sugestoes = (dono: PessoaDaCasa, agora: Date) =>
  bloco("O QUE O SISTEMA ACHOU CRUZANDO ESTOQUE E ANÚNCIO", async () => {
    const { lojas } = await sugestoesDaCarteira(dono, { agora });
    const todas = lojas.flatMap((l) => l.sugestoes).sort((a, b) => a.prioridade - b.prioridade);
    // No máximo 2 por loja: senão uma loja bagunçada ocupa a lista inteira.
    const vistas = new Map<string, number>();
    const variadas = todas.filter((s) => (vistas.set(s.lojaId, (vistas.get(s.lojaId) ?? 0) + 1), vistas.get(s.lojaId)! <= 2));
    return lista(variadas.map((s) => `${s.loja}: ${s.titulo}. ${s.detalhe}`.slice(0, 260)), 14);
  });

const relacionamento = (agora: Date) =>
  bloco("LOJAS QUE PRECISAM DE ATENÇÃO", async () => {
    const carteira = await carteiraDoRelacionamento(agora);
    const quem = new Map(carteira.map((c) => [c.id, c.gestor]));
    return lista(prioridades(carteira, 10).map((p) => `${p.nome} (nota ${p.nota} de 100, gestor: ${quem.get(p.id) ?? "sem gestor"}): ${p.motivo}`), 10);
  });

const funil = (agora: Date) =>
  bloco("FUNIL COMERCIAL DA LEGACY", async () => {
    const hoje = diaDaCasaComoData(agora);
    const mes = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), 1));
    const da = { empresa: "AGENCIA" as const };
    const [etapas, novos, fechados, reunioes90, fechados90, parados] = await Promise.all([
      prisma.lead.groupBy({ by: ["stage"], where: { ...da, stage: { notIn: ["FECHADO", "PERDIDO"] } }, _count: { _all: true } }),
      prisma.lead.count({ where: { ...da, createdAt: { gte: mes } } }),
      prisma.lead.count({ where: { ...da, wonAt: { gte: mes } } }),
      prisma.lead.count({ where: { ...da, meetingHeldAt: { gte: new Date(agora.getTime() - 90 * DIA) } } }),
      prisma.lead.count({ where: { ...da, meetingHeldAt: { gte: new Date(agora.getTime() - 90 * DIA) }, wonAt: { not: null } } }),
      prisma.lead.findMany({ where: { ...da, stage: { notIn: ["FECHADO", "PERDIDO"] }, updatedAt: { lt: new Date(agora.getTime() - 3 * DIA) } }, select: { companyName: true, stage: true, updatedAt: true, owner: { select: { name: true } } }, orderBy: { updatedAt: "desc" }, take: 10 }),
    ]);
    const e = (s: string) => s.toLowerCase().replaceAll("_", " ");
    return lista([
      `No mês: ${novos} leads novos, ${fechados} fechados.`,
      `Últimos 90 dias: ${reunioes90} reuniões realizadas, ${fechados90} dessas viraram cliente.`,
      ...etapas.map((x) => `Em ${e(x.stage)}: ${x._count._all}`),
      ...parados.map((p) => `${p.companyName}: em ${e(p.stage)}, sem mexer há ${Math.floor((agora.getTime() - p.updatedAt.getTime()) / DIA)} dias${p.owner ? `, com ${nome1(p.owner.name)}` : ", sem responsável"}`),
    ], 20);
  });

const novidades = (agora: Date) =>
  bloco("CARROS QUE ENTRARAM NO SITE DAS LOJAS NOS ÚLTIMOS 7 DIAS", async () => {
    const c = await prisma.estoqueCarro.findMany({
      where: { sumiuEm: null, primeiraVezEm: { gte: new Date(agora.getTime() - 7 * DIA) }, client: CARTEIRA },
      select: { titulo: true, anoModelo: true, client: { select: { companyName: true } } },
      orderBy: { primeiraVezEm: "desc" },
      take: 14,
    });
    return lista(c.map((x) => `${x.client.companyName}: ${x.titulo}${x.anoModelo ? ` ${x.anoModelo}` : ""}`), 14);
  });

const LEITURAS: Record<AgenteId, (dono: PessoaDaCasa, agora: Date) => Promise<string>[]> = {
  chefe: (_, a) => [tarefasDaEquipe(a), videos(a)],
  trafego: (d, a) => [campanhas(d, a), sugestoes(d, a)],
  relacao: (_, a) => [relacionamento(a)],
  publi: (_, a) => [videos(a), novidades(a)],
  comercial: (_, a) => [funil(a)],
};

/** O que esta pessoa da equipe enxerga agora. */
export async function fatosDe(id: AgenteId, dono: PessoaDaCasa, agora = new Date()): Promise<string> {
  return (await Promise.all(LEITURAS[id](dono, agora))).join("\n\n");
}
