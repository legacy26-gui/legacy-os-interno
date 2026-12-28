import "server-only";

import { prisma } from "@/lib/prisma";
import { diaDaCasaComoData } from "@/lib/dia-da-casa";
import { avisarTarefaNova, criarTarefa } from "@/lib/tarefas/dados";
import { pessoas } from "./guarda";

// O "sim" e o "não" do dono. Aprovar vira tarefa DE VERDADE pra uma pessoa de verdade; recusar vira aprendizado.

/**
 * Aprova pelo número. A troca aberto→aprovado é feita numa condição só: dois toques (ou o reenvio do WhatsApp) não criam duas
 * tarefas nem avisam a pessoa duas vezes.
 */
export async function aprovar(numero: number, dono: { id: string; name: string }, origem: "whatsapp" | "sistema", agora = new Date()): Promise<{ ok: boolean; texto: string }> {
  const r = await prisma.equipeIaRecado.findUnique({ where: { numero } });
  if (!r) return { ok: false, texto: `Não achei a proposta ${numero}. Manda *recados* para ver as que estão abertas.` };
  const pessoa = r.pessoaId ? (await pessoas()).find((p) => p.id === r.pessoaId) : undefined;
  const tomou = await prisma.equipeIaRecado.updateMany({ where: { id: r.id, situacao: "aberto" }, data: { situacao: "aprovado", decididoEm: agora } });
  if (tomou.count === 0) return { ok: false, texto: `A proposta ${numero} já foi ${r.situacao === "recusado" ? "recusada" : "aprovada"}.` };
  if (!pessoa) return { ok: true, texto: `✅ Aprovado: *${r.titulo}*.\n\nEla está sem responsável, então ainda não virou tarefa. Para criar, manda por exemplo: *pede pra Andrielli ${r.titulo.toLowerCase()}*.` };

  let tarefa;
  try {
    tarefa = await criarTarefa({ titulo: r.titulo, responsavelId: pessoa.id, criadaPorId: dono.id, recorrencia: "NENHUMA", prazo: r.prazo, diaDaSemana: null, diaDoMes: null, origem });
  } catch (e) {
    await prisma.equipeIaRecado.update({ where: { id: r.id }, data: { situacao: "aberto", decididoEm: null } });
    throw e;
  }
  await prisma.equipeIaRecado.update({ where: { id: r.id }, data: { tarefaId: tarefa.id } });
  if (pessoa.id === dono.id) return { ok: true, texto: `✅ Aprovado. *${r.titulo}* entrou na sua lista.` };
  const avisou = await avisarTarefaNova(tarefa, dono.name, pessoa.whatsapp, diaDaCasaComoData(agora));
  return { ok: true, texto: `✅ Aprovado. *${r.titulo}* virou tarefa de ${pessoa.nome}${avisou ? ". O aviso já foi no WhatsApp." : ". Não consegui avisar pelo WhatsApp, então fala com essa pessoa."}` };
}

export async function recusar(numero: number, motivo: string, agora = new Date()): Promise<{ ok: boolean; texto: string }> {
  const tomou = await prisma.equipeIaRecado.updateMany({ where: { numero, situacao: "aberto" }, data: { situacao: "recusado", motivo: motivo.trim().slice(0, 500) || null, decididoEm: agora } });
  if (tomou.count === 0) return { ok: false, texto: `Não achei a proposta ${numero} em aberto.` };
  return { ok: true, texto: motivo.trim() ? "Entendido. Eles vão levar esse motivo para as próximas." : `Recusada. Se quiser que aprendam, me diz o motivo na próxima: *recusa ${numero} porque…*` };
}
