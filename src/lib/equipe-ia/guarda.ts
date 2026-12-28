import "server-only";

import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";
import { ehAgente, MANUAL_INICIAL, type AgenteId } from "./gente";

// O que a equipe de IA lembra: manual, regras ensinadas, decisões do dono e conversas.

export interface Turno {
  de: "dono" | "ia";
  texto: string;
}

export interface Pessoa {
  id: string;
  nome: string;
}

const LEMBRA_TURNOS = 16;

/** As tabelas nascem só quando o ramo vai pro ar (scripts/migrar.mjs). Na prévia elas não existem, e isso não é defeito. */
export const semTabela = (e: unknown) => (e as { code?: string })?.code === "P2021";

export async function lerTexto(chave: "manual" | "avisos"): Promise<string | null> {
  return (await prisma.equipeIaTexto.findUnique({ where: { chave } }))?.texto ?? null;
}

export async function guardarTexto(chave: "manual" | "avisos", texto: string) {
  await prisma.equipeIaTexto.upsert({ where: { chave }, create: { chave, texto }, update: { texto } });
}

export const manual = async () => (await lerTexto("manual")) ?? MANUAL_INICIAL;
/** Escrever sem ser chamada começa DESLIGADO: publicar isto não faz ninguém receber mensagem. */
export const avisosLigados = async () => (await lerTexto("avisos")) === "ligado";

export const regras = () => prisma.equipeIaRegra.findMany({ orderBy: { criadaEm: "asc" }, take: 200 });
export async function ensinar(para: AgenteId | "todos", texto: string) {
  await prisma.equipeIaRegra.create({ data: { para, texto: texto.trim().slice(0, 500) } });
}

export const abertos = () => prisma.equipeIaRecado.findMany({ where: { situacao: "aberto" }, orderBy: { criadoEm: "desc" }, take: 20 });
export const decididos = (quantos = 15) => prisma.equipeIaRecado.findMany({ where: { situacao: { not: "aberto" } }, orderBy: { decididoEm: "desc" }, take: quantos });

/** As pessoas de verdade da agência: só elas podem receber tarefa. */
export async function pessoas(): Promise<(Pessoa & { completo: string; whatsapp: string | null })[]> {
  const g = await prisma.user.findMany({ where: { active: true, empresas: { has: "AGENCIA" } }, select: { id: true, name: true, whatsapp: true }, orderBy: { name: "asc" } });
  return g.map((p) => ({ id: p.id, nome: p.name.trim().split(/\s+/)[0], completo: p.name, whatsapp: p.whatsapp }));
}

/** O nome que a IA escreveu, virado pessoa. Dois com o mesmo nome é ninguém: tarefa pra pessoa errada é pior que perguntar. */
export function acharPessoa<P extends Pessoa>(nome: string | null, gente: P[]): P | null {
  const n = nome?.trim().split(/\s+/)[0]?.toLowerCase();
  const achadas = n ? gente.filter((p) => p.nome.toLowerCase() === n) : [];
  return achadas.length === 1 ? achadas[0] : null;
}

export async function lerConversa(userId: string, agente: AgenteId): Promise<Turno[]> {
  const c = await prisma.equipeIaConversa.findUnique({ where: { userId_agente: { userId, agente } } });
  if (!Array.isArray(c?.turnos)) return [];
  return c.turnos
    .filter((t): t is { de: string; texto: string } => !!t && typeof t === "object" && "de" in t && "texto" in t)
    .map((t) => ({ de: t.de === "ia" ? ("ia" as const) : ("dono" as const), texto: String(t.texto).slice(0, 4000) }));
}

export async function guardarConversa(userId: string, agente: AgenteId, turnos: Turno[]) {
  const curtos = turnos.slice(-LEMBRA_TURNOS) as unknown as Prisma.InputJsonValue;
  await prisma.equipeIaConversa.upsert({ where: { userId_agente: { userId, agente } }, create: { userId, agente, turnos: curtos }, update: { turnos: curtos } });
}

/** Com quem o dono falou por último, se foi agora há pouco: é o que deixa "e a segunda ideia?" chegar na pessoa certa. */
export async function falandoCom(userId: string, agora: Date, minutos = 10): Promise<AgenteId | null> {
  const ultima = await prisma.equipeIaConversa.findFirst({ where: { userId, atualizadoEm: { gte: new Date(agora.getTime() - minutos * 60_000) } }, orderBy: { atualizadoEm: "desc" } });
  if (!ultima || !ehAgente(ultima.agente)) return null;
  // Se depois disso ele falou com o Copiloto, o assunto já é outro.
  const copiloto = await prisma.conversaDoCopiloto.findUnique({ where: { userId }, select: { atualizadoEm: true } });
  return copiloto && copiloto.atualizadoEm > ultima.atualizadoEm ? null : ultima.agente;
}
