"use client";

import { useMemo, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, ExternalLink, ImagePlus, Loader2, MapPin, MessageCircle, Search, Sparkles, Trash2, TriangleAlert, Video } from "lucide-react";
import { acessoDoSistemaNaMeta, criarAnuncioNovo, paginaPorId, salvarConfigDaLoja, subirFotoDaLoja } from "@/lib/actions/anuncio-pelo-molde";
import { listarNumeros, listarPaginas } from "@/lib/actions/campanha-do-zero";
import { procurarLocais } from "@/lib/actions/publico-do-conjunto";
import { gerarLegenda } from "@/lib/actions/rascunho";
import { quadroDoVideo, subirVideoPelaTela } from "@/lib/video-no-navegador";
import { nomeDeCampanha, nomeDeConjunto, paginaPeloNome } from "@/lib/meta/nomes-padrao";
import { parDeArtes } from "@/lib/meta/artes";

// Passo a passo do anúncio novo pelo molde da agência: Loja (uma vez) → Carro → Fotos/vídeo → Cidade → Legenda → Conferir.
// A prévia do lado mostra o anúncio como ele vai aparecer no feed.

export interface Config {
  contaId: string;
  contaMeta: string | null;
  paginaId: string;
  paginaNome: string | null;
  whatsapp: string | null;
  cidade: { chave: string; nome: string } | null;
  raioKm: number | null;
}
interface Carro { id: string; titulo: string; ano: number | null; km: number | null; cor: string | null; precoCents: number | null; foto: string | null }
interface Midia { url: string; hash: string | null; erro?: string; nome: string; /** altura ÷ largura: 1 = quadrada, ~1,78 = 9:16. */ prop: number }

const RAIOS = [17, 25, 30, 40, 50, 65, 80];
const reais = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const campo = "w-full px-3 py-2.5 rounded-lg border border-border bg-background text-sm";
const PASSOS = ["Loja", "Onde", "Carro", "Fotos", "Cidade", "Legenda", "Conferir"] as const;
const NOVO = "__novo";
const NOVA = "__nova";
const POR_CARRO = "__porcarro";
const reaisEmCentavos = (v: string) => Math.round(Number(v.replace(/\./g, "").replace(",", ".")) * 100);

export function Assistente(props: {
  clientId: string;
  loja: string;
  contas: { id: string; nome: string }[];
  config: Config | null;
  molde: { objetivo: string; orcamentoCents: number; idadeMin: number; idadeMax: number; genero: string; raioKm: number };
  estoque: Carro[];
  carroInicial: string | null;
  campanhas: { id: string; nome: string; ativa: boolean; cboCents?: number | null }[];
  conjuntos: { id: string; campanhaId: string | null; nome: string; ativo: boolean; orcamentoCents: number | null }[];
  campanhaDaLoja: string | null;
}) {
  const { clientId, molde } = props;
  const [config, setConfig] = useState<Config | null>(props.config);
  const [passo, setPasso] = useState(props.config ? 1 : 0);
  // Onde: campanha (existente, ou a "Legacy — Carros" que nasce sozinha) e conjunto (existente, ou NOVO pelo molde).
  const [campanhaId, setCampanhaId] = useState(
    props.campanhas.find((c) => c.ativa)?.id ?? (props.campanhaDaLoja && props.campanhas.some((c) => c.id === props.campanhaDaLoja) ? props.campanhaDaLoja : props.campanhas[0]?.id ?? NOVO),
  );
  // Ativos primeiro: escolher campanha/conjunto pausado por engano é o erro que esta tela tem que evitar.
  // Campanha criada aqui nesta sessão: entra na lista pra o próximo carro ir pra ela (e não criar outra).
  const [criadas, setCriadas] = useState<{ id: string; nome: string; ativa: boolean; cboCents?: number | null }[]>([]);
  const campanhasOrdenadas = [...criadas, ...props.campanhas].sort((a, b) => Number(b.ativa) - Number(a.ativa));
  // Conjunto novo: o que mudar do molde só neste carro.
  const [verba, setVerba] = useState(String(molde.orcamentoCents / 100).replace(".", ","));
  const [idadeMin, setIdadeMin] = useState(molde.idadeMin);
  const [idadeMax, setIdadeMax] = useState(molde.idadeMax);
  const [genero, setGenero] = useState(molde.genero);
  const [nomeConjunto, setNomeConjunto] = useState("");
  const [adsetFalhoUm, setAdsetFalhoUm] = useState<string | null>(null);
  const [adsetId, setAdsetId] = useState(NOVO);
  const [nomeCampanha, setNomeCampanha] = useState("");
  // Orçamento da campanha nova: no conjunto (cada um com a sua verba) ou na campanha (CBO, a Meta divide).
  const [orcNaCampanha, setOrcNaCampanha] = useState(false);
  const [verbaCampanha, setVerbaCampanha] = useState("50");
  const [objetivo, setObjetivo] = useState<"leads" | "engajamento">(molde.objetivo === "engajamento" ? "engajamento" : "leads");
  const conjuntosDaCampanha = props.conjuntos.filter((c) => c.campanhaId === campanhaId).sort((a, b) => Number(b.ativo) - Number(a.ativo));
  const conjuntoExistente = adsetId !== NOVO ? props.conjuntos.find((c) => c.id === adsetId) ?? null : null;
  const campanhaEscolhida = [...criadas, ...props.campanhas].find((c) => c.id === campanhaId) as { id: string; nome: string; ativa: boolean; cboCents?: number | null } | undefined ?? null;
  // Verba na campanha: os conjuntos não têm verba própria.
  const cbo = campanhaId === NOVA ? orcNaCampanha : !!campanhaEscolhida?.cboCents;

  // Carro
  const inicial = props.estoque.find((c) => c.id === props.carroInicial) ?? null;
  const [carroId, setCarroId] = useState(inicial?.id ?? "");
  const [nome, setNome] = useState(inicial?.titulo ?? "");
  const [dados, setDados] = useState(inicial ? descrever(inicial) : "");
  const [filtro, setFiltro] = useState("");
  // Mídia
  const [fotos, setFotos] = useState<Midia[]>([]);
  const [video, setVideo] = useState<{ videoId: string; capaHash: string | null; url: string; nome: string } | null>(null);
  const [subindo, setSubindo] = useState<string | null>(null);
  const entrada = useRef<HTMLInputElement>(null);
  const entradaVideo = useRef<HTMLInputElement>(null);
  // Cidade
  const [cidade, setCidade] = useState(props.config?.cidade ?? null);
  const [raio, setRaio] = useState(props.config?.raioKm ?? molde.raioKm);
  // Legenda
  const [legenda, setLegenda] = useState("");
  const [gerando, setGerando] = useState(false);
  const [erroLegenda, setErroLegenda] = useState<string | null>(null);
  // Fim
  const [criando, setCriando] = useState(false);
  const [resultado, setResultado] = useState<{ ok: boolean; erro?: string; link?: string; avisos?: string[] } | null>(null);

  // ── Vários carros de uma vez: cada um com o seu conjunto, na mesma campanha ──
  const [varios, setVarios] = useState(false);
  const [lote, setLote] = useState<CarroDoLote[]>([]);
  const [gerandoLote, setGerandoLote] = useState(false);
  // Os conjuntos do lote (SUV, Sedan, Hatch…): cada carro escolhe o seu. Vazio = um conjunto por carro.
  const [grupos, setGrupos] = useState<GrupoDoLote[]>([]);
  const novoGrupo = (nome = ""): GrupoDoLote => ({ chave: Math.random().toString(36).slice(2), nome: nome ? nomeDeConjunto(nome) : "", verba: String(molde.orcamentoCents / 100).replace(".", ","), idadeMin: molde.idadeMin, idadeMax: molde.idadeMax, genero: molde.genero });
  const mudarGrupo = (chave: string, m: Partial<GrupoDoLote>) => setGrupos((l) => l.map((g) => (g.chave === chave ? { ...g, ...m } : g)));
  const mudarCarro = (id: string, m: Partial<CarroDoLote> | ((c: CarroDoLote) => Partial<CarroDoLote>)) =>
    setLote((l) => l.map((c) => (c.id === id ? { ...c, ...(typeof m === "function" ? m(c) : m) } : c)));
  const novoCarro = (nome = "", dados = ""): CarroDoLote => ({ id: Math.random().toString(36).slice(2), nome, dados, fotos: [], legenda: "", estado: "pendente", grupo: POR_CARRO });
  async function fotosDoCarro(id: string, lista: FileList | null) {
    if (!lista) return;
    for (const arquivo of Array.from(lista).slice(0, 10)) {
      const url = URL.createObjectURL(arquivo);
      const prop = await proporcao(url);
      mudarCarro(id, (c) => ({ fotos: [...c.fotos, { url, hash: null, nome: arquivo.name, prop }] }));
      const fd = new FormData();
      fd.set("clientId", clientId);
      fd.set("foto", arquivo);
      const r = await subirComPrazo(fd);
      mudarCarro(id, (c) => ({ fotos: c.fotos.map((x) => (x.url === url ? { ...x, hash: r.hash ?? null, erro: r.ok ? undefined : r.erro } : x)) }));
    }
  }
  // ── Banco de fotos: sobe tudo de uma vez e depois diz pra qual carro vai cada uma ──
  const [banco, setBanco] = useState<Midia[]>([]);
  async function subirNoBanco(lista: FileList | null) {
    if (!lista) return;
    for (const arquivo of Array.from(lista).slice(0, 60)) {
      const url = URL.createObjectURL(arquivo);
      const prop = await proporcao(url);
      setBanco((b) => [...b, { url, hash: null, nome: arquivo.name, prop }]);
      const fd = new FormData();
      fd.set("clientId", clientId);
      fd.set("foto", arquivo);
      const r = await subirComPrazo(fd);
      setBanco((b) => b.map((x) => (x.url === url ? { ...x, hash: r.hash ?? null, erro: r.ok ? undefined : r.erro } : x)));
    }
  }
  function mandarPraCarro(f: Midia, carroId: string) {
    setBanco((b) => b.filter((x) => x.url !== f.url));
    mudarCarro(carroId, (c) => ({ fotos: [...c.fotos, f] }));
  }
  /** Pelo nome do arquivo: "s10 feed.jpg" vai pro carro "S10"; o que não casar com nenhum fica no banco. */
  function encaixarPeloNome() {
    for (const f of banco) {
      const raiz = raizDoArquivo(f.nome);
      if (!raiz) continue;
      const alvo = lote.find((c) => {
        const n = achatarTexto(c.nome);
        return n && (n.includes(raiz) || raiz.includes(n));
      });
      if (alvo) mandarPraCarro(f, alvo.id);
    }
  }
  /** Um carro por grupo de arquivos com o mesmo nome ("s10 feed" + "s10 stories" → carro "S10"). */
  function montarCarrosPelosArquivos() {
    const grupos = new Map<string, Midia[]>();
    for (const f of banco) {
      const raiz = raizDoArquivo(f.nome) || f.nome;
      grupos.set(raiz, [...(grupos.get(raiz) ?? []), f]);
    }
    const novos: CarroDoLote[] = [];
    for (const [raiz, fotosDoGrupo] of grupos) {
      const existente = lote.find((c) => achatarTexto(c.nome) === raiz);
      if (existente) {
        mudarCarro(existente.id, (c) => ({ fotos: [...c.fotos, ...fotosDoGrupo] }));
        continue;
      }
      novos.push({ ...novoCarro(raiz.replace(/\b\w/g, (l) => l.toUpperCase())), fotos: fotosDoGrupo });
    }
    // Carro vazio (sem nome nem foto) sai: ele só estava esperando as fotos.
    setLote((l) => [...l.filter((c) => c.nome.trim() || c.fotos.length), ...novos]);
    setBanco([]);
  }

  /**
   * Fotos de VÁRIOS carros caíram num carro só (ex.: as 6 artes da Hilux): separa em um anúncio por par feed + stories (ou por
   * foto, se não tiver par), todos no MESMO conjunto. Se o carro tinha conjunto próprio, nasce um conjunto com o nome dele.
   */
  function separarEmAnuncios(c: CarroDoLote) {
    const prontas = c.fotos.filter((f) => f.hash);
    const feeds = prontas.filter((f) => f.prop < 1.3);
    const stories = prontas.filter((f) => f.prop >= 1.5);
    const outras = prontas.filter((f) => f.prop >= 1.3 && f.prop < 1.5);
    const grupos: Midia[][] = [];
    for (let i = 0; i < Math.max(feeds.length, stories.length); i++) grupos.push([feeds[i], stories[i]].filter(Boolean) as Midia[]);
    for (const o of outras) grupos.push([o]);
    let grupo = c.grupo;
    if (grupo === POR_CARRO) {
      const g = novoGrupo(c.nome || "Conjunto");
      setGrupos((l) => [...l, g]);
      grupo = g.chave;
    }
    const novos = grupos.map((fotos, i) => ({ ...novoCarro(`${c.nome || "Carro"} ${i + 1}`, c.dados), fotos, grupo }));
    setLote((l) => l.flatMap((x) => (x.id === c.id ? novos : [x])));
  }

  async function legendasDoLote() {
    setGerandoLote(true);
    for (const c of lote) {
      if (c.legenda.trim().length >= 10) continue;
      const r = await gerarLegenda(clientId, `${c.nome}. ${c.dados}`.trim(), "");
      if (r.ok && r.legenda) mudarCarro(c.id, { legenda: r.legenda });
    }
    setGerandoLote(false);
  }
  async function criarLote() {
    setCriando(true);
    let campanhaDoLote: string | null = campanhaId !== NOVO && campanhaId !== NOVA ? campanhaId : null;
    let primeira = campanhaId === NOVA;
    // Conjunto já criado neste lote (chave do grupo → id na Meta): os outros carros do grupo entram nele.
    const criadosNoLote = new Map<string, string>(grupos.filter((g) => g.adsetId).map((g) => [g.chave, g.adsetId as string]));
    for (const c of lote) {
      if (c.estado === "ok") continue;
      mudarCarro(c.id, { estado: "criando", msg: undefined });
      const a = artesDe(c.fotos, c.duasComo, c.trocar);
      const r = await criarAnuncioNovo({
        clientId,
        carro: c.nome,
        titulo: c.titulo?.trim() || null,
        legenda: c.legenda,
        hashes: a.feedEStories ? [] : a.prontas.map((f) => f.hash as string),
        posicionamento: a.feedEStories ? { feed: a.feed!.hash as string, stories: a.stories!.hash as string } : null,
        ajustes: destino(c).ajustes,
        video: null,
        cidade,
        raioKm: raio,
        campanhaId: primeira ? null : campanhaDoLote,
        campanhaNova: primeira ? { nome: nomeCampanha.trim(), objetivo, orcamentoCampanhaCents: orcNaCampanha ? reaisEmCentavos(verbaCampanha) : null } : null,
        adsetId: destino(c).adsetId,
      });
      if (r.ok) {
        mudarCarro(c.id, { estado: "ok", link: r.link, msg: r.avisos.join(" ") || undefined });
        if (grupos.some((g) => g.chave === c.grupo) && !criadosNoLote.has(c.grupo)) {
          criadosNoLote.set(c.grupo, r.adsetId);
          mudarGrupo(c.grupo, { adsetId: r.adsetId });
        }
        if (r.campanhaCriada) {
          campanhaDoLote = r.campanhaCriada.id;
          primeira = false;
          const nova = { id: r.campanhaCriada.id, nome: r.campanhaCriada.nome, ativa: false, cboCents: orcNaCampanha ? reaisEmCentavos(verbaCampanha) : null };
          setCriadas((l) => [nova, ...l]);
          setCampanhaId(nova.id);
        }
      } else {
        const criadoNaFalha = (r as { adsetCriado?: string | null }).adsetCriado ?? null;
        mudarCarro(c.id, { estado: "erro", msg: r.erro, adsetFalho: criadoNaFalha ?? c.adsetFalho });
        if (criadoNaFalha && grupos.some((g) => g.chave === c.grupo) && !criadosNoLote.has(c.grupo)) {
          criadosNoLote.set(c.grupo, criadoNaFalha);
          mudarGrupo(c.grupo, { adsetId: criadoNaFalha });
        }
        // A campanha nova não saiu: os outros carros também não teriam onde entrar.
        if (primeira) break;
      }
    }
    setCriando(false);

    // Pra onde vai cada carro: conjunto que já existe, conjunto do lote (criado no 1º carro dele) ou um próprio.
    function destino(c: CarroDoLote) {
      if (conjuntoExistente) return { adsetId: conjuntoExistente.id, ajustes: null };
      if (c.adsetFalho) return { adsetId: c.adsetFalho, ajustes: null };
      if (c.grupo.startsWith("existe:")) return { adsetId: c.grupo.slice(7), ajustes: null };
      const g = grupos.find((x) => x.chave === c.grupo);
      if (g) {
        const ja = criadosNoLote.get(g.chave);
        if (ja) return { adsetId: ja, ajustes: null };
        return { adsetId: null, ajustes: { orcamentoCents: reaisEmCentavos(g.verba), idadeMin: g.idadeMin, idadeMax: g.idadeMax, genero: g.genero, nomeConjunto: g.nome.trim() || null } };
      }
      return { adsetId: null, ajustes: { orcamentoCents: reaisEmCentavos(verba), idadeMin, idadeMax, genero, nomeConjunto: null } };
    }
  }
  // Por que o "Continuar" não libera, dito em palavras (antes o botão só ficava apagado).
  const faltaNoLote = (() => {
    if (lote.length === 0) return "Adicione pelo menos um carro.";
    const semNome = lote.map((c, i) => (c.nome.trim().length < 2 ? i + 1 : 0)).filter(Boolean);
    const semFoto = lote.map((c, i) => (artesDe(c.fotos).prontas.length === 0 ? i + 1 : 0)).filter(Boolean);
    const subindo = lote.some((c) => c.fotos.some((f) => !f.hash && !f.erro));
    if (semNome.length) return `Falta o nome do carro ${semNome.join(", ")}.`;
    if (semFoto.length) return `Falta foto no carro ${semFoto.join(", ")} — ponha a foto, mande pelo banco de fotos, ou tire o carro (lixeira).`;
    if (subindo) return "Esperando as fotos terminarem de subir…";
    return null;
  })();
  const loteOk = lote.length > 0 && lote.every((c) => c.nome.trim().length >= 2 && artesDe(c.fotos).prontas.length > 0 && c.fotos.every((f) => f.hash || f.erro));
  const loteComLegenda = lote.length > 0 && lote.every((c) => c.legenda.trim().length >= 10);
  const loteFeito = lote.length > 0 && lote.every((c) => c.estado === "ok");

  const prontas = fotos.filter((f) => f.hash);
  // Duas artes, uma quadrada (feed) e uma em pé (stories): o sistema encaixa cada uma no seu lugar, num anúncio só.
  // Duas fotos: feed + stories (automático pelo formato, ou escolhido na mão) ou carrossel; "trocar" inverte qual é qual.
  const [duasComo, setDuasComo] = useState<"auto" | "posicao" | "carrossel">("auto");
  const [trocado, setTrocado] = useState(false);
  const par = parDeArtes(prontas);
  const feedEStories = prontas.length === 2 && (duasComo === "posicao" || (duasComo === "auto" && !!par));
  const [p0, p1] = par ? [par.feed, par.stories] : [prontas[0], prontas[1]];
  const arteFeed = feedEStories ? (trocado ? p1 : p0) : null;
  const arteStories = feedEStories ? (trocado ? p0 : p1) : null;
  const temMidia = prontas.length > 0 || !!video;
  const podeAvancar = [
    !!config,
    campanhaId !== NOVA || nomeCampanha.trim().length >= 3,
    varios ? loteOk : nome.trim().length >= 2,
    varios ? true : temMidia && !subindo,
    !!cidade || !!conjuntoExistente,
    varios ? loteComLegenda : legenda.trim().length >= 10,
    true,
  ][passo];

  async function adicionarFotos(lista: FileList | null) {
    if (!lista || !config) return;
    for (const arquivo of Array.from(lista).slice(0, 10 - fotos.length)) {
      const url = URL.createObjectURL(arquivo);
      const prop = await proporcao(url);
      setFotos((f) => [...f, { url, hash: null, nome: arquivo.name, prop }]);
      setSubindo(arquivo.name);
      const fd = new FormData();
      fd.set("clientId", clientId);
      fd.set("foto", arquivo);
      const r = await subirComPrazo(fd);
      setFotos((f) => f.map((x) => (x.url === url ? { ...x, hash: r.hash ?? null, erro: r.ok ? undefined : r.erro } : x)));
    }
    setSubindo(null);
    setVideo(null);
  }

  async function escolherVideo(arquivo: File | undefined) {
    if (!arquivo || !config?.contaMeta) return;
    setSubindo(`vídeo 0%`);
    const r = await subirVideoPelaTela({ clientId, contaMeta: config.contaMeta, arquivo, progresso: (p) => setSubindo(`vídeo ${p}%`) });
    setSubindo(null);
    if (!r.ok) {
      alert(r.erro);
      return;
    }
    const capa = await quadroDoVideo(arquivo).catch(() => null);
    let capaHash = r.video.capaHash;
    if (!capaHash && capa) {
      const fd = new FormData();
      fd.set("clientId", clientId);
      fd.set("foto", new File([capa], "capa.jpg", { type: "image/jpeg" }));
      capaHash = (await subirFotoDaLoja(fd)).hash ?? null;
    }
    setVideo({ videoId: r.video.videoId, capaHash, url: URL.createObjectURL(arquivo), nome: arquivo.name });
    setFotos([]);
  }

  async function escreverLegenda() {
    setGerando(true);
    setErroLegenda(null);
    const r = await gerarLegenda(clientId, `${nome}. ${dados}`.trim(), "");
    setGerando(false);
    if (r.ok && r.legenda) setLegenda(r.legenda);
    else setErroLegenda(r.erro ?? "A IA não respondeu. Escreva a legenda.");
  }

  async function criar() {
    setCriando(true);
    setResultado(null);
    const r = await criarAnuncioNovo({
      clientId,
      carro: nome,
      legenda,
      hashes: feedEStories ? [] : prontas.map((f) => f.hash as string),
      posicionamento: feedEStories ? { feed: arteFeed!.hash as string, stories: arteStories!.hash as string } : null,
      ajustes: conjuntoExistente ? null : { orcamentoCents: Math.round(Number(verba.replace(/\./g, "").replace(",", ".")) * 100), idadeMin, idadeMax, genero, nomeConjunto: nomeConjunto.trim() || null },
      video: video ? { videoId: video.videoId, capaHash: video.capaHash } : null,
      cidade,
      raioKm: raio,
      campanhaId: campanhaId !== NOVO && campanhaId !== NOVA ? campanhaId : null,
      campanhaNova: campanhaId === NOVA ? { nome: nomeCampanha.trim(), objetivo, orcamentoCampanhaCents: orcNaCampanha ? reaisEmCentavos(verbaCampanha) : null } : null,
      adsetId: conjuntoExistente?.id ?? adsetFalhoUm ?? null,
    });
    setCriando(false);
    setResultado(r.ok ? { ok: true, link: r.link, avisos: r.avisos } : { ok: false, erro: r.erro });
    const falho = !r.ok ? (r as { adsetCriado?: string | null }).adsetCriado ?? null : null;
    if (falho) setAdsetFalhoUm(falho);
    if (r.ok) setAdsetFalhoUm(null);
    if (r.ok && r.campanhaCriada) {
      const nova = { id: r.campanhaCriada.id, nome: r.campanhaCriada.nome, ativa: false, cboCents: orcNaCampanha ? reaisEmCentavos(verbaCampanha) : null };
      setCriadas((l) => [nova, ...l]);
      setCampanhaId(nova.id);
      setNomeCampanha("");
    }
  }

  function recomecar() {
    setCarroId("");
    setNome("");
    setDados("");
    setFotos([]);
    setVideo(null);
    setLegenda("");
    setResultado(null);
    setCidade(config?.cidade ?? null);
    setPasso(2);
  }

  const carrosFiltrados = useMemo(() => {
    const f = filtro.trim().toLowerCase();
    return (f ? props.estoque.filter((c) => c.titulo.toLowerCase().includes(f)) : props.estoque).slice(0, 24);
  }, [filtro, props.estoque]);

  return (
    <div className="grid lg:grid-cols-[1fr_340px] gap-5 items-start">
      <div className="flex flex-col gap-4 min-w-0">
        {/* Passos */}
        <ol className="flex items-center gap-1 flex-wrap">
          {PASSOS.map((p, i) => {
            const feito = i < passo;
            const atual = i === passo;
            const pode = i === 0 || (!!config && i <= passo);
            return (
              <li key={p} className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={!pode}
                  onClick={() => setPasso(i)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                    atual ? "bg-accent text-accent-foreground" : feito ? "bg-accent/15 text-accent-texto" : "bg-surface-muted text-foreground-muted"
                  }`}
                >
                  <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] ${atual ? "bg-white/25" : feito ? "bg-accent/20" : "bg-border"}`}>
                    {feito ? <Check size={11} /> : i + 1}
                  </span>
                  {p}
                </button>
                {i < PASSOS.length - 1 && <ChevronRight size={14} className="text-foreground-muted" />}
              </li>
            );
          })}
        </ol>

        <section className="rounded-2xl border border-border bg-surface p-5 flex flex-col gap-4 min-h-[320px]">
          {passo === 0 && (
            <PassoLoja
              clientId={clientId}
              loja={props.loja}
              contas={props.contas}
              config={config}
              raioPadrao={molde.raioKm}
              salvo={(c) => {
                setConfig(c);
                setCidade((x) => x ?? c.cidade);
                setRaio(c.raioKm ?? molde.raioKm);
                setPasso(1);
              }}
            />
          )}

          {passo === 1 && (
            <>
              <Titulo n={2} texto="Onde o anúncio vai?" ajuda="Escolha a campanha e se o carro ganha um conjunto novo (pelo molde) ou entra num conjunto que já existe." />
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold uppercase tracking-wide text-foreground-muted">Campanha</span>
                <div className="flex flex-col gap-1.5">
                  {campanhasOrdenadas.map((c) => (
                    <Opcao key={c.id} ativo={campanhaId === c.id} ligado={c.ativa} onClick={() => { setCampanhaId(c.id); setAdsetId(NOVO); }} titulo={c.nome} />
                  ))}
                  {props.campanhas.length === 0 && (
                    <p className="text-sm text-foreground-muted rounded-xl border border-border p-3">Esta conta não tem campanha: no primeiro anúncio eu crio a &quot;Legacy — Carros&quot;, pausada. Ou crie uma campanha nova.</p>
                  )}
                  <Opcao ativo={campanhaId === NOVA} onClick={() => { setCampanhaId(NOVA); setAdsetId(NOVO); if (!nomeCampanha.trim()) setNomeCampanha(nomeDeCampanha(props.loja, orcNaCampanha)); }} titulo="➕ Campanha nova" sub="Criada aqui mesmo, pausada — o carro entra num conjunto novo dela" />
                  {campanhaId === NOVA && (
                    <div className="rounded-xl border border-accent/30 bg-accent/5 p-4 grid sm:grid-cols-2 gap-3">
                      <label className="flex flex-col gap-1">
                        <span className="text-xs font-medium text-foreground-muted">Nome da campanha</span>
                        <input className={campo} value={nomeCampanha} maxLength={200} placeholder={`[${props.loja}] ${new Date().toLocaleDateString("pt-BR").slice(0, 5)}`} onChange={(e) => setNomeCampanha(e.target.value)} />
                      </label>
                      <div className="flex flex-col gap-1">
                        <span className="text-xs font-medium text-foreground-muted">Objetivo</span>
                        <div className="flex gap-2">
                          {(["leads", "engajamento"] as const).map((o) => (
                            <button key={o} type="button" onClick={() => setObjetivo(o)} className={`px-3.5 py-2 rounded-lg border text-sm font-medium ${objetivo === o ? "bg-accent text-accent-foreground border-accent" : "border-border bg-surface"}`}>
                              {o === "leads" ? "Leads (WhatsApp)" : "Engajamento"}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="sm:col-span-2 flex flex-col gap-1">
                        <span className="text-xs font-medium text-foreground-muted">Orçamento</span>
                        <div className="flex gap-2 flex-wrap items-center">
                          <button type="button" onClick={() => { setOrcNaCampanha(false); setNomeCampanha((n) => n.replace("[CBO]", "[ABO]")); }} className={`px-3.5 py-2 rounded-lg border text-sm font-medium ${!orcNaCampanha ? "bg-accent text-accent-foreground border-accent" : "border-border bg-surface"}`}>No conjunto</button>
                          <button type="button" onClick={() => { setOrcNaCampanha(true); setNomeCampanha((n) => n.replace("[ABO]", "[CBO]")); }} className={`px-3.5 py-2 rounded-lg border text-sm font-medium ${orcNaCampanha ? "bg-accent text-accent-foreground border-accent" : "border-border bg-surface"}`}>Na campanha (CBO)</button>
                          {orcNaCampanha && (
                            <label className="flex items-center gap-2 text-sm">R$ <input className={`${campo} w-24`} inputMode="decimal" value={verbaCampanha} onChange={(e) => setVerbaCampanha(e.target.value)} /> por dia</label>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
              {/* Um carro ou vários: com vários, os conjuntos (SUV, Sedan…) são montados no passo seguinte, então aqui não se repete. */}
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold uppercase tracking-wide text-foreground-muted">Quantos carros?</span>
                <div className="flex gap-2">
                  {([false, true] as const).map((v) => (
                    <button key={String(v)} type="button" onClick={() => { setVarios(v); setAdsetId(NOVO); if (v && lote.length === 0) setLote([novoCarro(nome, dados)]); }} className={`px-4 py-2 rounded-lg border text-sm font-semibold ${varios === v ? "bg-accent text-accent-foreground border-accent" : "border-border"}`}>
                      {v ? "Vários carros" : "Um carro"}
                    </button>
                  ))}
                </div>
                {varios && <p className="text-xs text-foreground-muted">Os conjuntos (verba, idade, público) você monta no próximo passo, junto com os carros.</p>}
              </div>
              {!varios && <div className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold uppercase tracking-wide text-foreground-muted">Conjunto{campanhaId === NOVA ? " na campanha nova" : campanhaEscolhida ? ` em “${campanhaEscolhida.nome}”` : ""}</span>
                <div className="flex flex-col gap-1.5">
                  <Opcao ativo={adsetId === NOVO} onClick={() => setAdsetId(NOVO)} titulo="➕ Conjunto novo pro carro" sub="Você escolhe verba, idade, público e cidade — o resto vem do molde" />
                  {campanhaId !== NOVA && conjuntosDaCampanha.map((c) => (
                    <Opcao key={c.id} ativo={adsetId === c.id} ligado={c.ativo} onClick={() => setAdsetId(c.id)} titulo={c.nome} sub={c.orcamentoCents ? `${reais(c.orcamentoCents)}/dia` : undefined} />
                  ))}
                </div>
              </div>}
              {!varios && adsetId === NOVO && (
                <div className="rounded-xl border border-accent/30 bg-accent/5 p-4 grid sm:grid-cols-2 gap-3">
                  <p className="sm:col-span-2 text-sm font-semibold">Conjunto novo — ajuste se precisar</p>
                  <label className="sm:col-span-2 flex flex-col gap-1">
                    <span className="text-xs font-medium text-foreground-muted">Nome do conjunto</span>
                    <input className={campo} value={nomeConjunto} maxLength={200} placeholder={nomeDeConjunto(nome.trim() || "Carro")} onChange={(e) => setNomeConjunto(e.target.value)} />
                  </label>
                  {cbo ? (
                    <p className="text-sm text-foreground-muted self-center">Verba: na campanha{campanhaEscolhida?.cboCents ? ` (${reais(campanhaEscolhida.cboCents)}/dia)` : orcNaCampanha ? ` (R$ ${verbaCampanha}/dia)` : ""}</p>
                  ) : (
                  <label className="flex flex-col gap-1">
                    <span className="text-xs font-medium text-foreground-muted">Verba (R$ por dia)</span>
                    <input className={campo} inputMode="decimal" value={verba} onChange={(e) => setVerba(e.target.value)} />
                  </label>
                  )}
                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-medium text-foreground-muted">Idade</span>
                    <div className="flex items-center gap-2">
                      <input className={campo} type="number" min={18} max={64} value={idadeMin} onChange={(e) => setIdadeMin(Number(e.target.value))} />
                      <span className="text-foreground-muted">a</span>
                      <input className={campo} type="number" min={19} max={65} value={idadeMax} onChange={(e) => setIdadeMax(Number(e.target.value))} />
                    </div>
                  </div>
                  <div className="sm:col-span-2 flex flex-col gap-1">
                    <span className="text-xs font-medium text-foreground-muted">Público</span>
                    <div className="flex gap-2">
                      {(["todos", "homens", "mulheres"] as const).map((g) => (
                        <button key={g} type="button" onClick={() => setGenero(g)} className={`px-3.5 py-2 rounded-lg border text-sm font-medium ${genero === g ? "bg-accent text-accent-foreground border-accent" : "border-border bg-surface"}`}>
                          {g[0].toUpperCase() + g.slice(1)}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {passo === 2 && (
            <>
              <Titulo n={3} texto={varios ? "Quais carros?" : "Qual carro?"} ajuda={varios ? "Cada carro ganha o seu conjunto e o seu anúncio, todos na mesma campanha. Nome + fotos (feed 1:1 e stories 9:16) de cada um." : "Escolha do estoque do site ou escreva o nome."} />
              <div className="flex gap-2">
                {([false, true] as const).map((v) => (
                  <button key={String(v)} type="button" onClick={() => { setVarios(v); if (v && lote.length === 0) setLote([novoCarro(nome, dados)]); }} className={`px-4 py-2 rounded-lg border text-sm font-semibold ${varios === v ? "bg-accent text-accent-foreground border-accent" : "border-border"}`}>
                    {v ? "Vários carros" : "Um carro"}
                  </button>
                ))}
              </div>
              {varios && !conjuntoExistente && (
                <div className="rounded-xl border border-accent/30 bg-accent/5 p-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <p className="text-sm font-semibold">Conjuntos {grupos.length === 0 && <span className="font-normal text-foreground-muted">— nenhum: cada carro ganha o seu (nome do carro)</span>}</p>
                    <div className="flex gap-1.5 flex-wrap">
                      {["SUV", "Sedan", "Hatch", "Picape"].filter((n) => !grupos.some((g) => g.nome === nomeDeConjunto(n))).map((n) => (
                        <button key={n} type="button" onClick={() => setGrupos((l) => [...l, novoGrupo(n)])} className="text-xs px-2.5 py-1 rounded-full border border-border bg-surface hover:border-accent">+ {n}</button>
                      ))}
                      <button type="button" onClick={() => setGrupos((l) => [...l, novoGrupo()])} className="text-xs px-2.5 py-1 rounded-full border border-dashed border-accent/60 text-accent-texto">+ Outro</button>
                    </div>
                  </div>
                  {grupos.map((g) => (
                    <div key={g.chave} className="rounded-lg border border-border bg-surface p-2.5 flex flex-wrap gap-2 items-end">
                      <label className="flex flex-col gap-0.5 flex-1 min-w-[160px]"><span className="text-[11px] text-foreground-muted">Nome</span>
                        <input className={campo} value={g.nome} placeholder="Nome do conjunto" onChange={(e) => mudarGrupo(g.chave, { nome: e.target.value })} /></label>
                      {!cbo && <label className="flex flex-col gap-0.5 w-24"><span className="text-[11px] text-foreground-muted">R$/dia</span>
                        <input className={campo} inputMode="decimal" value={g.verba} onChange={(e) => mudarGrupo(g.chave, { verba: e.target.value })} /></label>}
                      <div className="flex flex-col gap-0.5"><span className="text-[11px] text-foreground-muted">Idade</span>
                        <div className="flex items-center gap-1">
                          <input className={`${campo} w-16`} type="number" value={g.idadeMin} onChange={(e) => mudarGrupo(g.chave, { idadeMin: Number(e.target.value) })} />
                          <span className="text-foreground-muted text-xs">a</span>
                          <input className={`${campo} w-16`} type="number" value={g.idadeMax} onChange={(e) => mudarGrupo(g.chave, { idadeMax: Number(e.target.value) })} />
                        </div>
                      </div>
                      <label className="flex flex-col gap-0.5 w-32"><span className="text-[11px] text-foreground-muted">Público</span>
                      <select className={campo} value={g.genero} onChange={(e) => mudarGrupo(g.chave, { genero: e.target.value })}>
                        <option value="todos">Todos</option>
                        <option value="homens">Homens</option>
                        <option value="mulheres">Mulheres</option>
                      </select></label>
                      <button type="button" onClick={() => { setGrupos((l) => l.filter((x) => x.chave !== g.chave)); setLote((l) => l.map((c) => (c.grupo === g.chave ? { ...c, grupo: POR_CARRO } : c))); }} className="p-2 text-foreground-muted hover:text-red-500 justify-self-end" aria-label="Tirar conjunto"><Trash2 size={15} /></button>
                    </div>
                  ))}
                  {grupos.length > 0 && <p className="text-xs text-foreground-muted">Verba (R$/dia) · idade · público. Escolha em cada carro abaixo em qual conjunto ele entra.</p>}
                </div>
              )}
              {varios && (
                <div className="flex flex-col gap-3">
                  {lote.map((c, i) => {
                    const a = artesDe(c.fotos, c.duasComo, c.trocar);
                    return (
                      <div key={c.id} className="rounded-xl border border-border p-3 flex flex-col gap-2">
                        <div className="flex items-center gap-2">
                          <span className="w-6 h-6 rounded-full bg-accent/15 text-accent-texto text-xs font-bold flex items-center justify-center shrink-0">{i + 1}</span>
                          <input className={campo} value={c.nome} maxLength={120} placeholder="Nome do carro (vira o nome do conjunto)" onChange={(e) => mudarCarro(c.id, { nome: e.target.value })} />
                          {props.estoque.length > 0 && (
                            <select className={`${campo} max-w-[180px]`} value="" onChange={(e) => { const x = props.estoque.find((k) => k.id === e.target.value); if (x) mudarCarro(c.id, { nome: x.titulo, dados: descrever(x) }); }}>
                              <option value="">Do estoque…</option>
                              {props.estoque.map((k) => <option key={k.id} value={k.id}>{k.titulo}</option>)}
                            </select>
                          )}
                          <button type="button" onClick={() => setLote((l) => l.filter((x) => x.id !== c.id))} className="p-2 rounded-lg text-foreground-muted hover:text-red-500" aria-label="Tirar carro"><Trash2 size={15} /></button>
                        </div>
                        {!conjuntoExistente && (
                          <label className="flex items-center gap-2 text-xs font-medium text-foreground-muted">
                            Conjunto:
                            <select className={`${campo} flex-1`} value={c.grupo} onChange={(e) => mudarCarro(c.id, { grupo: e.target.value })}>
                              <option value={POR_CARRO}>Próprio (nome do carro)</option>
                              {grupos.map((g) => <option key={g.chave} value={g.chave}>{g.nome || "(sem nome)"}</option>)}
                              {campanhaId !== NOVA && conjuntosDaCampanha.map((x) => <option key={x.id} value={`existe:${x.id}`}>Já existe: {x.nome}{x.ativo ? "" : " (desligado)"}</option>)}
                            </select>
                          </label>
                        )}
                        <input className={campo} value={c.dados} placeholder="Detalhes pra legenda (ano, km, preço…) — opcional" onChange={(e) => mudarCarro(c.id, { dados: e.target.value })} />
                        <input className={campo} value={c.titulo ?? ""} maxLength={120} placeholder="Título do anúncio (vazio = o carro, da 1ª linha da legenda)" onChange={(e) => mudarCarro(c.id, { titulo: e.target.value })} />
                        {a.prontas.length > 2 && (
                          <div className="rounded-lg border border-amber-500/50 bg-amber-500/10 px-3 py-2 flex items-center gap-2 flex-wrap text-sm">
                            <span>{a.prontas.length} fotos aqui viram <strong>um carrossel só</strong>. São carros diferentes?</span>
                            <button type="button" onClick={() => separarEmAnuncios(c)} className="px-3 py-1.5 rounded-lg bg-accent text-accent-foreground text-xs font-semibold">
                              Separar: um anúncio por carro (mesmo conjunto)
                            </button>
                          </div>
                        )}
                        <div className="flex items-center gap-2 flex-wrap">
                          <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border text-sm font-semibold cursor-pointer hover:bg-surface-muted">
                            <ImagePlus size={15} /> Fotos
                            <input type="file" accept="image/jpeg,image/png" multiple hidden onChange={(e) => void fotosDoCarro(c.id, e.target.files)} />
                          </label>
                          {c.fotos.map((f) => (
                            <div key={f.url} className="relative w-24 h-24 rounded-lg overflow-hidden border border-border bg-black/80">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={f.url} alt="" className="w-full h-full object-contain" />
                              {!f.hash && !f.erro && <Loader2 size={14} className="absolute inset-0 m-auto animate-spin text-white" />}
                              {f.erro && <span className="absolute inset-0 bg-red-600/80 text-white text-[9px] p-0.5">erro</span>}
                              {a.feedEStories && <span className="absolute bottom-0 inset-x-0 text-[8px] font-bold bg-black/60 text-white text-center">{f === a.feed ? "FEED" : f === a.stories ? "STORIES" : ""}</span>}
                              <button type="button" onClick={() => mudarCarro(c.id, (k) => ({ fotos: k.fotos.filter((x) => x.url !== f.url) }))} className="absolute top-0 right-0 p-0.5 bg-black/60 text-white" aria-label="Tirar"><Trash2 size={10} /></button>
                            </div>
                          ))}
                          <span className="text-xs text-foreground-muted">{a.feedEStories ? "Feed + Stories ✓" : a.prontas.length > 1 ? `${a.prontas.length} fotos (carrossel)` : a.prontas.length === 1 ? "1 foto" : "sem foto"}</span>
                          {a.prontas.length === 2 && (
                            <span className="flex gap-1">
                              <button type="button" onClick={() => mudarCarro(c.id, { duasComo: a.feedEStories ? "carrossel" : "posicao" })} className="text-xs px-2 py-1 rounded border border-border">{a.feedEStories ? "virar carrossel" : "virar feed + stories"}</button>
                              {a.feedEStories && <button type="button" onClick={() => mudarCarro(c.id, { trocar: !c.trocar })} className="text-xs px-2 py-1 rounded border border-border">⇄ trocar</button>}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  <button type="button" onClick={() => setLote((l) => [...l, novoCarro()])} className="self-start inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-dashed border-accent/60 text-accent-texto text-sm font-semibold hover:bg-accent/5">
                    ➕ Adicionar carro
                  </button>

                  {/* Banco de fotos: separado, embaixo, com as artes grandes pra ver qual é qual. */}
                  <div className="mt-4 pt-4 border-t-2 border-dashed border-border flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div>
                        <p className="font-semibold flex items-center gap-2"><ImagePlus size={17} className="text-accent-texto" /> Banco de fotos</p>
                        <p className="text-xs text-foreground-muted">Sobe todas as artes de uma vez e escolhe pra qual carro vai cada uma. Dica: com o nome do carro no arquivo (&quot;s10 feed.jpg&quot;, &quot;s10 stories.jpg&quot;) eu encaixo sozinho.</p>
                      </div>
                      <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-accent text-accent-foreground text-sm font-semibold cursor-pointer">
                        <ImagePlus size={16} /> Subir várias
                        <input type="file" accept="image/jpeg,image/png" multiple hidden onChange={(e) => void subirNoBanco(e.target.files)} />
                      </label>
                    </div>
                    {banco.length > 0 && (
                      <>
                        <div className="flex gap-2 flex-wrap">
                          <button type="button" onClick={encaixarPeloNome} className="px-3 py-2 rounded-lg border border-border text-sm font-medium hover:bg-surface-muted">✨ Encaixar nos carros pelo nome do arquivo</button>
                          <button type="button" onClick={montarCarrosPelosArquivos} className="px-3 py-2 rounded-lg border border-border text-sm font-medium hover:bg-surface-muted">➕ Criar um carro pra cada nome de arquivo</button>
                          <span className="text-xs text-foreground-muted self-center">{banco.length} {banco.length === 1 ? "foto" : "fotos"} esperando</span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                          {banco.map((f) => (
                            <div key={f.url} className="rounded-xl border border-border overflow-hidden bg-surface flex flex-col">
                              <div className="relative bg-black/80 flex items-center justify-center h-56">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={f.url} alt="" className="max-h-56 w-full object-contain" />
                                <span className="absolute top-1.5 left-1.5 text-[10px] font-bold bg-black/70 text-white rounded px-1.5 py-0.5">{f.prop >= 1.5 ? "STORIES 9:16" : f.prop < 1.3 ? "FEED 1:1" : "FOTO"}</span>
                                {!f.hash && !f.erro && <Loader2 size={20} className="absolute inset-0 m-auto animate-spin text-white" />}
                                {f.erro && <span className="absolute inset-x-0 bottom-0 text-[11px] bg-red-600 text-white px-1.5 py-1">{f.erro}</span>}
                              </div>
                              <div className="p-2 flex flex-col gap-1.5">
                                <p className="text-[11px] text-foreground-muted truncate" title={f.nome}>{f.nome}</p>
                                <div className="flex gap-1.5">
                                  <select className={`${campo} !py-1.5 text-xs`} value="" disabled={!f.hash} onChange={(e) => e.target.value && mandarPraCarro(f, e.target.value)}>
                                    <option value="">Vai pra qual carro?</option>
                                    {lote.map((c, i) => <option key={c.id} value={c.id}>{i + 1}. {c.nome || "(sem nome)"}</option>)}
                                  </select>
                                  <button type="button" onClick={() => setBanco((b) => b.filter((x) => x.url !== f.url))} className="p-2 text-foreground-muted hover:text-red-500" aria-label="Tirar"><Trash2 size={14} /></button>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}
              {!varios && props.estoque.length > 0 && (
                <>
                  <div className="relative">
                    <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-foreground-muted" />
                    <input className={`${campo} pl-9`} placeholder="Procurar no estoque…" value={filtro} onChange={(e) => setFiltro(e.target.value)} />
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-[340px] overflow-y-auto pr-1">
                    {carrosFiltrados.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setCarroId(c.id);
                          setNome(c.titulo);
                          setDados(descrever(c));
                        }}
                        className={`text-left rounded-xl border overflow-hidden transition-all ${carroId === c.id ? "border-accent ring-2 ring-accent/40" : "border-border hover:border-accent/50"}`}
                      >
                        {c.foto ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={c.foto} alt="" className="w-full aspect-[4/3] object-cover bg-surface-muted" />
                        ) : (
                          <div className="w-full aspect-[4/3] bg-surface-muted" />
                        )}
                        <div className="p-2">
                          <p className="text-xs font-semibold leading-tight line-clamp-2">{c.titulo}</p>
                          {c.precoCents ? <p className="text-[11px] text-foreground-muted mt-0.5">{reais(c.precoCents)}</p> : null}
                        </div>
                      </button>
                    ))}
                  </div>
                </>
              )}
              {!varios && <><label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-foreground-muted">Nome do carro (vira o nome do conjunto e o título)</span>
                <input className={campo} value={nome} maxLength={120} placeholder="Ex.: Polo 1.0 TSI 2024" onChange={(e) => setNome(e.target.value)} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-foreground-muted">Detalhes (a IA usa na legenda)</span>
                <textarea className={`${campo} min-h-[70px]`} value={dados} placeholder="Ano, km, cor, preço, opcionais…" onChange={(e) => setDados(e.target.value)} />
              </label></>}
            </>
          )}

          {passo === 3 && varios && (
            <>
              <Titulo n={4} texto="Fotos" ajuda="As fotos já estão em cada carro." />
              <p className="text-sm text-emerald-600 dark:text-emerald-400 flex items-center gap-2"><Check size={15} /> {lote.length} carros com fotos. Pode continuar.</p>
            </>
          )}

          {passo === 3 && !varios && (
            <>
              <Titulo n={4} texto="Fotos ou vídeo" ajuda="Arte do feed (1:1) + arte dos stories (9:16): manda as duas juntas que eu encaixo cada uma no lugar. Ou várias fotos (carrossel), ou um vídeo." />
              <div className="flex gap-2 flex-wrap">
                <button type="button" onClick={() => entrada.current?.click()} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-accent text-accent-foreground text-sm font-semibold">
                  <ImagePlus size={16} /> Escolher fotos
                </button>
                <button type="button" onClick={() => entradaVideo.current?.click()} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-border text-sm font-semibold">
                  <Video size={16} /> Escolher vídeo
                </button>
                <input ref={entrada} type="file" accept="image/jpeg,image/png" multiple hidden onChange={(e) => void adicionarFotos(e.target.files)} />
                <input ref={entradaVideo} type="file" accept="video/mp4,video/quicktime" hidden onChange={(e) => void escolherVideo(e.target.files?.[0])} />
              </div>
              {subindo && (
                <p className="text-sm text-foreground-muted flex items-center gap-2">
                  <Loader2 size={14} className="animate-spin" /> Enviando {subindo}…
                </p>
              )}
              {fotos.length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {fotos.map((f, i) => (
                    <div key={f.url} className="relative rounded-lg overflow-hidden border border-border">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={f.url} alt="" className="w-full aspect-square object-cover" />
                      <span className="absolute top-1 left-1 text-[10px] font-bold bg-black/60 text-white rounded px-1.5">
                        {feedEStories ? (f === arteFeed ? "FEED 1:1" : f === arteStories ? "STORIES 9:16" : i + 1) : i + 1}
                      </span>
                      {!f.hash && !f.erro && <Loader2 size={16} className="absolute inset-0 m-auto animate-spin text-white" />}
                      {f.erro && <span className="absolute inset-x-0 bottom-0 text-[10px] bg-red-600 text-white px-1 py-0.5">{f.erro}</span>}
                      <button type="button" onClick={() => setFotos((l) => l.filter((x) => x.url !== f.url))} className="absolute top-1 right-1 p-1 rounded bg-black/60 text-white" aria-label="Tirar">
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {prontas.length === 2 && (
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm text-foreground-muted">Duas fotos:</span>
                  <button type="button" onClick={() => setDuasComo("posicao")} className={`px-3 py-1.5 rounded-lg border text-sm font-semibold ${feedEStories ? "bg-accent text-accent-foreground border-accent" : "border-border"}`}>Feed + Stories</button>
                  <button type="button" onClick={() => setDuasComo("carrossel")} className={`px-3 py-1.5 rounded-lg border text-sm font-semibold ${!feedEStories ? "bg-accent text-accent-foreground border-accent" : "border-border"}`}>Carrossel</button>
                  {feedEStories && <button type="button" onClick={() => setTrocado((t) => !t)} className="px-3 py-1.5 rounded-lg border border-border text-sm">⇄ trocar qual é qual</button>}
                </div>
              )}
              {feedEStories && (
                <p className="text-sm text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
                  <Check size={15} /> Feed + Stories: um anúncio só, cada arte no seu posicionamento.
                </p>
              )}
              {video && (
                <p className="text-sm flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                  <Check size={15} /> Vídeo pronto: {video.nome}
                  <button type="button" className="text-xs underline text-foreground-muted" onClick={() => setVideo(null)}>tirar</button>
                </p>
              )}
            </>
          )}

          {passo === 4 && (
            <>
              <Titulo n={5} texto="Onde mostrar?" ajuda="Cidade (com raio, padrão 80 km), estado inteiro ou o Brasil todo." />
              {conjuntoExistente ? (
                <p className="rounded-xl border border-border bg-surface-muted p-4 text-sm">
                  O anúncio entra no conjunto <strong>{conjuntoExistente.nome}</strong>, então vale a cidade e o público que ele já tem. Pode continuar.
                </p>
              ) : (
                <EscolherCidade clientId={clientId} cidade={cidade} raio={raio} mudar={(c, r) => { setCidade(c); setRaio(r); }} />
              )}
            </>
          )}

          {passo === 5 && varios && (
            <>
              <Titulo n={6} texto="Legendas" ajuda="A IA escreve uma pra cada carro; você ajusta." />
              <button type="button" onClick={() => void legendasDoLote()} disabled={gerandoLote} className="self-start inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-accent text-accent-foreground text-sm font-semibold disabled:opacity-60">
                {gerandoLote ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />} Escrever as que faltam com a IA
              </button>
              {lote.map((c, i) => (
                <label key={c.id} className="flex flex-col gap-1">
                  <span className="text-xs font-semibold">{i + 1}. {c.nome}</span>
                  <textarea className={`${campo} min-h-[110px]`} value={c.legenda} placeholder="Legenda deste carro…" onChange={(e) => mudarCarro(c.id, { legenda: e.target.value })} />
                </label>
              ))}
            </>
          )}

          {passo === 5 && !varios && (
            <>
              <Titulo n={6} texto="Legenda" ajuda="A IA escreve com os dados do carro; você ajusta." />
              <button type="button" onClick={() => void escreverLegenda()} disabled={gerando} className="self-start inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-accent text-accent-foreground text-sm font-semibold disabled:opacity-60">
                {gerando ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />} {legenda ? "Escrever de novo" : "Escrever com a IA"}
              </button>
              {erroLegenda && <p className="text-sm text-red-500">{erroLegenda}</p>}
              <textarea className={`${campo} min-h-[200px]`} value={legenda} placeholder="Ou escreva aqui a legenda…" onChange={(e) => setLegenda(e.target.value)} />
            </>
          )}

          {passo === 6 && (
            <>
              <Titulo n={7} texto="Conferir e criar" ajuda="Tudo nasce PAUSADO: confira no Gerenciador e ligue." />
              <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
                <Linha k={varios ? "Carros" : "Carro"} v={varios ? `${lote.length} carros, um conjunto cada` : nome} />
                <Linha k="Mídia" v={varios ? "por carro" : video ? "Vídeo" : feedEStories ? "Feed 1:1 + Stories 9:16" : prontas.length === 1 ? "1 foto" : `${prontas.length} fotos (carrossel)`} />
                <Linha k="Campanha" v={campanhaId === NOVA ? `Nova: ${nomeCampanha}` : campanhaEscolhida?.nome ?? "Legacy — Carros"} />
                <Linha k="Conjunto" v={conjuntoExistente ? conjuntoExistente.nome : varios ? (grupos.length ? grupos.map((g) => g.nome).join(", ") + (lote.some((c) => c.grupo === POR_CARRO) ? " + próprios" : "") : "Um novo por carro (nome do carro)") : `Novo: ${nomeConjunto.trim() || nome || "o carro"}`} />
                {!conjuntoExistente && <Linha k="Onde" v={cidade ? textoDoLocal(cidade, raio) : "—"} />}
                {!conjuntoExistente && <Linha k="Verba" v={cbo ? `Na campanha${orcNaCampanha && campanhaId === NOVA ? ` (R$ ${verbaCampanha}/dia)` : ""}` : varios && grupos.length ? "a de cada conjunto" : `R$ ${verba}/dia por conjunto`} />}
                {!conjuntoExistente && <Linha k="Público" v={`${idadeMin}–${idadeMax} anos · ${genero}`} />}
                <Linha k="Objetivo" v={molde.objetivo === "engajamento" ? "Engajamento (WhatsApp)" : "Leads (WhatsApp)"} />
                <Linha k="Página" v={config?.paginaNome ?? config?.paginaId ?? "—"} />
                <Linha k="WhatsApp" v={config?.whatsapp ?? "o da página"} />
              </dl>
              {varios && (
                <div className="flex flex-col divide-y divide-border rounded-xl border border-border">
                  {lote.map((c, i) => (
                    <div key={c.id} className="px-3 py-2.5 flex items-start gap-3 text-sm">
                      <span className="w-5 shrink-0 text-foreground-muted">{i + 1}.</span>
                      <span className="flex-1 min-w-0">
                        <span className="font-medium">{c.nome}</span>
                        <span className="text-xs text-foreground-muted"> → {c.grupo.startsWith("existe:") ? conjuntosDaCampanha.find((x) => `existe:${x.id}` === c.grupo)?.nome ?? "conjunto existente" : grupos.find((g) => g.chave === c.grupo)?.nome || (conjuntoExistente ? conjuntoExistente.nome : "conjunto próprio")}</span>
                        {c.msg && <span className={`block text-xs ${c.estado === "erro" ? "text-red-500" : "text-amber-600 dark:text-amber-400"}`}>{c.msg}</span>}
                      </span>
                      {c.estado === "criando" && <Loader2 size={16} className="animate-spin text-accent-texto" />}
                      {c.estado === "ok" && (c.link ? <a href={c.link} target="_blank" rel="noreferrer" className="text-emerald-600 dark:text-emerald-400 font-semibold text-xs inline-flex items-center gap-1"><Check size={14} /> Criado <ExternalLink size={12} /></a> : <Check size={16} className="text-emerald-500" />)}
                      {c.estado === "erro" && <TriangleAlert size={16} className="text-red-500" />}
                    </div>
                  ))}
                </div>
              )}
              {varios && !loteFeito && (
                <button type="button" onClick={() => void criarLote()} disabled={criando} className="self-start inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-60">
                  {criando ? <><Loader2 size={18} className="animate-spin" /> Criando um por um…</> : <><Check size={18} /> {lote.some((c) => c.estado === "erro") ? "Tentar de novo os que falharam" : `Criar os ${lote.length} anúncios pausados`}</>}
                </button>
              )}
              {varios && loteFeito && (
                <p className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-2"><Check size={18} /> Todos criados, pausados! Confira no Gerenciador e ligue.</p>
              )}
              {!varios && !resultado?.ok && (
                <button type="button" onClick={() => void criar()} disabled={criando} className="self-start inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-60">
                  {criando ? <><Loader2 size={18} className="animate-spin" /> Criando na Meta…</> : <><Check size={18} /> Criar anúncio pausado</>}
                </button>
              )}
              {resultado && !resultado.ok && (
                <p className="text-sm text-red-500 flex items-start gap-2"><TriangleAlert size={16} className="shrink-0 mt-0.5" /> {resultado.erro}</p>
              )}
              {resultado?.ok && (
                <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 flex flex-col gap-2">
                  <p className="font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-2"><Check size={18} /> Criado, pausado!</p>
                  {resultado.avisos?.map((a) => <p key={a} className="text-sm text-amber-600 dark:text-amber-400">{a}</p>)}
                  <div className="flex gap-2 flex-wrap">
                    {resultado.link && (
                      <a href={resultado.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-accent text-accent-foreground text-sm font-semibold">
                        Abrir no Gerenciador <ExternalLink size={14} />
                      </a>
                    )}
                    <button type="button" onClick={recomecar} className="px-4 py-2 rounded-lg border border-border text-sm font-semibold">Próximo carro</button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>

        {passo > 0 && !resultado?.ok && (
          <div className="flex justify-between">
            <button type="button" onClick={() => setPasso((p) => Math.max(1, p - 1))} disabled={passo === 1} className="inline-flex items-center gap-1 px-4 py-2.5 rounded-lg border border-border text-sm font-semibold disabled:opacity-40">
              <ChevronLeft size={16} /> Voltar
            </button>
            {passo < 6 && (
              <div className="flex items-center gap-3">
              {!podeAvancar && passo === 2 && varios && faltaNoLote && <span className="text-xs text-amber-600 dark:text-amber-400 text-right max-w-xs">{faltaNoLote}</span>}
              <button
                type="button"
                onClick={() => {
                  if (passo === 4 && varios && !gerandoLote) void legendasDoLote();
                  else if (passo === 4 && !legenda && !gerando) void escreverLegenda();
                  setPasso((p) => p + 1);
                }}
                disabled={!podeAvancar}
                className="inline-flex items-center gap-1 px-5 py-2.5 rounded-lg bg-accent text-accent-foreground text-sm font-semibold disabled:opacity-40"
              >
                Continuar <ChevronRight size={16} />
              </button>
              </div>
            )}
          </div>
        )}
        {passo > 0 && config && (
          <p className="text-xs text-foreground-muted">
            Loja: {config.paginaNome ?? "página"} · {config.cidade ? textoDoLocal(config.cidade, config.raioKm ?? molde.raioKm) : "sem cidade padrão"} ·{" "}
            <button type="button" className="underline" onClick={() => setPasso(0)}>mudar</button>
          </p>
        )}
      </div>

      {/* Prévia */}
      <aside className="lg:sticky lg:top-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-foreground-muted mb-2">Prévia no feed</p>
        <div className="rounded-2xl border border-border bg-white text-neutral-900 overflow-hidden shadow-sm">
          <div className="flex items-center gap-2 p-3">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500 to-pink-500" />
            <div className="leading-tight">
              <p className="text-[13px] font-semibold">{config?.paginaNome ?? props.loja}</p>
              <p className="text-[11px] text-neutral-500">Patrocinado</p>
            </div>
          </div>
          <p className="px-3 pb-2 text-[13px] whitespace-pre-wrap line-clamp-4">{legenda || <span className="text-neutral-400">A legenda aparece aqui…</span>}</p>
          {video ? (
            <video src={video.url} className="w-full aspect-square object-cover bg-black" muted playsInline controls />
          ) : feedEStories ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={arteFeed!.url} alt="" className="w-full aspect-square object-cover" />
          ) : fotos.length > 0 ? (
            <div className="flex overflow-x-auto snap-x">
              {fotos.map((f) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={f.url} src={f.url} alt="" className={`${fotos.length > 1 ? "w-[85%]" : "w-full"} shrink-0 snap-start aspect-square object-cover`} />
              ))}
            </div>
          ) : (
            <div className="w-full aspect-square bg-neutral-100 flex items-center justify-center text-neutral-400 text-sm">Foto do carro</div>
          )}
          <div className="flex items-center justify-between gap-2 p-3 bg-neutral-50 border-t border-neutral-200">
            <p className="text-[13px] font-semibold truncate">{nome || "Nome do carro"}</p>
            <span className="shrink-0 inline-flex items-center gap-1 text-[12px] font-semibold px-3 py-1.5 rounded-md bg-neutral-200">
              <MessageCircle size={13} /> Enviar mensagem
            </span>
          </div>
        </div>
        {cidade && (
          <p className="text-xs text-foreground-muted mt-2 flex items-center gap-1"><MapPin size={12} /> {textoDoLocal(cidade, raio)} · R$ {verba}/dia</p>
        )}
      </aside>
    </div>
  );
}

function descrever(c: Carro): string {
  return [c.titulo, c.ano ? `ano ${c.ano}` : null, c.km !== null ? `${c.km.toLocaleString("pt-BR")} km` : null, c.cor ? `cor ${c.cor}` : null, c.precoCents ? `preço ${reais(c.precoCents)}` : null]
    .filter(Boolean)
    .join(", ");
}

function Titulo({ n, texto, ajuda }: { n: number; texto: string; ajuda: string }) {
  return (
    <div>
      <h2 className="text-lg font-semibold"><span className="text-accent-texto">{n}.</span> {texto}</h2>
      <p className="text-sm text-foreground-muted">{ajuda}</p>
    </div>
  );
}

function Linha({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex gap-2">
      <dt className="text-foreground-muted w-24 shrink-0">{k}</dt>
      <dd className="font-medium min-w-0 break-words">{v}</dd>
    </div>
  );
}

export function EscolherCidade({ clientId, cidade, raio, mudar }: { clientId: string; cidade: { chave: string; nome: string } | null; raio: number; mudar: (c: { chave: string; nome: string } | null, r: number) => void }) {
  const [busca, setBusca] = useState("");
  const [achadas, setAchadas] = useState<{ chave: string; nome: string; detalhe: string }[]>([]);
  const [buscando, setBuscando] = useState(false);
  async function buscar() {
    if (busca.trim().length < 3) return;
    setBuscando(true);
    const r = await procurarLocais(clientId, busca.trim());
    setBuscando(false);
    setAchadas(
      (r.locais ?? [])
        .filter((l) => l.chave && l.tipo !== "ponto")
        .map((l) => ({ chave: l.tipo === "regiao" ? `regiao:${l.chave}` : l.tipo === "pais" ? `pais:${l.chave}` : (l.chave as string), nome: l.nome, detalhe: l.detalhe })),
    );
  }
  const ehCidade = !!cidade && !cidade.chave.includes(":");
  return (
    <div className="flex flex-col gap-2">
      {cidade && (
        <div className="flex items-center gap-2 flex-wrap rounded-xl border border-accent/40 bg-accent/5 p-3">
          <MapPin size={16} className="text-accent-texto" />
          <span className="font-semibold">{cidade.nome}</span>
          {!ehCidade && <span className="text-xs text-foreground-muted">{cidade.chave.startsWith("pais:") ? "país inteiro" : "estado inteiro"}</span>}
          <div className={`gap-1 flex-wrap ml-auto ${ehCidade ? "flex" : "hidden"}`}>
            {RAIOS.map((r) => (
              <button key={r} type="button" onClick={() => mudar(cidade, r)} className={`text-xs px-2.5 py-1 rounded-full border ${raio === r ? "bg-accent text-accent-foreground border-accent" : "border-border"}`}>
                +{r} km
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="flex gap-2">
        <input className={campo} value={busca} placeholder={cidade ? "Trocar: cidade, estado ou Brasil…" : "Cidade, estado ou Brasil…"} onChange={(e) => setBusca(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void buscar(); } }} />
        <button type="button" onClick={() => void buscar()} className="px-4 rounded-lg border border-border text-sm font-semibold">{buscando ? <Loader2 size={14} className="animate-spin" /> : "Buscar"}</button>
      </div>
      {achadas.length > 0 && (
        <div className="flex flex-col border border-border rounded-lg divide-y divide-border">
          {achadas.slice(0, 6).map((c) => (
            <button key={c.chave} type="button" className="text-left px-3 py-2 text-sm hover:bg-surface-muted" onClick={() => { mudar({ chave: c.chave, nome: c.nome }, raio); setAchadas([]); setBusca(""); }}>
              {c.nome} <span className="text-xs text-foreground-muted">{c.detalhe}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function PassoLoja({ clientId, loja, contas, config, raioPadrao, salvo }: { clientId: string; loja: string; contas: { id: string; nome: string }[]; config: Config | null; raioPadrao: number; salvo: (c: Config) => void }) {
  const [contaId, setContaId] = useState(config?.contaId ?? (contas.length === 1 ? contas[0].id : ""));
  const [paginas, setPaginas] = useState<{ id: string; nome: string }[] | null>(null);
  const [paginaId, setPaginaId] = useState(config?.paginaId ?? "");
  const [numeros, setNumeros] = useState<{ numero: string; nome: string }[]>([]);
  const [whatsapp, setWhatsapp] = useState(config?.whatsapp ?? "");
  const [cidade, setCidade] = useState(config?.cidade ?? null);
  const [raio, setRaio] = useState(config?.raioKm ?? raioPadrao);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [acesso, setAcesso] = useState<string | null>(null);
  const [idDaPagina, setIdDaPagina] = useState("");
  const [buscandoId, setBuscandoId] = useState(false);
  const [erroId, setErroId] = useState<string | null>(null);
  async function puxarPeloId() {
    if (!idDaPagina.trim()) return;
    setBuscandoId(true);
    setErroId(null);
    const r = await paginaPorId(clientId, idDaPagina.trim());
    setBuscandoId(false);
    if (!r.ok || !r.id) return setErroId(r.erro ?? "Não achei essa página.");
    const nova = { id: r.id, nome: r.nome ?? r.id };
    setPaginas((l) => [nova, ...(l ?? []).filter((p) => p.id !== nova.id)]);
    setAcesso(null);
    setIdDaPagina("");
    await escolherPagina(contaId, nova.id);
  }

  async function carregarPaginas(id: string) {
    setContaId(id);
    setPaginas(null);
    if (!id) return;
    setCarregando(true);
    const r = await listarPaginas(clientId, id);
    setCarregando(false);
    if (r.ok) {
      setPaginas(r.paginas.map((p) => ({ id: p.id, nome: p.nome })));
      // A página com o nome da loja vem marcada (de 50 páginas, só uma é "Mega Multimarcas").
      const sug = paginaPeloNome(loja, r.paginas) ?? r.paginas.find((p) => p.sugerida) ?? (r.paginas.length === 1 ? r.paginas[0] : null);
      if (!paginaPeloNome(loja, r.paginas)) setAcesso(`${await acessoDoSistemaNaMeta()}${r.aviso ? ` — ${r.aviso}` : ""}`);
      if (sug && !paginaId) void escolherPagina(id, sug.id);
    } else setErro(r.erro);
  }
  async function escolherPagina(conta: string, id: string) {
    setPaginaId(id);
    setNumeros(id ? await listarNumeros(clientId, conta, id) : []);
  }
  async function salvar() {
    setSalvando(true);
    setErro(null);
    const paginaNome = paginas?.find((p) => p.id === paginaId)?.nome ?? config?.paginaNome ?? null;
    const c = { contaId, paginaId, paginaNome, whatsapp: whatsapp || null, cidade, raioKm: raio };
    const r = await salvarConfigDaLoja({ clientId, ...c });
    setSalvando(false);
    if (!r.ok) return setErro(r.erro ?? "Não salvou.");
    salvo({ ...c, contaMeta: config?.contaId === contaId ? config.contaMeta : null });
    if (config?.contaId !== contaId) location.reload();
  }

  return (
    <>
      <Titulo n={1} texto="A loja (só uma vez)" ajuda="Conta de anúncio, página que assina, WhatsApp e a cidade padrão. Fica guardado." />
      <label className="flex flex-col gap-1">
        <span className="text-xs font-medium text-foreground-muted">Conta de anúncio</span>
        <select className={campo} value={contaId} onChange={(e) => void carregarPaginas(e.target.value)}>
          <option value="">Escolha…</option>
          {contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </select>
      </label>
      {contaId && paginas === null && !carregando && (
        <button type="button" className="self-start text-sm underline" onClick={() => void carregarPaginas(contaId)}>Carregar as páginas</button>
      )}
      {carregando && <p className="text-sm text-foreground-muted flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Lendo as páginas na Meta…</p>}
      {(paginas || config) && (
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-foreground-muted">Página (quem assina o anúncio)</span>
          <select className={campo} value={paginaId} onChange={(e) => void escolherPagina(contaId, e.target.value)}>
            <option value="">Escolha…</option>
            {!paginas && config && <option value={config.paginaId}>{config.paginaNome ?? config.paginaId}</option>}
            {paginas?.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
        </label>
      )}
      {contaId && (
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium text-foreground-muted">Não está na lista? Puxe pelo ID ou link da página</span>
          <div className="flex gap-2">
            <input className={campo} value={idDaPagina} placeholder="103606989051218 ou facebook.com/…" onChange={(e) => setIdDaPagina(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void puxarPeloId(); } }} />
            <button type="button" onClick={() => void puxarPeloId()} disabled={buscandoId || !idDaPagina.trim()} className="px-4 rounded-lg border border-border text-sm font-semibold disabled:opacity-50">
              {buscandoId ? <Loader2 size={14} className="animate-spin" /> : "Puxar"}
            </button>
          </div>
          {erroId && <p className="text-xs text-red-500">{erroId}</p>}
        </div>
      )}
      {acesso && (
        <p className="text-xs rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2">
          Não achei página com o nome da loja. O sistema entra na Meta como: <strong>{acesso}</strong>. A página precisa estar atribuída a ESSE usuário no Gerenciador de Negócios.
        </p>
      )}
      {numeros.length > 0 && (
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-foreground-muted">WhatsApp que recebe as conversas</span>
          <select className={campo} value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)}>
            <option value="">O da página</option>
            {numeros.map((n) => <option key={n.numero} value={n.numero}>{n.nome} ({n.numero})</option>)}
          </select>
        </label>
      )}
      <div className="flex flex-col gap-1">
        <span className="text-xs font-medium text-foreground-muted">Cidade padrão (dá pra trocar em cada carro)</span>
        <EscolherCidade clientId={clientId} cidade={cidade} raio={raio} mudar={(c, r) => { setCidade(c); setRaio(r); }} />
      </div>
      {erro && <p className="text-sm text-red-500">{erro}</p>}
      <button type="button" onClick={() => void salvar()} disabled={salvando || !contaId || !paginaId} className="self-start inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-accent text-accent-foreground text-sm font-semibold disabled:opacity-40">
        {salvando ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} Salvar e continuar
      </button>
    </>
  );
}

function Opcao({ ativo, onClick, titulo, sub, ligado }: { ativo: boolean; onClick: () => void; titulo: string; sub?: string; ligado?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`text-left rounded-xl border px-3.5 py-2.5 flex items-center gap-3 transition-all ${
        ativo ? "border-accent ring-2 ring-accent/30 bg-accent/5" : "border-border hover:border-accent/50"
      } ${ligado === false && !ativo ? "opacity-60" : ""}`}
    >
      <span className={`w-4 h-4 rounded-full border-2 shrink-0 ${ativo ? "border-accent bg-accent shadow-[inset_0_0_0_2px_white]" : "border-border"}`} />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold leading-tight truncate">{titulo}</span>
        {sub && <span className="block text-xs text-foreground-muted mt-0.5">{sub}</span>}
      </span>
      {ligado !== undefined && (
        <span className={`shrink-0 inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full ${ligado ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" : "bg-zinc-500/15 text-foreground-muted"}`}>
          <span className={`w-2 h-2 rounded-full ${ligado ? "bg-emerald-500" : "bg-zinc-400"}`} />
          {ligado ? "No ar" : "Desligado"}
        </span>
      )}
    </button>
  );
}

/** Altura ÷ largura da imagem (1 = quadrada; 1,78 = 9:16). */
function proporcao(url: string): Promise<number> {
  return new Promise((ok) => {
    const img = new Image();
    img.onload = () => ok(img.naturalWidth ? img.naturalHeight / img.naturalWidth : 1);
    img.onerror = () => ok(1);
    img.src = url;
  });
}

function textoDoLocal(l: { chave: string; nome: string }, raio: number): string {
  if (l.chave.startsWith("pais:")) return `${l.nome} (país inteiro)`;
  if (l.chave.startsWith("regiao:")) return `${l.nome} (estado inteiro)`;
  return `${l.nome} + ${raio} km`;
}

interface CarroDoLote {
  id: string;
  nome: string;
  dados: string;
  fotos: Midia[];
  legenda: string;
  estado: "pendente" | "criando" | "ok" | "erro";
  /** Título do anúncio (vazio = 1ª linha da legenda). */
  titulo?: string;
  /** Duas fotos: feed + stories ou carrossel (auto = pelo formato) e se inverte qual é qual. */
  duasComo?: "auto" | "posicao" | "carrossel";
  trocar?: boolean;
  /** O conjunto que ficou criado numa tentativa que falhou depois: a próxima entra nele. */
  adsetFalho?: string | null;
  /** POR_CARRO, a chave de um grupo do lote, ou "existe:<id>" (conjunto que já existe). */
  grupo: string;
  msg?: string;
  link?: string;
}

/** As fotos prontas e, se forem exatamente uma quadrada + uma em pé, qual é o feed e qual é o stories. */
function artesDe(fotos: Midia[], modo: "auto" | "posicao" | "carrossel" = "auto", trocar = false) {
  const prontas = fotos.filter((f) => f.hash);
  const par = parDeArtes(prontas);
  const feedEStories = prontas.length === 2 && (modo === "posicao" || (modo === "auto" && !!par));
  const [a, b] = par ? [par.feed, par.stories] : [prontas[0], prontas[1]];
  return { prontas, feed: feedEStories ? (trocar ? b : a) : null, stories: feedEStories ? (trocar ? a : b) : null, feedEStories };
}

interface GrupoDoLote {
  chave: string;
  nome: string;
  verba: string;
  idadeMin: number;
  idadeMax: number;
  genero: string;
  /** Já criado na Meta (neste lote): os próximos carros do grupo entram nele. */
  adsetId?: string;
}

const achatarTexto = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** "S10_Feed_1x1.jpg" → "s10"; "Polo TSI stories 9x16.png" → "polo tsi". */
function raizDoArquivo(nome: string): string {
  return achatarTexto(nome.replace(/\.[a-z0-9]+$/i, ""))
    .replace(/\b(feed|story|stories|storie|reels?|quadrad[ao]|vertical|1x1|9x16|4x5|arte|final|copia|copy|img|image|foto|post)\b/g, " ")
    .replace(/\b\d{1,2}\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Sobe uma foto com prazo: se a chamada cair (tempo esgotado, rede, a Meta segurando), devolve o erro em vez de deixar
 * a foto "carregando" pra sempre.
 */
async function subirComPrazo(fd: FormData): Promise<{ ok: boolean; erro?: string; hash?: string }> {
  try {
    return await Promise.race([
      subirFotoDaLoja(fd),
      new Promise<{ ok: boolean; erro: string }>((ok) => setTimeout(() => ok({ ok: false, erro: "Demorou demais — tira e manda de novo" }), 90_000)),
    ]);
  } catch {
    return { ok: false, erro: "Não subiu (conexão caiu) — tira e manda de novo" };
  }
}
