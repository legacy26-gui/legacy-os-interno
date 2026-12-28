// A fila do vendedor: quem precisa de resposta agora, e por quê. Puro (sem banco), pra regra dar pra conferir.

export interface ClienteNaFila {
  id: string;
  nome: string;
  carro: string | null;
  nota: number | null;
  notaMotivo: string | null;
  /** Sem vendedor, ou caiu pra mim e ainda não assumi. */
  paraAssumir: boolean;
  motivo: "esperando" | "retorno" | "novo";
  /** Desde quando: a mensagem do cliente, a hora do retorno combinado ou a chegada do lead. */
  desde: Date;
}

export interface LeadParaFila {
  id: string;
  nome: string;
  carroInteresse: string | null;
  nota: number | null;
  notaMotivo: string | null;
  etapa: string;
  vendedorId: string | null;
  iaAtiva: boolean;
  proximoContato: Date | null;
  criadoEm: Date;
  /** A última mensagem que não é anotação interna. */
  ultima: { de: string; criadoEm: Date } | null;
}

const ORDEM = { esperando: 0, retorno: 1, novo: 2 } as const;

/**
 * Cada cliente aparece UMA vez, pelo motivo mais forte: esperando resposta > retorno combinado que venceu > novo que ninguém
 * chamou. Olha quem falou por último, e não o "não lida": abrir a conversa e não responder não pode tirar o cliente da fila.
 */
export function filaDoVendedor(leads: LeadParaFila[], eu: string, agora: Date): ClienteNaFila[] {
  return leads
    .flatMap((l): ClienteNaFila[] => {
      // Com a IA atendendo, quem responde é ela. Quando ela passa pro vendedor, a marca sai e o cliente entra aqui.
      if (l.iaAtiva) return [];
      const base = {
        id: l.id, nome: l.nome, carro: l.carroInteresse, nota: l.nota, notaMotivo: l.notaMotivo,
        paraAssumir: !l.vendedorId || (l.vendedorId === eu && l.etapa === "novo"),
      };
      if (l.ultima?.de === "cliente") return [{ ...base, motivo: "esperando", desde: l.ultima.criadoEm }];
      if (l.proximoContato && l.proximoContato <= agora) return [{ ...base, motivo: "retorno", desde: l.proximoContato }];
      if (l.etapa === "novo" && !l.ultima) return [{ ...base, motivo: "novo", desde: l.criadoEm }];
      return [];
    })
    // Dentro do motivo, quem tem mais chance de comprar; empatou, quem espera há mais tempo.
    .sort((a, b) => ORDEM[a.motivo] - ORDEM[b.motivo] || (b.nota ?? -1) - (a.nota ?? -1) || a.desde.getTime() - b.desde.getTime());
}

export function haQuanto(desde: Date, agora: Date): string {
  const min = Math.max(0, Math.floor((agora.getTime() - desde.getTime()) / 60_000));
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  if (min < 48 * 60) return `há ${Math.floor(min / 60)} h`;
  return `há ${Math.floor(min / 1440)} dias`;
}
