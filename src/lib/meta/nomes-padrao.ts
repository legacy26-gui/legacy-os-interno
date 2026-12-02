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

const sem = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const GENERICAS = new Set(["veiculos", "veiculo", "automoveis", "multimarcas", "motors", "auto", "autos", "carros", "ltda", "legacy", "loja", "seminovos", "comercio", "de", "da", "do"]);

/**
 * A página com o nome da loja, entre todas as que o sistema enxerga ("Mega Multimarcas" → "Mega Carros Multimarcas").
 * Conta as palavras do nome da loja que aparecem no nome da página; as que identificam (não "multimarcas", "veículos") valem
 * mais. Devolve a melhor só se ela for clara (nenhuma outra empatada). Pura.
 */
export function paginaPeloNome<T extends { nome: string }>(loja: string, paginas: T[]): T | null {
  const palavras = sem(loja).split(/[^a-z0-9]+/).filter((w) => w.length >= 3 || (w.length === 2 && /\d/.test(w)));
  const fortes = palavras.filter((w) => !GENERICAS.has(w));
  if (fortes.length === 0) return null;
  const nota = (p: T) => {
    const n = sem(p.nome);
    return fortes.filter((w) => n.includes(w)).length * 3 + palavras.filter((w) => GENERICAS.has(w) && n.includes(w)).length;
  };
  const ordenadas = paginas.map((p) => ({ p, n: nota(p) })).filter((x) => x.n >= 3).sort((a, b) => b.n - a.n);
  if (ordenadas.length === 0) return null;
  if (ordenadas[1] && ordenadas[1].n === ordenadas[0].n) return null;
  return ordenadas[0].p;
}
