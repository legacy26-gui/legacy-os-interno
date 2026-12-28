import "server-only";
import { cache } from "react";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";

// Sessão do APP DA LOJA (Legacy One). Cookie e assinatura separados da equipe: um lojista nunca vira usuário do sistema
// interno, e a equipe não "vaza" pra área da loja pelo cookie dela.
const COOKIE = "legacy_loja";
const DURACAO_MS = 30 * 24 * 3600_000; // 30 dias: o dono abre pelo celular, não dá pra pedir senha toda hora
const chave = () => new TextEncoder().encode(`${process.env.SESSION_SECRET}:loja`);

export interface SessaoDaLoja { lojistaId: string; clientId: string; papel: "dono" | "vendedor"; expiresAt: number; [k: string]: unknown }

export async function criarSessaoDaLoja(l: { id: string; clientId: string; papel: string }) {
  const expiresAt = Date.now() + DURACAO_MS;
  const token = await new SignJWT({ lojistaId: l.id, clientId: l.clientId, papel: l.papel === "dono" ? "dono" : "vendedor", expiresAt })
    .setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("30d").sign(chave());
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires: new Date(expiresAt) });
}

export async function sairDaLoja() {
  (await cookies()).delete(COOKIE);
}

async function lerSessao(): Promise<SessaoDaLoja | null> {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t) return null;
  try {
    const { payload } = await jwtVerify(t, chave(), { algorithms: ["HS256"] });
    const s = payload as unknown as SessaoDaLoja;
    return s.expiresAt > Date.now() ? s : null;
  } catch {
    return null;
  }
}

/** O lojista logado (ou manda pro login). Confere no banco a cada página: desativado sai na hora. */
export const exigirLojista = cache(async () => {
  const s = await lerSessao();
  if (!s) redirect("/loja/entrar");
  const l = await prisma.lojista.findUnique({
    where: { id: s.lojistaId },
    select: { id: true, nome: true, email: true, papel: true, ativo: true, trocarSenha: true, clientId: true, client: { select: { companyName: true, nomeNoApp: true, city: true } } },
  });
  if (!l || !l.ativo) redirect("/loja/entrar");
  return { ...l, ehDono: l.papel === "dono" };
});

export async function lojistaOuNulo() {
  return lerSessao();
}
