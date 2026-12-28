import type * as z from "zod";

// Contrato entre o orquestrador e os adaptadores de cada provedor de IA.
// Trocar de provedor é implementar estas duas funções — nada além disso.

export interface ChamadaIa<S extends z.ZodType> {
  apiKey: string;
  system: string;
  user: string;
  schema: S;
  maxTokens: number;
  /** Troca o modelo só nesta chamada (tarefas simples usam um mais barato). */
  modelo?: string;
  /** Quanto esperar (ms). Sem isto vale o AI_TIMEOUT_MS, pensado pra tarefa pesada. */
  limiteMs?: number;
  /** Troca o esforço de raciocínio só nesta chamada. */
  esforco?: "minimal" | "low" | "medium" | "high";
}

export interface RespostaBruta<T> {
  dados: T;
  bruto: string;
  model: string;
  /** Tokens gastos nesta chamada, quando o provedor diz. */
  uso?: { entrada: number; cacheados: number; saida: number; raciocinio: number };
}

// Resposta que não obedeceu ao formato pedido (JSON torto, recusa, corte por
// tamanho). Vale a pena repetir quando acontece.
export class RespostaIaInvalida extends Error {
  constructor(
    message: string,
    readonly bruto: string
  ) {
    super(message);
    this.name = "RespostaIaInvalida";
  }
}
