import "server-only";

import { prisma } from "@/lib/prisma";
import { diaDaCasa, diaDaCasaComoData } from "@/lib/dia-da-casa";
import { enviarTexto } from "@/lib/whatsapp/zapi";
import { avisosLigados } from "./guarda";
import { textoDaReuniao, textoDosRecados } from "./mensagens";
import { puxarAssunto, reunir } from "./pensar";

// Eles falando sem ser chamados. Segunda: reunião curta sobre a semana. Terça a sábado: até 2 propostas, ou silêncio.
// Só roda com os avisos ligados pelo dono, e uma vez por dia (a reserva sai antes de gastar IA).

export async function rodarEquipeDeIa(agora = new Date()): Promise<{ enviou: boolean; motivo?: string }> {
  if (!(await avisosLigados())) return { enviou: false, motivo: "desligado" };
  const hora = Number(agora.toLocaleString("en-US", { timeZone: "America/Sao_Paulo", hour: "2-digit", hourCycle: "h23" }));
  if (hora < 7 || hora >= 12) return { enviou: false, motivo: "fora-do-horario" };
  const diaDaSemana = diaDaCasaComoData(agora).getUTCDay();
  if (diaDaSemana === 0) return { enviou: false, motivo: "domingo" };

  // Quem ligou os avisos é o dono; havendo mais de um ADMIN com WhatsApp, todos recebem a MESMA mensagem.
  const donos = await prisma.user.findMany({ where: { role: "ADMIN", active: true, empresas: { has: "AGENCIA" }, whatsapp: { not: null } }, select: { id: true, name: true, role: true, whatsapp: true }, orderBy: { createdAt: "asc" } });
  if (donos.length === 0) return { enviou: false, motivo: "dono-sem-whatsapp" };

  const reserva = `equipe-ia:${diaDaCasa(agora)}`;
  try {
    await prisma.roboExecucao.create({ data: { nome: reserva, rodouEm: agora } });
  } catch {
    return { enviou: false, motivo: "ja-rodou-hoje" };
  }

  let texto: string | null;
  try {
    if (diaDaSemana === 1) {
      const { reuniao, propostas } = await reunir(donos[0], "O que decide a nossa semana? Olhem as metas, o que está atrasado e a melhor oportunidade.", agora);
      texto = textoDaReuniao(reuniao, propostas);
    } else {
      const recados = await puxarAssunto(donos[0], agora);
      texto = recados.length ? textoDosRecados("🦅 *A equipe de IA pensou nisto*", recados) : null;
    }
  } catch (e) {
    await prisma.roboExecucao.deleteMany({ where: { nome: reserva } }); // não custou nada útil: dá pra tentar de novo
    throw e;
  }
  if (!texto) return { enviou: false, motivo: "nada-que-valesse" };
  const envios = await Promise.all(donos.map((d) => enviarTexto(d.whatsapp!.replace(/\D/g, ""), texto!)));
  return envios.some((e) => e.ok) ? { enviou: true } : { enviou: false, motivo: "whatsapp-recusou" };
}
