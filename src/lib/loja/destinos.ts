// Os canais do Integrador (Legacy One).
export const DESTINOS: { id: string; nome: string; grupo: string; cor: string }[] = [
  { id: "instagram", nome: "Instagram", grupo: "Redes sociais", cor: "from-pink-500 to-orange-400" },
  { id: "facebook", nome: "Facebook", grupo: "Redes sociais", cor: "from-blue-600 to-blue-500" },
  { id: "trafego", nome: "Tráfego pago (Meta Ads)", grupo: "Redes sociais", cor: "from-yellow-400 to-yellow-500" },
  { id: "site", nome: "Site da loja", grupo: "Site", cor: "from-zinc-800 to-zinc-600" },
  { id: "webmotors", nome: "Webmotors", grupo: "Portais", cor: "from-red-600 to-red-500" },
  { id: "olx", nome: "OLX", grupo: "Portais", cor: "from-purple-600 to-orange-400" },
  { id: "mobiauto", nome: "Mobiauto", grupo: "Portais", cor: "from-sky-600 to-sky-400" },
  { id: "socarrao", nome: "SóCarrão", grupo: "Portais", cor: "from-orange-600 to-orange-400" },
  { id: "napista", nome: "NaPista", grupo: "Portais", cor: "from-emerald-600 to-emerald-400" },
  { id: "icarros", nome: "iCarros", grupo: "Portais", cor: "from-indigo-600 to-indigo-400" },
];

export const IDS_DOS_DESTINOS = DESTINOS.map((d) => d.id);
