"use client";

import { useMemo, useRef, useState } from "react";
import { Check, ExternalLink, Sparkles, ImagePlus, Loader2, Plus, Trash2, TriangleAlert } from "lucide-react";
import { gerarLegenda } from "@/lib/actions/rascunho";
import { criarAnuncioNovo, criarCampanhaNaTela, criarConjuntoNaTela, subirFotoDaLoja } from "@/lib/actions/anuncio-pelo-molde";
import { nomeDeCampanha, nomeDeConjunto } from "@/lib/meta/nomes-padrao";
import { EscolherCidade } from "../anuncio-novo/assistente";
import { parDeArtes } from "@/lib/meta/artes";
import { quadroDoVideo, subirVideoPelaTela } from "@/lib/video-no-navegador";

type Campanha = { id: string; nome: string; ativa: boolean; cboCents: number | null };
type Conjunto = { id: string; campanhaId: string | null; nome: string; ativo: boolean; orcamentoCents: number | null };
type Local = { chave: string; nome: string };
type Molde = { orcamentoCents: number; idadeMin: number; idadeMax: number; genero: string; raioKm: number; objetivo: string };

const explicar = (e: string) => (/conta pessoal|personal account|WhatsApp Business/i.test(e) ? "A página desta loja está ligada a um WhatsApp PESSOAL: a Meta não deixa criar conjunto novo de WhatsApp assim. Conecte o número como WhatsApp Business à página (no app WhatsApp Business → Ferramentas comerciais → Facebook e Instagram) e tente de novo." : e);
const campo = "w-full px-3 py-2.5 rounded-xl border border-border bg-background text-base sm:text-sm";
const reais = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const raiz = (n: string) => n.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);

export function TresTelas(p: { clientId: string; contaMeta: string; loja: string; molde: Molde; cidadePadrao: Local | null; raioPadrao: number; campanhas: Campanha[]; conjuntos: Conjunto[] }) {
  const [passo, setPasso] = useState<1 | 2 | 3>(1);
  const [campanhas, setCampanhas] = useState(p.campanhas);
  const [conjuntos, setConjuntos] = useState(p.conjuntos);
  const [campanhaId, setCampanhaId] = useState<string>("");
  const campanha = campanhas.find((c) => c.id === campanhaId) ?? null;
  const daCampanha = conjuntos.filter((c) => c.campanhaId === campanhaId);

  const abas = [
    { n: 1 as const, t: "Campanha", sub: campanha?.nome ?? "escolher ou criar", pode: true },
    { n: 2 as const, t: "Conjuntos", sub: campanha ? `${daCampanha.length} na campanha` : "—", pode: !!campanha },
    { n: 3 as const, t: "Anúncios", sub: daCampanha.length ? "subir as fotos" : "—", pode: !!campanha && daCampanha.length > 0 },
  ];
  return (
    <div className="flex flex-col gap-4">
      <nav className="grid grid-cols-3 gap-2">
        {abas.map((a) => (
          <button key={a.n} type="button" disabled={!a.pode} onClick={() => setPasso(a.n)} className={`rounded-2xl border p-3 text-left transition-all disabled:opacity-40 ${passo === a.n ? "border-accent bg-accent/10 ring-2 ring-accent/30" : "border-border bg-surface"}`}>
            <p className="text-xs text-foreground-muted font-semibold">{a.n}</p>
            <p className="font-bold">{a.t}</p>
            <p className="text-xs text-foreground-muted truncate">{a.sub}</p>
          </button>
        ))}
      </nav>
      {passo === 1 && (
        <TelaCampanha
          {...p}
          campanhas={campanhas}
          escolhida={campanhaId}
          escolher={(id) => { setCampanhaId(id); setPasso(2); }}
          criada={(c) => { setCampanhas((l) => (l.some((x) => x.id === c.id) ? l : [c, ...l])); setCampanhaId(c.id); setPasso(2); }}
        />
      )}
      {passo === 2 && campanha && (
        <TelaConjuntos {...p} campanha={campanha} conjuntos={daCampanha} criado={(c) => setConjuntos((l) => (l.some((x) => x.id === c.id) ? l : [...l, c]))} seguir={() => setPasso(3)} />
      )}
      {passo === 3 && campanha && <TelaAnuncios clientId={p.clientId} contaMeta={p.contaMeta} conjuntos={daCampanha} />}
    </div>
  );
}

function Caixa({ children, titulo, ajuda }: { children: React.ReactNode; titulo: string; ajuda?: string }) {
  return (
    <section className="rounded-3xl border border-border bg-surface p-4 sm:p-5 flex flex-col gap-3">
      <div><h2 className="font-bold text-lg">{titulo}</h2>{ajuda && <p className="text-sm text-foreground-muted">{ajuda}</p>}</div>
      {children}
    </section>
  );
}

function Status({ ativo }: { ativo: boolean }) {
  return <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${ativo ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" : "bg-zinc-500/15 text-foreground-muted"}`}>{ativo ? "● ATIVA" : "PAUSADA"}</span>;
}

// ─────────────────────────────── 1. CAMPANHA ───────────────────────────────
function TelaCampanha(p: { clientId: string; loja: string; molde: Molde; campanhas: Campanha[]; escolhida: string; escolher: (id: string) => void; criada: (c: Campanha) => void }) {
  const [nova, setNova] = useState(p.campanhas.length === 0);
  const [objetivo, setObjetivo] = useState<"leads" | "engajamento">(p.molde.objetivo === "engajamento" ? "engajamento" : "leads");
  const [onde, setOnde] = useState<"conjunto" | "campanha">("conjunto");
  const [verba, setVerba] = useState("50");
  const [nome, setNome] = useState(nomeDeCampanha(p.loja, false));
  const [nomeMexido, setNomeMexido] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const trocarOnde = (o: "conjunto" | "campanha") => { setOnde(o); if (!nomeMexido) setNome(nomeDeCampanha(p.loja, o === "campanha")); };
  async function criar() {
    setErro(null);
    const cbo = onde === "campanha" ? Math.round(Number(verba.replace(",", ".")) * 100) : null;
    if (onde === "campanha" && !(cbo! >= 600)) return setErro("Verba da campanha: no mínimo R$ 6 por dia.");
    setOcupado(true);
    const r = await criarCampanhaNaTela(p.clientId, { nome, objetivo, cboCents: cbo });
    setOcupado(false);
    if (!r.ok) return setErro(r.erro);
    p.criada({ id: r.id, nome: nome.trim(), ativa: false, cboCents: cbo });
  }
  return (
    <Caixa titulo="1. Campanha" ajuda="Use uma campanha que já existe ou crie uma nova.">
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setNova(false)} disabled={p.campanhas.length === 0} className={`rounded-xl border p-3 font-semibold disabled:opacity-40 ${!nova ? "border-accent bg-accent/10" : "border-border"}`}>Usar existente</button>
        <button type="button" onClick={() => setNova(true)} className={`rounded-xl border p-3 font-semibold ${nova ? "border-accent bg-accent/10" : "border-border"}`}>+ Campanha nova</button>
      </div>
      {!nova ? (
        <div className="flex flex-col gap-2">
          {[...p.campanhas].sort((a, b) => Number(b.ativa) - Number(a.ativa)).map((c, i, l) => (
            <div key={c.id} className="contents">
            {!c.ativa && (i === 0 || l[i - 1].ativa) && <p className="text-[11px] font-semibold uppercase tracking-wide text-foreground-muted mt-1">Pausadas ({l.filter((x) => !x.ativa).length})</p>}
            <button type="button" onClick={() => p.escolher(c.id)} className={`flex items-center gap-3 text-left hover:bg-surface-muted ${c.ativa ? "rounded-xl border-2 p-3" : "rounded-lg border px-2.5 py-1.5 opacity-60 text-sm"} ${p.escolhida === c.id ? "border-accent bg-accent/5 opacity-100" : c.ativa ? "border-emerald-500/50 bg-emerald-500/5" : "border-border"}`}>
              <span className="min-w-0 flex-1"><span className="block font-semibold truncate">{c.nome}</span><span className="text-xs text-foreground-muted">{c.cboCents ? `Orçamento na campanha (CBO) · ${reais(c.cboCents)}/dia` : "Orçamento nos conjuntos (ABO)"}</span></span>
              {c.ativa && <Status ativo />}
            </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div>
            <p className="text-sm font-semibold mb-1.5">Objetivo</p>
            <div className="grid sm:grid-cols-2 gap-2">
              {([["leads", "💬 Mensagens / Leads", "Conversas no WhatsApp — o padrão dos carros"], ["engajamento", "❤️ Engajamento", "Curtidas, comentários e visualizações"]] as const).map(([v, t, s]) => (
                <button key={v} type="button" onClick={() => setObjetivo(v)} className={`rounded-xl border p-3 text-left ${objetivo === v ? "border-accent bg-accent/10" : "border-border"}`}><p className="font-semibold">{t}</p><p className="text-xs text-foreground-muted">{s}</p></button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-sm font-semibold mb-1.5">Onde fica a verba</p>
            <div className="grid sm:grid-cols-2 gap-2">
              <button type="button" onClick={() => trocarOnde("conjunto")} className={`rounded-xl border p-3 text-left ${onde === "conjunto" ? "border-accent bg-accent/10" : "border-border"}`}><p className="font-semibold">Nos conjuntos (ABO)</p><p className="text-xs text-foreground-muted">Cada conjunto com a sua verba — você define na próxima tela</p></button>
              <button type="button" onClick={() => trocarOnde("campanha")} className={`rounded-xl border p-3 text-left ${onde === "campanha" ? "border-accent bg-accent/10" : "border-border"}`}><p className="font-semibold">Na campanha (CBO)</p><p className="text-xs text-foreground-muted">Um valor pra campanha toda, a Meta divide entre os conjuntos</p></button>
            </div>
            {onde === "campanha" && <label className="flex items-center gap-2 mt-2 text-sm">R$ <input inputMode="decimal" className={`${campo} max-w-32`} value={verba} onChange={(e) => setVerba(e.target.value)} /> por dia</label>}
          </div>
          <label className="flex flex-col gap-1 text-sm font-semibold">Nome da campanha<input className={campo} value={nome} onChange={(e) => { setNome(e.target.value); setNomeMexido(true); }} /></label>
          {erro && <p className="text-sm text-red-500 flex gap-1.5"><TriangleAlert size={16} className="shrink-0 mt-0.5" />{erro}</p>}
          <button type="button" disabled={ocupado} onClick={criar} className="self-start px-5 py-3 rounded-xl bg-accent text-white font-semibold disabled:opacity-50 inline-flex items-center gap-2">{ocupado ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} Criar campanha (pausada) e seguir</button>
        </div>
      )}
    </Caixa>
  );
}

// ─────────────────────────────── 2. CONJUNTOS ───────────────────────────────
function TelaConjuntos(p: { clientId: string; molde: Molde; cidadePadrao: Local | null; raioPadrao: number; campanha: Campanha; conjuntos: Conjunto[]; criado: (c: Conjunto) => void; seguir: () => void }) {
  const cbo = !!p.campanha.cboCents;
  const [nome, setNome] = useState("");
  const [verba, setVerba] = useState(String(p.molde.orcamentoCents / 100));
  const [idadeMin, setIdadeMin] = useState(p.molde.idadeMin);
  const [idadeMax, setIdadeMax] = useState(p.molde.idadeMax);
  const [genero, setGenero] = useState(p.molde.genero);
  const [cidade, setCidade] = useState<Local | null>(p.cidadePadrao);
  const [raio, setRaio] = useState(p.raioPadrao);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  async function criar() {
    setErro(null);
    const n = nome.trim() ? (nome.trim().startsWith("[") ? nome.trim() : nomeDeConjunto(nome.trim())) : "";
    if (!n) return setErro("Dê um nome pro conjunto (ex.: SUV, Hatch, Hilux).");
    const cents = Math.round(Number(verba.replace(",", ".")) * 100);
    if (!cbo && !(cents >= 600)) return setErro("Verba do conjunto: no mínimo R$ 6 por dia.");
    setOcupado(true);
    const r = await criarConjuntoNaTela(p.clientId, { campanhaId: p.campanha.id, nome: n, orcamentoCents: cbo ? null : cents, idadeMin, idadeMax, genero, cidade, raioKm: raio });
    setOcupado(false);
    if (!r.ok) return setErro(explicar(r.erro));
    p.criado({ id: r.id, campanhaId: p.campanha.id, nome: n, ativo: false, orcamentoCents: cbo ? null : cents });
    if (r.avisos?.length) setErro(`✓ Criado. ${r.avisos.join(" ")}`);
    setNome("");
  }
  return (
    <div className="grid lg:grid-cols-[1fr_1.1fr] gap-4 items-start [&>*]:min-w-0">
      <Caixa titulo={`Conjuntos da campanha (${p.conjuntos.length})`} ajuda={p.campanha.nome}>
        {p.conjuntos.length === 0 && <p className="text-sm text-foreground-muted">Nenhum conjunto ainda. Crie ao lado — quantos quiser.</p>}
        {p.conjuntos.filter((c) => c.ativo).map((c) => (
          <div key={c.id} className="flex items-center gap-2 rounded-xl border-2 border-emerald-500/50 bg-emerald-500/5 p-3">
            <span className="min-w-0 flex-1"><span className="block font-semibold truncate">{c.nome}</span><span className="text-xs text-foreground-muted">{c.orcamentoCents ? `${reais(c.orcamentoCents)}/dia` : cbo ? "verba da campanha" : "—"}</span></span>
            <Status ativo />
          </div>
        ))}
        {p.conjuntos.some((c) => !c.ativo) && <p className="text-[11px] font-semibold uppercase tracking-wide text-foreground-muted mt-1">Pausados ({p.conjuntos.filter((c) => !c.ativo).length})</p>}
        {p.conjuntos.filter((c) => !c.ativo).map((c) => (
          <div key={c.id} className="flex items-center gap-2 rounded-lg border border-border px-2.5 py-1.5 opacity-60 text-sm">
            <span className="min-w-0 flex-1 truncate">{c.nome}</span>
            <span className="text-[11px] text-foreground-muted shrink-0">{c.orcamentoCents ? `${reais(c.orcamentoCents)}/dia` : ""}</span>
          </div>
        ))}
        <button type="button" disabled={p.conjuntos.length === 0} onClick={p.seguir} className="px-5 py-3 rounded-xl bg-accent text-white font-semibold disabled:opacity-40">Seguir pros anúncios →</button>
      </Caixa>
      <Caixa titulo="+ Novo conjunto" ajuda={p.conjuntos.length ? "Duplica um conjunto que já roda nesta campanha (mesmo WhatsApp e otimização) com o nome, a verba, o público e a cidade daqui." : "Campanha sem conjunto: este nasce do zero, pelo molde."}>
        <label className="flex flex-col gap-1 text-sm font-semibold">Nome<input className={campo} value={nome} placeholder="Ex.: SUV, Sedan, Hilux…" onChange={(e) => setNome(e.target.value)} /><span className="text-xs font-normal text-foreground-muted">Vira “{nome.trim() ? (nome.trim().startsWith("[") ? nome.trim() : nomeDeConjunto(nome.trim())) : "[Conj] [SUV]"}”</span></label>
        {cbo ? <p className="text-xs rounded-lg bg-surface-muted p-2.5">Verba: da campanha ({reais(p.campanha.cboCents!)}/dia, a Meta divide).</p> : <label className="flex items-center gap-2 text-sm font-semibold">Verba R$ <input inputMode="decimal" className={`${campo} max-w-28`} value={verba} onChange={(e) => setVerba(e.target.value)} /> por dia</label>}
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1 text-sm font-semibold">Idade mín.<input type="number" className={campo} value={idadeMin} onChange={(e) => setIdadeMin(Number(e.target.value))} /></label>
          <label className="flex flex-col gap-1 text-sm font-semibold">Idade máx.<input type="number" className={campo} value={idadeMax} onChange={(e) => setIdadeMax(Number(e.target.value))} /></label>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {(["todos", "homens", "mulheres"] as const).map((g) => <button key={g} type="button" onClick={() => setGenero(g)} className={`rounded-xl border py-2.5 text-sm font-semibold capitalize ${genero === g ? "border-accent bg-accent/10" : "border-border"}`}>{g}</button>)}
        </div>
        <div><p className="text-sm font-semibold mb-1">Onde mostrar</p><EscolherCidade clientId={p.clientId} cidade={cidade} raio={raio} mudar={(c, r) => { setCidade(c); setRaio(r); }} /></div>
        {erro && <p className="text-sm text-red-500 flex gap-1.5"><TriangleAlert size={16} className="shrink-0 mt-0.5" />{erro}</p>}
        <button type="button" disabled={ocupado} onClick={criar} className="px-5 py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-2">{ocupado ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />} Criar conjunto (pausado)</button>
      </Caixa>
    </div>
  );
}

// ─────────────────────────────── 3. ANÚNCIOS ───────────────────────────────
// Um botão escolhe o tipo: FOTO ÚNICA (cada foto um anúncio — mandou duas artes de formatos diferentes do mesmo carro, vira
// feed 1:1 + stories 9:16 sozinho), CARROSSEL (as fotos escolhidas juntas = um anúncio) ou VÍDEO (cada vídeo um anúncio).
type Tipo = "unica" | "carrossel" | "video";
type Midia = { chave: string; url: string; nomeArquivo: string; prop: number; hash: string | null; erro: string | null };
type Anuncio = {
  chave: string; tipo: Tipo; midias: Midia[]; video: { videoId: string; capaHash: string | null } | null; progresso: string | null;
  nome: string; legenda: string; conjuntoId: string; estado: "fila" | "subindo" | "ok" | "erro"; msg?: string; link?: string;
};

function proporcao(url: string): Promise<number> {
  return new Promise((ok) => { const i = new Image(); i.onload = () => ok(i.naturalWidth ? i.naturalHeight / i.naturalWidth : 1); i.onerror = () => ok(1); i.src = url; });
}
const raizArq = (n: string) => raiz(n).toLowerCase().replace(/\b(feed|story|stories|storie|reels?|quadrad[oa]|vertical|1x1|9x16|4x5)\b/g, "").replace(/\s+/g, " ").trim();

/** Foto única: junta em pares (feed + stories) as artes do mesmo carro — mesmo nome de arquivo, ou em sequência — de formatos diferentes. */
function agruparUnicas(ms: Midia[]): Midia[][] {
  const sobra = [...ms];
  const grupos: Midia[][] = [];
  while (sobra.length) {
    const a = sobra.shift()!;
    let j = sobra.findIndex((b) => raizArq(b.nomeArquivo) === raizArq(a.nomeArquivo) && raizArq(a.nomeArquivo) && parDeArtes([a, b]));
    if (j < 0 && sobra[0] && parDeArtes([a, sobra[0]]) && !sobra.slice(1).some((c) => raizArq(c.nomeArquivo) === raizArq(sobra[0].nomeArquivo) && raizArq(c.nomeArquivo))) j = 0;
    grupos.push(j >= 0 ? [a, sobra.splice(j, 1)[0]] : [a]);
  }
  return grupos;
}

function TelaAnuncios({ clientId, contaMeta, conjuntos }: { clientId: string; contaMeta: string; conjuntos: Conjunto[] }) {
  const [tipo, setTipo] = useState<Tipo>("unica");
  const [anuncios, setAnuncios] = useState<Anuncio[]>([]);
  const [extra, setExtra] = useState("");
  const [rodando, setRodando] = useState(false);
  const [escrevendo, setEscrevendo] = useState<Set<string>>(new Set());
  const input = useRef<HTMLInputElement>(null);
  const padrao = conjuntos.length === 1 ? conjuntos[0].id : "";
  const muda = (chave: string, m: Partial<Anuncio>) => setAnuncios((l) => l.map((a) => (a.chave === chave ? { ...a, ...m } : a)));
  const mudaMidia = (chave: string, m: Partial<Midia>) => setAnuncios((l) => l.map((a) => ({ ...a, midias: a.midias.map((x) => (x.chave === chave ? { ...x, ...m } : x)) })));
  const novoId = () => `${Date.now()}-${Math.random()}`;

  async function escrever(alvos: Anuncio[]) {
    const fila = [...alvos];
    await Promise.all([0, 1, 2].map(async () => {
      for (let a = fila.shift(); a; a = fila.shift()) {
        const chave = a.chave;
        setEscrevendo((s) => new Set(s).add(chave));
        const r = await gerarLegenda(clientId, `${a.nome.trim()}${extra.trim() ? `. ${extra.trim()}` : ""}`, "").catch(() => ({ ok: false as const, erro: "Falhou." }));
        setEscrevendo((s) => { const n = new Set(s); n.delete(chave); return n; });
        muda(chave, r.ok && "legenda" in r && r.legenda ? { legenda: r.legenda, msg: undefined } : { msg: `IA: ${("erro" in r && r.erro) || "não escreveu"}` });
      }
    }));
  }

  async function subirFoto(m: Midia, arq: File) {
    const fd = new FormData();
    fd.set("clientId", clientId);
    fd.set("foto", arq);
    const r = await Promise.race([subirFotoDaLoja(fd), new Promise<{ ok: false; erro: string }>((res) => setTimeout(() => res({ ok: false, erro: "Demorou demais." }), 90_000))]).catch(() => ({ ok: false as const, erro: "Falhou a subida." }));
    mudaMidia(m.chave, r.ok && "hash" in r && r.hash ? { hash: r.hash } : { erro: ("erro" in r && r.erro) || "Falhou." });
  }

  async function adicionar(lista: FileList | null) {
    if (!lista?.length) return;
    const arqs = [...lista];
    if (tipo === "video") {
      const novos = arqs.filter((a) => a.type.startsWith("video/")).map((arq) => ({ arq, a: { chave: novoId(), tipo: "video" as Tipo, midias: [], video: null, progresso: "na fila", nome: "", legenda: "", conjuntoId: padrao, estado: "fila" as const } }));
      setAnuncios((l) => [...l, ...novos.map((n) => n.a)]);
      for (const n of novos) {
        const r = await subirVideoPelaTela({ clientId, contaMeta, arquivo: n.arq, progresso: (pct) => muda(n.a.chave, { progresso: `subindo ${pct}%` }) });
        if (!r.ok) { muda(n.a.chave, { progresso: null, msg: r.erro, estado: "erro" }); continue; }
        let capaHash = r.video.capaHash;
        if (!capaHash) {
          const capa = await quadroDoVideo(n.arq).catch(() => null);
          if (capa) { const fd = new FormData(); fd.set("clientId", clientId); fd.set("foto", new File([capa], "capa.jpg", { type: "image/jpeg" })); capaHash = (await subirFotoDaLoja(fd)).hash ?? null; }
        }
        muda(n.a.chave, { video: { videoId: r.video.videoId, capaHash }, progresso: null, estado: "fila", msg: undefined });
      }
      return;
    }
    const fotos = arqs.filter((a) => a.type.startsWith("image/"));
    const midias: { m: Midia; arq: File }[] = await Promise.all(fotos.map(async (arq) => { const url = URL.createObjectURL(arq); return { arq, m: { chave: novoId(), url, nomeArquivo: arq.name, prop: await proporcao(url), hash: null, erro: null } }; }));
    const grupos = tipo === "carrossel" ? [midias.map((x) => x.m)] : agruparUnicas(midias.map((x) => x.m));
    const novos: Anuncio[] = grupos.map((g) => ({ chave: novoId(), tipo, midias: g, video: null, progresso: null, nome: "", legenda: "", conjuntoId: padrao, estado: "fila" }));
    setAnuncios((l) => [...l, ...novos]);
    const fila = [...midias];
    await Promise.all([0, 1, 2].map(async () => { for (let x = fila.shift(); x; x = fila.shift()) await subirFoto(x.m, x.arq); }));
  }

  const abertos = anuncios.filter((a) => a.estado !== "ok");
  const pronto = (a: Anuncio) => (a.tipo === "video" ? !!a.video : a.midias.length > 0 && a.midias.every((m) => m.hash));
  const falta = abertos.some((a) => a.nome.trim().length < 2) ? "Escreva o título de cada anúncio." : abertos.some((a) => !pronto(a)) ? "Esperando as fotos/vídeos subirem…" : abertos.some((a) => !a.conjuntoId) ? "Escolha o conjunto de cada anúncio." : escrevendo.size ? "Esperando a IA…" : abertos.some((a) => a.legenda.trim().length < 10) ? "Falta legenda — clique em Escrever com IA." : null;
  const semLegenda = abertos.filter((a) => a.nome.trim().length >= 2 && !a.legenda.trim());
  const porConjunto = useMemo(() => conjuntos.map((c) => ({ c, n: anuncios.filter((a) => a.conjuntoId === c.id).length })), [conjuntos, anuncios]);

  async function subirTodos() {
    setRodando(true);
    for (const a of anuncios.filter((x) => x.estado !== "ok")) {
      const nome = a.nome.trim();
      muda(a.chave, { estado: "subindo", msg: undefined, nome });
      const par = a.tipo === "unica" && a.midias.length === 2 ? parDeArtes(a.midias) : null;
      const criar = () => criarAnuncioNovo({
        clientId, carro: nome, titulo: nome, legenda: a.legenda.trim(),
        hashes: par ? [par.feed.hash!] : a.midias.map((m) => m.hash!), video: a.video, cidade: null, raioKm: null, adsetId: a.conjuntoId,
        posicionamento: par ? { feed: par.feed.hash!, stories: par.stories.hash! } : null,
      }).catch((e) => ({ ok: false as const, erro: String(e).slice(0, 150) }));
      let r = await criar();
      // Lote grande: a Meta às vezes pede pra esperar. Espera e tenta de novo, até 3 vezes.
      for (let t = 1; !r.ok && t <= 3 && /limit|too many|rate|#17|#4\b|#80004|tempor|timeout|demor|unexpected/i.test(r.erro); t++) {
        muda(a.chave, { msg: `A Meta pediu pra esperar — tentando de novo em ${t * 30}s…` });
        await new Promise((ok) => setTimeout(ok, t * 30_000));
        r = await criar();
      }
      muda(a.chave, r.ok ? { estado: "ok", link: r.link, msg: r.avisos.join(" ") || undefined } : { estado: "erro", msg: explicar(r.erro) });
    }
    setRodando(false);
  }

  const TIPOS: [Tipo, string, string][] = [["unica", "🖼️ Foto única", "Cada foto um anúncio. Duas artes do mesmo carro (quadrada + em pé) viram feed + stories sozinhas"], ["carrossel", "🎠 Carrossel", "As fotos que você escolher juntas viram UM anúncio"], ["video", "🎬 Vídeo", "Cada vídeo um anúncio"]];
  const rotulo = (a: Anuncio) => (a.tipo === "video" ? "🎬 Vídeo" : a.tipo === "carrossel" ? `🎠 Carrossel · ${a.midias.length} fotos` : a.midias.length === 2 ? "🖼️ Feed + Stories" : "🖼️ Foto única");

  return (
    <div className="flex flex-col gap-4">
      <Caixa titulo="3. Anúncios" ajuda="Escolha o tipo e adicione os arquivos. Depois escolha o conjunto de cada anúncio.">
        <div className="grid grid-cols-3 gap-2">
          {TIPOS.map(([v, t]) => <button key={v} type="button" onClick={() => setTipo(v)} className={`rounded-xl border p-3 font-semibold text-sm sm:text-base ${tipo === v ? "border-accent bg-accent/10 ring-2 ring-accent/30" : "border-border"}`}>{t}</button>)}
        </div>
        <p className="text-xs text-foreground-muted -mt-1">{TIPOS.find((x) => x[0] === tipo)![2]}</p>
        <button type="button" onClick={() => input.current?.click()} className="rounded-2xl border-2 border-dashed border-border hover:border-accent p-6 flex flex-col items-center gap-1.5 text-foreground-muted">
          <ImagePlus size={28} /><span className="font-semibold text-foreground">{tipo === "video" ? "Adicionar vídeos" : tipo === "carrossel" ? "Escolher as fotos do carrossel" : "Adicionar fotos"}</span><span className="text-xs">pode selecionar várias de uma vez</span>
        </button>
        <input key={tipo} ref={input} type="file" accept={tipo === "video" ? "video/*" : "image/*"} multiple hidden onChange={(e) => { void adicionar(e.target.files); e.target.value = ""; }} />
        <label className="flex flex-col gap-1 text-sm font-semibold">Informação extra pra IA (opcional)<textarea rows={2} className={campo} value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="Ex.: Torra Torra — preços abaixo da FIPE, só este mês" /><span className="text-xs font-normal text-foreground-muted">Escreva o título de cada anúncio: a IA gera a legenda a partir dele + os dados da loja.</span></label>
        {anuncios.length > 0 && (
          <div className="flex flex-wrap gap-2 items-center">
            <button type="button" disabled={semLegenda.length === 0 || escrevendo.size > 0} onClick={() => void escrever(semLegenda)} className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white font-semibold disabled:opacity-40 inline-flex items-center gap-2 text-sm">
              {escrevendo.size > 0 ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />} {escrevendo.size > 0 ? `IA escrevendo… (${escrevendo.size})` : semLegenda.length ? `Escrever ${semLegenda.length} legenda(s) com IA` : "Legendas escritas ✓"}
            </button>
            {conjuntos.length > 1 && (
              <select className={`${campo} max-w-xs`} value="" onChange={(e) => e.target.value && setAnuncios((l) => l.map((a) => (a.estado === "ok" ? a : { ...a, conjuntoId: e.target.value })))}>
                <option value="">Pôr todos no conjunto…</option>{conjuntos.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </select>
            )}
          </div>
        )}
      </Caixa>

      {anuncios.length > 0 && (
        <div className="sticky top-2 z-30 rounded-2xl border border-border bg-surface/95 backdrop-blur p-3 flex flex-col sm:flex-row sm:items-center gap-2 shadow-lg">
          <p className="text-xs text-foreground-muted flex-1">{porConjunto.filter((x) => x.n).map((x) => `${x.c.nome}: ${x.n}`).join(" · ") || "Nenhum anúncio com conjunto ainda"}</p>
          {falta && abertos.length > 0 && <p className="text-xs text-amber-600 dark:text-amber-400">{falta}</p>}
          <button type="button" disabled={rodando || !!falta || abertos.length === 0} onClick={subirTodos} className="px-5 py-3 rounded-xl bg-accent text-white font-semibold disabled:opacity-40 inline-flex items-center justify-center gap-2">
            {rodando ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} {abertos.length === 0 ? "Tudo criado ✓" : `Criar ${abertos.length} anúncio(s) pausado(s)`}
          </button>
        </div>
      )}

      {anuncios.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {anuncios.map((a) => (
            <div key={a.chave} className={`rounded-2xl border bg-surface overflow-hidden flex flex-col ${a.estado === "ok" ? "border-emerald-500/60" : a.estado === "erro" ? "border-red-500/60" : "border-border"}`}>
              <div className="relative bg-surface-muted">
                {a.tipo === "video" ? (
                  <div className="aspect-[4/3] flex items-center justify-center text-sm text-foreground-muted">{a.progresso ? <span className="flex gap-1 items-center"><Loader2 size={14} className="animate-spin" /> {a.progresso}</span> : a.video ? "🎬 vídeo pronto" : "—"}</div>
                ) : (
                  <div className={`grid gap-0.5 ${a.midias.length > 1 ? "grid-cols-2" : ""}`}>
                    {a.midias.slice(0, 4).map((m) => (
                      <div key={m.chave} className="relative aspect-[4/3]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={m.url} alt="" className="w-full h-full object-cover" />
                        {!m.hash && !m.erro && <span className="absolute inset-0 bg-black/40 flex items-center justify-center text-white"><Loader2 size={14} className="animate-spin" /></span>}
                        {m.erro && <span className="absolute inset-x-0 bottom-0 bg-red-600 text-white text-[10px] p-1">{m.erro}</span>}
                      </div>
                    ))}
                  </div>
                )}
                <span className="absolute top-2 left-2 text-[11px] font-bold px-2 py-0.5 rounded-full bg-black/65 text-white">{rotulo(a)}</span>
                {a.estado !== "ok" && <button type="button" onClick={() => setAnuncios((l) => l.filter((x) => x.chave !== a.chave))} className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/60 text-white" aria-label="Tirar"><Trash2 size={14} /></button>}
              </div>
              <div className="p-3 flex flex-col gap-2">
                <label className="flex flex-col gap-1 text-xs font-semibold">Título do anúncio *
                  <input className={`${campo} ${a.nome.trim().length < 2 && a.estado !== "ok" ? "border-amber-500" : ""}`} value={a.nome} disabled={a.estado === "ok"} onChange={(e) => muda(a.chave, { nome: e.target.value })}
                    // Saiu do campo com título e sem legenda: a IA escreve a legenda a partir do título.
                    onBlur={(e) => { if (e.target.value.trim().length >= 2 && !a.legenda.trim() && !escrevendo.has(a.chave)) void escrever([{ ...a, nome: e.target.value }]); }}
                    placeholder="Ex.: T-Cross Comfortline 200 TSI 2025" />
                </label>
                <select className={campo} value={a.conjuntoId} disabled={a.estado === "ok"} onChange={(e) => muda(a.chave, { conjuntoId: e.target.value })}>
                  <option value="">Qual conjunto?</option>{conjuntos.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
                <textarea rows={5} className={`${campo} text-xs`} value={a.legenda} disabled={a.estado === "ok" || escrevendo.has(a.chave)} placeholder={escrevendo.has(a.chave) ? "IA escrevendo…" : a.nome.trim().length >= 2 ? "Legenda (a IA escreve do título)" : "Escreva o título primeiro — a legenda sai dele"} onChange={(e) => muda(a.chave, { legenda: e.target.value })} />
                {a.estado !== "ok" && <button type="button" disabled={a.nome.trim().length < 2 || escrevendo.has(a.chave)} onClick={() => void escrever([a])} className="self-start text-xs font-semibold text-violet-600 dark:text-violet-400 inline-flex items-center gap-1 disabled:opacity-40">{escrevendo.has(a.chave) ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />} {a.legenda.trim() ? "Reescrever com IA" : "Escrever com IA"}</button>}
                {a.estado === "subindo" && <p className="text-xs text-accent flex gap-1 items-center"><Loader2 size={12} className="animate-spin" /> criando anúncio…</p>}
                {a.estado === "ok" && <p className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold flex gap-1 items-center"><Check size={12} /> Criado (pausado) {a.link && <a href={a.link} target="_blank" rel="noreferrer" className="underline inline-flex items-center gap-0.5">ver <ExternalLink size={10} /></a>}</p>}
                {a.msg && <p className={`text-xs ${a.estado === "erro" ? "text-red-500" : "text-foreground-muted"}`}>{a.msg}</p>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
