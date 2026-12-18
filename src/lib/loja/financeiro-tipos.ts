// Categorias do financeiro do app da loja (puro: tela e servidor usam).
export const CATEGORIAS_DO_CARRO = ["Compra", "Funilaria", "Mecânica", "Documentação", "Estética/lavagem", "Pneus", "Comissão", "Transporte", "Outros"];
export const CATEGORIAS_DA_LOJA = ["Aluguel", "Salários", "Marketing", "Água/luz/internet", "Contador", "Impostos", "Sistema", "Outros"];
export const FORMAS_DE_VENDA: Record<string, string> = { avista: "À vista", financiado: "Financiado", troca: "Com troca" };
export const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

export type Comissao = { tipo: "nenhuma" | "valor" | "pct"; valor: number };
export type DespesaFixa = { categoria: string; descricao: string; valorCents: number };

/** A comissão automática de um carro pelo preço (de venda, ou do site enquanto não vendeu). */
export function comissaoDoCarro(c: Comissao, precoCents: number | null | undefined): number {
  if (c.tipo === "valor") return Math.max(0, c.valor);
  if (c.tipo === "pct" && precoCents) return Math.round((precoCents * c.valor) / 10_000);
  return 0;
}

export function despesasFixasDe(json: unknown): DespesaFixa[] {
  if (!Array.isArray(json)) return [];
  return json
    .filter((d) => d && typeof d === "object")
    .map((d) => ({ categoria: CATEGORIAS_DA_LOJA.includes(String(d.categoria)) ? String(d.categoria) : "Outros", descricao: String(d.descricao ?? "").slice(0, 80), valorCents: Math.max(0, Math.round(Number(d.valorCents) || 0)) }))
    .filter((d) => d.valorCents > 0)
    .slice(0, 30);
}
