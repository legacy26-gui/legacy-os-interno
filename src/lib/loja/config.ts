import "server-only";

import { prisma } from "@/lib/prisma";
import { etapasDe } from "@/lib/loja/crm";
import { acordosDe } from "@/lib/loja/acordos";

/** As configurações do app da loja, com os padrões quando a loja ainda não mexeu em nada. */
export async function configDaLoja(clientId: string) {
  const c = await prisma.lojaConfig.findUnique({ where: { clientId } });
  return {
    etapas: etapasDe(c?.etapas),
    retornoPct: c?.retornoPct ?? 0,
    acordos: acordosDe(c?.acordos),
    iaAtende: c?.iaAtende ?? false,
    rodizio: c?.rodizio ?? true,
  };
}
