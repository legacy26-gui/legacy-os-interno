import "server-only";

// SIMULAÇÃO DE FINANCIAMENTO — modo TESTE. Enquanto a plataforma de crédito (Credere) não está ligada, o resultado é
// SIMULADO, mas realista e sempre igual pro mesmo CPF (dá pra testar e repetir): os bancos estão na ordem do Guilherme, do
// melhor pro pior, com taxa de 1,5% a 2,3% ao mês; os melhores são mais exigentes (aprovam menos gente), os piores aprovam
// mais com taxa maior; alguns recusam, outros aprovam valor menor ou pedem entrada maior. Quando a Credere entrar, só esta
// função troca — a tela e o registro (cobrança) continuam iguais.

export const BANCOS = ["Banco Safra", "Banco BV", "Banco Santander", "Banco Itaú", "Bradesco", "Banco Pan", "C6 Bank", "Omni", "Daycoval"] as const;
export const PRAZOS = [24, 36, 48, 60] as const;
export const CUSTO_POR_SIMULACAO_CENTS = 100;

export interface ResultadoDoBanco {
  banco: string;
  status: "aprovado" | "parcial" | "recusado";
  taxaMes: number;
  prazo: number;
  financiadoCents: number;
  parcelaCents: number | null;
  entradaMinimaCents: number | null;
  motivo: string | null;
  /** Retorno que a loja escolheu (já embutido na parcela) e o que ela ganha neste banco. */
  retornoPct?: number;
  retornoCents?: number;
  bonusCents?: number;
  pontos?: number;
}

/** Hash simples e estável do CPF (0–99): o "score" de teste. */
function score(cpf: string): number {
  let h = 7;
  for (const ch of cpf.replace(/\D/g, "")) h = (h * 31 + Number(ch)) % 9973;
  return h % 100;
}

/** Parcela pela tabela Price. */
export function parcela(financiadoCents: number, taxaMes: number, prazo: number): number {
  const i = taxaMes / 100;
  return Math.round((financiadoCents * i) / (1 - Math.pow(1 + i, -prazo)));
}

/** A taxa mensal que faz a parcela P pagar o valor F em n meses (pra mostrar a taxa final com o retorno embutido). */
function taxaDaParcela(F: number, P: number, n: number): number {
  let lo = 0.0001, hi = 20;
  for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (parcela(F, m, n) > P) hi = m; else lo = m; }
  return Math.round(((lo + hi) / 2) * 100) / 100;
}

/** Embute o retorno da loja: o banco paga R% do financiado pra loja e isso entra na parcela do cliente. */
export function comRetorno(r: ResultadoDoBanco, retornoPct: number, acordo?: { retornoMaxPct: number; bonusCents: number; pontos: number }): ResultadoDoBanco {
  if (r.status === "recusado" || !r.financiadoCents || !r.parcelaCents) return { ...r, retornoPct: 0, retornoCents: 0, bonusCents: 0, pontos: 0 };
  const R = Math.max(0, Math.min(retornoPct, acordo?.retornoMaxPct ?? 6));
  const P = parcela(Math.round(r.financiadoCents * (1 + R / 100)), r.taxaMes, r.prazo);
  return { ...r, parcelaCents: P, taxaMes: R ? taxaDaParcela(r.financiadoCents, P, r.prazo) : r.taxaMes, retornoPct: R, retornoCents: Math.round((r.financiadoCents * R) / 100), bonusCents: acordo?.bonusCents ?? 0, pontos: acordo?.pontos ?? 0 };
}

export function simularTeste(p: { cpf: string; valorCents: number; entradaCents: number; prazo: number }): ResultadoDoBanco[] {
  const s = score(p.cpf);
  const financiado = Math.max(0, p.valorCents - p.entradaCents);
  const entradaPct = p.valorCents ? p.entradaCents / p.valorCents : 0;
  return BANCOS.map((banco, i) => {
    // Taxa base pela posição (1,5% … 2,3%), com um ajuste pequeno pelo perfil e pela entrada.
    const taxa = Math.round((1.5 + i * 0.1 + (s < 40 ? 0.12 : s > 80 ? -0.05 : 0) + (entradaPct < 0.2 ? 0.08 : 0)) * 100) / 100;
    const corte = 72 - i * 8; // Safra exige 72, Daycoval aceita a partir de 8
    const recusaPolitica = (s + i * 13) % 9 === 0; // um ou outro banco recusa "por política" mesmo com score bom
    const base = { banco, taxaMes: taxa, prazo: p.prazo };
    if (recusaPolitica || s < corte - 12) {
      return { ...base, status: "recusado" as const, financiadoCents: 0, parcelaCents: null, entradaMinimaCents: null, motivo: recusaPolitica ? "Recusado por política interna do banco" : "Perfil de crédito abaixo do exigido" };
    }
    if (s < corte) {
      // Aprova, mas com entrada maior (financia menos).
      const maxFin = Math.round(financiado * (0.6 + (s - (corte - 12)) / 40));
      const prazo = Math.min(p.prazo, i < 3 ? 48 : 60);
      return { ...base, prazo, status: "parcial" as const, financiadoCents: maxFin, parcelaCents: parcela(maxFin, taxa, prazo), entradaMinimaCents: p.valorCents - maxFin, motivo: `Aprova até ${Math.round((maxFin / Math.max(1, financiado)) * 100)}% do valor pedido${prazo < p.prazo ? ` e no máximo ${prazo}x` : ""}` };
    }
    return { ...base, status: "aprovado" as const, financiadoCents: financiado, parcelaCents: parcela(financiado, taxa, p.prazo), entradaMinimaCents: null, motivo: null };
  });
}
