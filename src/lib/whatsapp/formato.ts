// O jeito padrão das mensagens do robô: cabeçalho, blocos com título em CAIXA ALTA separados por linha, e a dica de
// resposta em itálico no fim de cada bloco. Puro — usado em todos os avisos da equipe.

export const LINHA = "━━━━━━━━━━━━━━━";

/** "sexta, 04/12" (dia de Brasília já calculado em UTC). */
export function diaPorExtenso(dia: Date): string {
  const sem = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"][dia.getUTCDay()];
  return `${sem}, ${String(dia.getUTCDate()).padStart(2, "0")}/${String(dia.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Um bloco: "📋 *TAREFAS* · 3" + linhas + dica. */
export function bloco(emoji: string, titulo: string, linhas: string[], opc: { conta?: string | number; dica?: string } = {}): string {
  const cab = `${emoji} *${titulo.toUpperCase()}*${opc.conta !== undefined && opc.conta !== "" ? `  ·  ${opc.conta}` : ""}`;
  return [cab, ...linhas, ...(opc.dica ? ["", `👉 _${opc.dica}_`] : [])].join("\n");
}

/** Junta cabeçalho e blocos com a linha separadora. */
export function mensagem(cabecalho: string, blocos: (string | null | undefined)[]): string {
  const b = blocos.filter((x): x is string => !!x && x.trim().length > 0);
  return [cabecalho, ...b.map((x) => `${LINHA}\n${x}`)].join("\n\n");
}

/** Separa blocos dentro de um texto de "extras" (cada parte vira um bloco com a linha no meio). */
export const SEPARA_BLOCOS = "\n\u241E\n";
