import "server-only";

import { prisma } from "@/lib/prisma";
import { CARTEIRA } from "@/lib/carteira";
import type { Prisma } from "@/generated/prisma/client";
import type { DadosRel, PrioridadeRel, StatusRel, TipoRel } from "@/lib/relacionamento/tipos";
import type { Opcao, RegistroNaTela } from "./componentes";

/** As lojas e as pessoas pros formulários. */
export async function opcoes(): Promise<{ clientes: Opcao[]; pessoas: Opcao[] }> {
  const [c, p] = await Promise.all([
    prisma.client.findMany({ where: CARTEIRA, select: { id: true, companyName: true }, orderBy: { companyName: "asc" } }),
    prisma.user.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  return { clientes: c.map((x) => ({ id: x.id, nome: x.companyName })), pessoas: p.map((x) => ({ id: x.id, nome: x.name })) };
}

export async function registrosNaTela(where: Prisma.RelRegistroWhereInput, orderBy: Prisma.RelRegistroOrderByWithRelationInput[] = [{ quando: "asc" }, { criadoEm: "desc" }], take = 300): Promise<RegistroNaTela[]> {
  const rs = await prisma.relRegistro.findMany({
    where,
    orderBy,
    take,
    include: { client: { select: { id: true, companyName: true } }, responsavel: { select: { name: true } } },
  });
  return rs.map((r) => ({
    id: r.id,
    tipo: r.tipo as TipoRel,
    titulo: r.titulo,
    descricao: r.descricao,
    status: r.status as StatusRel,
    prioridade: r.prioridade as PrioridadeRel,
    quando: r.quando?.toISOString() ?? null,
    feitoEm: r.feitoEm?.toISOString() ?? null,
    cliente: r.client ? { id: r.client.id, nome: r.client.companyName } : null,
    responsavel: r.responsavel?.name.split(" ")[0] ?? null,
    dados: (r.dados as DadosRel | null) ?? {},
    origem: r.origem,
    criadoEm: r.criadoEm.toISOString(),
  }));
}
