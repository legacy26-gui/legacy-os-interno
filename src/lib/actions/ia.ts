"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireModuleAccess } from "@/lib/dal";
import { DIAS_DO_AGORA_NAO, ehChaveDeDecisao } from "@/lib/ia/decisoes";

// "Agora não": a decisão sai da tela DESTA pessoa por uma semana e volta se o problema continuar. Não existe "nunca mais", pelo
// mesmo motivo dos alertas: o que se apaga com um clique vira clique automático. Usa a mesma tabela do "lembrar amanhã".

export async function deixarParaDepois(chave: string): Promise<{ ok: boolean }> {
  const user = await requireModuleAccess("gestao-contas");
  if (!ehChaveDeDecisao(chave)) return { ok: false };
  const silenciadoAte = new Date(Date.now() + DIAS_DO_AGORA_NAO * 86_400_000);
  await prisma.alertaEstado.upsert({
    where: { userId_chave: { userId: user.id, chave } },
    update: { silenciadoAte },
    create: { userId: user.id, chave, silenciadoAte },
  });
  revalidatePath("/ia");
  return { ok: true };
}
