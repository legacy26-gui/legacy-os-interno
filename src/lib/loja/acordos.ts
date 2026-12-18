// Acordos da loja com cada banco (Legacy One): até quanto de retorno o banco paga, bônus fixo por contrato e pontos.
// Puro (tela e servidor usam).
export const BANCOS_DA_SIMULACAO = ["Banco Safra", "Banco BV", "Banco Santander", "Banco Itaú", "Bradesco", "Banco Pan", "C6 Bank", "Omni", "Daycoval"];
export const RETORNO_MAXIMO = 6;
export type Acordo = { retornoMaxPct: number; bonusCents: number; pontos: number; obs: string };
export const ACORDO_PADRAO: Acordo = { retornoMaxPct: RETORNO_MAXIMO, bonusCents: 0, pontos: 0, obs: "" };

export function acordosDe(json: unknown): Record<string, Acordo> {
  const o = json && typeof json === "object" ? (json as Record<string, Partial<Acordo>>) : {};
  return Object.fromEntries(BANCOS_DA_SIMULACAO.map((b) => {
    const a = o[b] ?? {};
    const n = (v: unknown, max: number) => Math.min(max, Math.max(0, Number(v) || 0));
    return [b, { retornoMaxPct: a.retornoMaxPct === undefined ? RETORNO_MAXIMO : n(a.retornoMaxPct, RETORNO_MAXIMO), bonusCents: Math.round(n(a.bonusCents, 10_000_000)), pontos: Math.round(n(a.pontos, 1_000_000)), obs: String(a.obs ?? "").slice(0, 200) }];
  }));
}
