"use server";

import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/dal";
import { empresaAtual } from "@/lib/empresa-atual";
import { canAccessModule, moduleServesEmpresa } from "@/lib/permissions";
import { CARTEIRA, escopoDaCarteira } from "@/lib/carteira";

export interface LojaAchada {
  id: string;
  nome: string;
  onde: string | null;
}

/**
 * A busca do topo: acha loja pelo nome ou pela cidade.
 *
 * Passa pela mesma régua das telas: módulo, empresa aberta e carteira. O gestor só acha as lojas dele — busca
 * que devolve o que a lista não mostra seria um buraco na trava.
 */
export async function buscarLojas(texto: string): Promise<LojaAchada[]> {
  const termo = String(texto ?? "").trim().slice(0, 60);
  if (termo.length < 2) return [];

  const user = await getCurrentUser();
  if (!canAccessModule(user.role, "clientes", user.email) || !moduleServesEmpresa("clientes", await empresaAtual())) return [];

  const lojas = await prisma.client.findMany({
    where: {
      AND: [
        CARTEIRA,
        escopoDaCarteira(user),
        { OR: [{ companyName: { contains: termo, mode: "insensitive" } }, { city: { contains: termo, mode: "insensitive" } }] },
      ],
    },
    select: { id: true, companyName: true, city: true, state: true },
    orderBy: { companyName: "asc" },
    take: 6,
  });
  return lojas.map((l) => ({ id: l.id, nome: l.companyName, onde: [l.city, l.state].filter(Boolean).join("/") || null }));
}
