// De que modelo é o carro, pelo nome — o bastante pra dizer "é parecido" e "é o mesmo modelo".
//
// Lista fechada de propósito: modelo fora dela volta null, e quem chama trata como "não sei". Chutar a categoria
// faria a IA oferecer uma picape no lugar de um hatch, no grupo do dono da loja.

export type Categoria = "hatch" | "sedan" | "suv" | "picape" | "utilitario";

const MODELOS: Record<Categoria, string[]> = {
  hatch: ["onix", "hb20", "argo", "polo", "gol", "up", "mobi", "kwid", "sandero", "ka", "fiesta", "fit", "yaris", "palio", "uno", "fox", "celta", "corsa", "etios", "208", "207", "c3", "punto", "march", "golf", "focus", "cruze sport6", "i30", "agile"],
  sedan: ["onix plus", "hb20s", "cronos", "virtus", "voyage", "prisma", "cobalt", "logan", "versa", "city", "civic", "corolla", "cruze", "jetta", "sentra", "ka sedan", "siena", "grand siena", "yaris sedan", "etios sedan", "fusion", "cerato", "elantra", "linea", "spin sedan", "classic", "polo sedan", "azera", "accord"],
  suv: ["compass", "renegade", "commander", "tracker", "equinox", "trailblazer", "captiva", "t-cross", "nivus", "taos", "tiguan", "creta", "tucson", "ix35", "santa fe", "hr-v", "cr-v", "wr-v", "zr-v", "kicks", "duster", "captur", "ecosport", "bronco sport", "territory", "corolla cross", "rav4", "sw4", "pulse", "fastback", "sportage", "sorento", "2008", "3008", "c4 cactus", "aircross", "asx", "outlander", "pajero", "tiggo", "tiggo 5x", "tiggo 7", "tiggo 8", "haval", "song", "yuan"],
  picape: ["strada", "toro", "saveiro", "montana", "s10", "hilux", "ranger", "amarok", "frontier", "l200", "triton", "oroch", "maverick", "ram", "ram 1500", "ram 2500", "rampage", "f-250", "f-1000", "titano"],
  utilitario: ["fiorino", "kangoo", "partner", "master", "ducato", "sprinter", "doblo", "spin", "hr", "bongo", "kombi", "transit", "daily"],
};

const limpar = (t: string) =>
  ` ${t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;

// O nome mais comprido primeiro: "corolla cross" tem que ganhar de "corolla", e "onix plus" de "onix".
const LISTA = (Object.entries(MODELOS) as [Categoria, string[]][])
  .flatMap(([categoria, nomes]) => nomes.map((nome) => ({ categoria, nome, busca: limpar(nome) })))
  .sort((a, b) => b.busca.length - a.busca.length);

export function lerModelo(titulo: string): { nome: string; categoria: Categoria } | null {
  const t = limpar(titulo);
  const achado = LISTA.find((m) => t.includes(m.busca));
  return achado ? { nome: achado.nome, categoria: achado.categoria } : null;
}
