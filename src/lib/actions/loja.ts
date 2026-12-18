"use server";

import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/dal";
import { canAccessModule } from "@/lib/permissions";
import { criarSessaoDaLoja, exigirLojista, sairDaLoja } from "@/lib/loja/sessao";

// ── Lojista ──────────────────────────────────────────────────────────────────

export async function entrarNaLoja(_: unknown, form: FormData): Promise<{ erro?: string } | undefined> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const senha = String(form.get("senha") ?? "");
  const l = email ? await prisma.lojista.findUnique({ where: { email } }) : null;
  // Mesma resposta pra e-mail inexistente e senha errada: não diz quem tem conta.
  if (!l || !l.ativo || !(await bcrypt.compare(senha, l.senhaHash))) return { erro: "E-mail ou senha incorretos." };
  await prisma.lojista.update({ where: { id: l.id }, data: { ultimoAcessoEm: new Date() } });
  await criarSessaoDaLoja(l);
  redirect(l.trocarSenha ? "/loja/senha" : "/loja");
}

export async function trocarSenhaDaLoja(_: unknown, form: FormData): Promise<{ erro?: string } | undefined> {
  const l = await exigirLojista();
  const nova = String(form.get("senha") ?? "");
  if (nova.length < 8) return { erro: "A senha precisa ter pelo menos 8 caracteres." };
  if (nova !== String(form.get("confirma") ?? "")) return { erro: "As senhas não batem." };
  await prisma.lojista.update({ where: { id: l.id }, data: { senhaHash: await bcrypt.hash(nova, 10), trocarSenha: false } });
  redirect("/loja");
}

export async function sairDoAppDaLoja() {
  await sairDaLoja();
  redirect("/loja/entrar");
}

// ── Equipe da agência: cria e gerencia os acessos ────────────────────────────

async function podeGerenciar() {
  const u = await getCurrentUser();
  if (!canAccessModule(u.role, "clientes", u.email) && !canAccessModule(u.role, "relacionamento", u.email)) throw new Error("Sem acesso.");
  return u;
}

const senhaProvisoria = () => randomBytes(6).toString("base64url").replace(/[-_]/g, "x").slice(0, 10);

/** Cria o acesso e devolve a senha provisória UMA vez (no primeiro login a pessoa troca). */
export async function criarAcessoDaLoja(d: { clientId: string; nome: string; email: string; whatsapp?: string; papel: "dono" | "vendedor" }): Promise<{ ok: boolean; erro?: string; senha?: string }> {
  await podeGerenciar();
  const email = String(d.email ?? "").trim().toLowerCase();
  const nome = String(d.nome ?? "").trim().slice(0, 120);
  if (nome.length < 2) return { ok: false, erro: "Escreva o nome." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, erro: "E-mail inválido." };
  if (await prisma.lojista.findUnique({ where: { email } })) return { ok: false, erro: "Esse e-mail já tem acesso." };
  const senha = senhaProvisoria();
  await prisma.lojista.create({
    data: { clientId: d.clientId, nome, email, whatsapp: String(d.whatsapp ?? "").replace(/\D/g, "") || null, papel: d.papel === "dono" ? "dono" : "vendedor", senhaHash: await bcrypt.hash(senha, 10) },
  });
  revalidatePath(`/relacionamento/clientes/${d.clientId}`);
  return { ok: true, senha };
}

export async function novaSenhaDoLojista(id: string): Promise<{ ok: boolean; senha?: string }> {
  await podeGerenciar();
  const senha = senhaProvisoria();
  const l = await prisma.lojista.update({ where: { id }, data: { senhaHash: await bcrypt.hash(senha, 10), trocarSenha: true } });
  revalidatePath(`/relacionamento/clientes/${l.clientId}`);
  return { ok: true, senha };
}

export async function ativarLojista(id: string, ativo: boolean) {
  await podeGerenciar();
  const l = await prisma.lojista.update({ where: { id }, data: { ativo } });
  revalidatePath(`/relacionamento/clientes/${l.clientId}`);
  return { ok: true };
}

/** Pergunta ao Falcão pelo painel. */
export async function perguntarFalcao(pergunta: string, historico: { de: "eu" | "falcao"; texto: string }[]): Promise<{ ok: boolean; resposta?: string; erro?: string }> {
  const l = await exigirLojista();
  try {
    const { perguntarAoFalcao } = await import("@/lib/loja/falcao-ia");
    const resposta = await perguntarAoFalcao({ clientId: l.clientId, ehDono: l.ehDono, nome: l.nome, pergunta: String(pergunta ?? ""), historico: Array.isArray(historico) ? historico.slice(-6) : [], canal: "painel" });
    return { ok: true, resposta };
  } catch (e) {
    console.error("[falcao]", e);
    return { ok: false, erro: "O Falcão não conseguiu responder agora. Tenta de novo em instantes." };
  }
}

/** O nome da loja como aparece no app (ex.: "R2 Multimarcas"). */
export async function salvarNomeNoApp(clientId: string, nome: string) {
  await podeGerenciar();
  await prisma.client.update({ where: { id: clientId }, data: { nomeNoApp: String(nome ?? "").trim().slice(0, 80) || null } });
  revalidatePath(`/relacionamento/clientes/${clientId}`);
  return { ok: true };
}
