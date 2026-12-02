// Os padrões de nome da casa (Guilherme, 03/12/2026). Puro: a tela e o servidor usam o mesmo.

/** "[Conj] [SUV]" — o padrão de nome de conjunto da casa. Já no padrão, fica como está. */
export function nomeDeConjunto(carroOuCategoria: string): string {
  const t = carroOuCategoria.trim();
  if (/^\[conj\]/i.test(t)) return t.slice(0, 200);
  return `[Conj] [${t.replace(/^\[|\]$/g, "")}]`.slice(0, 200);
}

/** "[Leads] [Marquetti] [CBO] [09/11]" — o padrão de nome de campanha da casa. */
export function nomeDeCampanha(loja: string, cbo: boolean, data = new Date()): string {
  const dd = data.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" });
  return `[Leads] [${loja.trim()}] [${cbo ? "CBO" : "ABO"}] [${dd}]`;
}
