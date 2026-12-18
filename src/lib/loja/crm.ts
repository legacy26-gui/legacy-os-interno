// CRM do app da loja (Legacy One) — as etapas do funil e as origens dos leads. Puro (tela e servidor usam).

export const ETAPAS = [
  { id: "novo", nome: "Novo lead", cor: "bg-sky-500" },
  { id: "atendimento", nome: "Em atendimento", cor: "bg-violet-500" },
  { id: "visita", nome: "Visita agendada", cor: "bg-amber-500" },
  { id: "proposta", nome: "Proposta / simulação", cor: "bg-yellow-400" },
  { id: "vendido", nome: "Vendido", cor: "bg-emerald-500" },
  { id: "perdido", nome: "Perdido", cor: "bg-zinc-400" },
] as const;
export type EtapaId = (typeof ETAPAS)[number]["id"];
export const ehEtapa = (e: string): e is EtapaId => ETAPAS.some((x) => x.id === e);

export const ORIGENS: Record<string, string> = {
  whatsapp: "WhatsApp", instagram: "Instagram", facebook: "Facebook", trafego: "Anúncio (tráfego)", webmotors: "Webmotors", olx: "OLX",
  mobiauto: "Mobiauto", socarrao: "SóCarrão", napista: "NaPista", icarros: "iCarros", site: "Site", loja: "Na loja", indicacao: "Indicação",
};

export const MOTIVOS_DE_PERDA = ["Comprou em outra loja", "Sem crédito aprovado", "Preço", "Desistiu", "Não respondeu mais", "Procurava outro carro"];

// ── Funil personalizado ──────────────────────────────────────────────────────
// A loja pode renomear, trocar a cor, reordenar e criar etapas. "novo", "vendido" e "perdido" sempre existem (o sistema
// depende delas: lead novo entra em "novo", venda e perda contam nos números) — dá pra renomear, não apagar.
export type Etapa = { id: string; nome: string; cor: string };
export const ETAPAS_FIXAS = ["novo", "vendido", "perdido"];
export const CORES_DE_ETAPA = ["bg-sky-500", "bg-violet-500", "bg-amber-500", "bg-yellow-400", "bg-orange-500", "bg-pink-500", "bg-teal-500", "bg-emerald-500", "bg-zinc-400", "bg-red-500"];

export function etapasDe(json: unknown): Etapa[] {
  const base: Etapa[] = ETAPAS.map((e) => ({ ...e }));
  if (!Array.isArray(json)) return base;
  const lista = json
    .filter((e): e is Etapa => !!e && typeof e.id === "string" && typeof e.nome === "string" && /^[a-z0-9_]{2,30}$/.test(e.id))
    .map((e) => ({ id: e.id, nome: e.nome.trim().slice(0, 40) || e.id, cor: CORES_DE_ETAPA.includes(e.cor) ? e.cor : "bg-zinc-400" }));
  const ids = new Set(lista.map((e) => e.id));
  if (!ids.has("novo")) lista.unshift(base[0]);
  for (const f of ["vendido", "perdido"]) if (!ids.has(f)) lista.push(base.find((e) => e.id === f)!);
  // vendido e perdido sempre no fim.
  return [...lista.filter((e) => e.id !== "vendido" && e.id !== "perdido"), lista.find((e) => e.id === "vendido")!, lista.find((e) => e.id === "perdido")!];
}
