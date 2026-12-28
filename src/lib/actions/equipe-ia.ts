"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireModuleAccess } from "@/lib/dal";
import { aprovar, recusar } from "@/lib/equipe-ia/decidir";
import { ehAgente } from "@/lib/equipe-ia/gente";
import { ensinar, guardarTexto } from "@/lib/equipe-ia/guarda";

// Os botões da aba Equipe de IA. Tudo é só do dono, conferido aqui e não só na tela.

async function dono() {
  const user = await requireModuleAccess("gestao-contas");
  if (user.role !== "ADMIN") redirect("/hoje?erro=acesso-negado");
  return user;
}

export async function aprovarRecado(numero: number): Promise<{ ok: boolean; texto: string }> {
  const user = await dono();
  const r = await aprovar(Number(numero), user, "sistema");
  revalidatePath("/ia");
  return r;
}

export async function recusarRecado(numero: number, motivo: string): Promise<{ ok: boolean; texto: string }> {
  await dono();
  const r = await recusar(Number(numero), String(motivo));
  revalidatePath("/ia");
  return r;
}

export async function ensinarEquipe(form: FormData) {
  await dono();
  const para = String(form.get("para"));
  const texto = String(form.get("texto") ?? "").trim();
  if (texto) await ensinar(ehAgente(para) ? para : "todos", texto);
  revalidatePath("/ia");
}

export async function esquecerRegra(form: FormData) {
  await dono();
  await prisma.equipeIaRegra.deleteMany({ where: { id: String(form.get("id")) } });
  revalidatePath("/ia");
}

export async function salvarManual(form: FormData) {
  await dono();
  const texto = String(form.get("texto") ?? "").trim();
  if (texto) await guardarTexto("manual", texto.slice(0, 12_000));
  revalidatePath("/ia");
}

export async function mudarAvisos(form: FormData) {
  await dono();
  await guardarTexto("avisos", form.get("ligar") === "sim" ? "ligado" : "desligado");
  revalidatePath("/ia");
}
