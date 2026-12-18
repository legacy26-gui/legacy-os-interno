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
