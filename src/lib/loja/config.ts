import "server-only";

import { prisma } from "@/lib/prisma";
import { etapasDe } from "@/lib/loja/crm";
import { acordosDe } from "@/lib/loja/acordos";
import { despesasFixasDe, type Comissao } from "@/lib/loja/financeiro-tipos";

/** As configurações do app da loja, com os padrões quando a loja ainda não mexeu em nada. */
export async function configDaLoja(clientId: string) {
  const c = await prisma.lojaConfig.findUnique({ where: { clientId } });
  return {
    etapas: etapasDe(c?.etapas),
    retornoPct: c?.retornoPct ?? 0,
    acordos: acordosDe(c?.acordos),
    iaAtende: c?.iaAtende ?? false,
    rodizio: c?.rodizio ?? true,
    confirmarVisitas: c?.confirmarVisitas ?? false,
    repasseMin: c?.repasseMin ?? 0,
    repasseHorario: c?.repasseHorario ?? true,
    comissao: { tipo: (["valor", "pct"].includes(c?.comissaoTipo ?? "") ? c!.comissaoTipo : "nenhuma") as Comissao["tipo"], valor: c?.comissaoValor ?? 0 } satisfies Comissao,
    despesasFixas: despesasFixasDe(c?.despesasFixas),
  };
}
