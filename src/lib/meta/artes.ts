// Feed + Stories: duas artes do mesmo carro, uma "deitada/quadrada" (feed) e uma mais alta (stories). Puro.
//
// Antes a regra exigia feed QUASE quadrado (< 1,3) e stories BEM em pé (≥ 1,5): arte de feed 4:5 com stories 4:5+ caía no
// carrossel. Agora vale a diferença: com duas artes de formatos claramente diferentes, a mais alta é o stories.

/** `prop` = altura ÷ largura (1 = quadrada, 1,25 = 4:5, 1,78 = 9:16). */
export function parDeArtes<T extends { prop: number }>(fotos: T[]): { feed: T; stories: T } | null {
  if (fotos.length !== 2) return null;
  const [a, b] = [...fotos].sort((x, y) => x.prop - y.prop);
  return b.prop - a.prop >= 0.2 ? { feed: a, stories: b } : null;
}
