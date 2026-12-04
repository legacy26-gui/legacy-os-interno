import "server-only";

import { prisma } from "@/lib/prisma";
import { CARTEIRA } from "@/lib/carteira";
import { TIPOS_DA_AGENDA, type DadosRel } from "./tipos";

// Legacy Relationship — o que as telas leem. Tudo calculado do que já existe no sistema (visitas, vendas, Meta, onboarding)
// mais os registros do relacionamento (rel_registros). Nenhum número inventado: o que não tem dado aparece como "—".

const DIA = 86_400_000;
export const DIAS_SEM_CONTATO = 21;

export interface ClienteRel {
  id: string;
  nome: string;
  cidade: string | null;
  estado: string | null;
  gestor: string | null;
  status: string;
  plano: string | null;
  ultimoContato: Date | null;
  diasSemContato: number | null;
  vendasNoMes: number;
  intervencoesAbertas: number;
  intervencaoAlta: boolean;
  oportunidades: number;
  satisfacao: number | null;
  saude: { nota: number; faixa: "otima" | "boa" | "atencao" | "critica"; motivos: string[] };
}

/** A carteira inteira com o que o relacionamento precisa de cada loja. */
export async function carteiraDoRelacionamento(agora = new Date()): Promise<ClienteRel[]> {
  const inicioMes = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), 1));
  const [clientes, visitas, contatos, vendas, abertos, ultimaSatisfacao] = await Promise.all([
    prisma.client.findMany({
      where: CARTEIRA,
      select: { id: true, companyName: true, city: true, state: true, status: true, plan: true, ultimaVisitaEm: true, manager: { select: { name: true } } },
      orderBy: { companyName: "asc" },
    }),
    prisma.visitaDaLoja.groupBy({ by: ["clientId"], _max: { dia: true } }),
    prisma.relRegistro.groupBy({ by: ["clientId"], where: { tipo: { in: [...TIPOS_DA_AGENDA] }, status: "resolvido" }, _max: { feitoEm: true } }),
    prisma.clientSale.groupBy({ by: ["clientId"], where: { soldAt: { gte: inicioMes } }, _count: { _all: true } }),
    prisma.relRegistro.findMany({ where: { tipo: { in: ["intervencao", "oportunidade"] }, status: { in: ["aberto", "andamento"] } }, select: { clientId: true, tipo: true, prioridade: true } }),
    prisma.relRegistro.findMany({ where: { tipo: { in: ["visita", "ligacao", "reuniao"] }, status: "resolvido" }, orderBy: { feitoEm: "desc" }, select: { clientId: true, dados: true }, take: 2000 }),
  ]);
  const max = (...d: (Date | null | undefined)[]) => d.filter((x): x is Date => !!x).sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
  const visita = new Map(visitas.map((v) => [v.clientId, v._max.dia]));
  const contato = new Map(contatos.filter((c) => c.clientId).map((c) => [c.clientId as string, c._max.feitoEm]));
  const venda = new Map(vendas.map((v) => [v.clientId, v._count._all]));
  const satisf = new Map<string, number>();
  for (const r of ultimaSatisfacao) {
    const s = (r.dados as DadosRel | null)?.satisfacao;
    if (r.clientId && typeof s === "number" && !satisf.has(r.clientId)) satisf.set(r.clientId, s);
  }
  return clientes.map((c) => {
    const ultimo = max(visita.get(c.id), contato.get(c.id), c.ultimaVisitaEm);
    const dias = ultimo ? Math.floor((agora.getTime() - ultimo.getTime()) / DIA) : null;
    const meus = abertos.filter((a) => a.clientId === c.id);
    const intervencoes = meus.filter((a) => a.tipo === "intervencao");
    const base = {
      id: c.id,
      nome: c.companyName,
      cidade: c.city,
      estado: c.state,
      gestor: c.manager?.name?.split(" ")[0] ?? null,
      status: c.status,
      plano: c.plan,
      ultimoContato: ultimo,
      diasSemContato: dias,
      vendasNoMes: venda.get(c.id) ?? 0,
      intervencoesAbertas: intervencoes.length,
      intervencaoAlta: intervencoes.some((i) => i.prioridade === "alta"),
      oportunidades: meus.filter((a) => a.tipo === "oportunidade").length,
      satisfacao: satisf.get(c.id) ?? null,
    };
    return { ...base, saude: saudeDe(base) };
  });
}

/**
 * Legacy Health Score (0–100), só com o que o sistema sabe: contato recente, satisfação dita na visita/ligação, vendas do mês e
 * problemas abertos. Cada desconto tem o motivo escrito — o número nunca aparece sem explicação.
 */
export function saudeDe(c: Omit<ClienteRel, "saude">): ClienteRel["saude"] {
  let nota = 100;
  const motivos: string[] = [];
  if (c.diasSemContato === null) {
    nota -= 25;
    motivos.push("nenhum contato registrado");
  } else if (c.diasSemContato > 45) {
    nota -= 30;
    motivos.push(`${c.diasSemContato} dias sem contato`);
  } else if (c.diasSemContato > DIAS_SEM_CONTATO) {
    nota -= 15;
    motivos.push(`${c.diasSemContato} dias sem contato`);
  }
  if (c.satisfacao !== null && c.satisfacao <= 2) {
    nota -= 25;
    motivos.push(`satisfação ${c.satisfacao}/5`);
  } else if (c.satisfacao === 3) {
    nota -= 10;
    motivos.push("satisfação 3/5");
  }
  if (c.intervencaoAlta) {
    nota -= 25;
    motivos.push("problema urgente aberto");
  } else if (c.intervencoesAbertas > 0) {
    nota -= 10 * Math.min(2, c.intervencoesAbertas);
    motivos.push(`${c.intervencoesAbertas} problema(s) aberto(s)`);
  }
  if (c.status === "ATIVO" && c.vendasNoMes === 0) {
    nota -= 10;
    motivos.push("sem venda registrada no mês");
  }
  nota = Math.max(0, Math.min(100, nota));
  const faixa = nota >= 85 ? "otima" : nota >= 70 ? "boa" : nota >= 50 ? "atencao" : "critica";
  return { nota, faixa, motivos };
}

/** As prioridades do dia (regras, explicadas): quem atender primeiro e por quê. */
export function prioridades(carteira: ClienteRel[], limite = 6) {
  return [...carteira]
    .filter((c) => c.saude.faixa === "critica" || c.saude.faixa === "atencao")
    .sort((a, b) => a.saude.nota - b.saude.nota)
    .slice(0, limite)
    .map((c) => ({
      id: c.id,
      nome: c.nome,
      nota: c.saude.nota,
      motivo: c.saude.motivos.join(" · "),
      acao: c.intervencaoAlta ? "Resolver o problema urgente" : (c.diasSemContato ?? 99) > DIAS_SEM_CONTATO ? "Ligar ou visitar" : c.satisfacao !== null && c.satisfacao <= 3 ? "Conversar com o dono" : "Acompanhar",
    }));
}

/** Os números do painel. */
export async function numerosDoPainel(carteira: ClienteRel[], agora = new Date()) {
  const fimSemana = new Date(agora.getTime() + 7 * DIA);
  const [agenda, abertos, onboardings] = await Promise.all([
    prisma.relRegistro.groupBy({ by: ["tipo"], where: { tipo: { in: [...TIPOS_DA_AGENDA] }, status: "aberto", quando: { lte: fimSemana } }, _count: { _all: true } }),
    prisma.relRegistro.groupBy({ by: ["tipo"], where: { tipo: { in: ["intervencao", "oportunidade", "indicacao", "acao"] }, status: { in: ["aberto", "andamento"] } }, _count: { _all: true } }),
    prisma.clientOnboarding.count({ where: { status: { in: ["NOVO", "EM_ANDAMENTO"] } } }),
  ]);
  const n = (l: { tipo: string; _count: { _all: number } }[], t: string) => l.find((x) => x.tipo === t)?._count._all ?? 0;
  return {
    carteira: carteira.length,
    atencao: carteira.filter((c) => c.saude.faixa === "atencao" || c.saude.faixa === "critica").length,
    semContato: carteira.filter((c) => c.diasSemContato === null || c.diasSemContato > DIAS_SEM_CONTATO).length,
    visitas: n(agenda, "visita"),
    ligacoes: n(agenda, "ligacao") + n(agenda, "retorno"),
    intervencoes: n(abertos, "intervencao"),
    oportunidades: n(abertos, "oportunidade"),
    indicacoes: n(abertos, "indicacao"),
    onboardings,
  };
}
