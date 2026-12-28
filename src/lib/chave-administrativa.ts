import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";

// A chave das ferramentas de conferência (push, Conversions API, diagnóstico).
//
// Vai no CABEÇALHO, nunca no endereço. Endereço fica escrito no histórico do navegador e no registro de
// acesso do servidor, e quem lê o registro passa a ter a chave. Cabeçalho não fica.
//
//   curl -H "Authorization: Bearer <SETUP_SECRET>" https://.../api/push/chaves
//
// Sem SETUP_SECRET configurado, ninguém entra: porta sem chave definida é porta fechada, não aberta.
export function chaveAdministrativaConfere(request: NextRequest): boolean {
  const esperada = process.env.SETUP_SECRET?.trim();
  if (!esperada) return false;

  const cabecalho = request.headers.get("authorization") ?? "";
  if (!cabecalho.startsWith("Bearer ")) return false;

  // Compara o resumo das duas, e não o texto: os resumos têm sempre o mesmo tamanho, e a comparação leva o
  // mesmo tempo acertando ou errando. Com `===`, o tempo de resposta entrega quantas letras já bateram.
  const resumo = (texto: string) => createHash("sha256").update(texto).digest();
  return timingSafeEqual(resumo(cabecalho.slice(7).trim()), resumo(esperada));
}
