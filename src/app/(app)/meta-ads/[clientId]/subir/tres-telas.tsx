"use client";

import { useMemo, useRef, useState } from "react";
import { Check, ExternalLink, Sparkles, ImagePlus, Loader2, Plus, Trash2, TriangleAlert } from "lucide-react";
import { gerarLegenda } from "@/lib/actions/rascunho";
import { criarAnuncioNovo, criarCampanhaNaTela, criarConjuntoNaTela, subirFotoDaLoja } from "@/lib/actions/anuncio-pelo-molde";
import { nomeDeCampanha, nomeDeConjunto } from "@/lib/meta/nomes-padrao";
import { EscolherCidade } from "../anuncio-novo/assistente";

type Campanha = { id: string; nome: string; ativa: boolean; cboCents: number | null };
type Conjunto = { id: string; campanhaId: string | null; nome: string; ativo: boolean; orcamentoCents: number | null };
type Local = { chave: string; nome: string };
type Molde = { orcamentoCents: number; idadeMin: number; idadeMax: number; genero: string; raioKm: number; objetivo: string };
type Foto = { chave: string; url: string; nomeArquivo: string; hash: string | null; erroFoto: string | null; nome: string; legenda: string | null; conjuntoId: string; estado: "fila" | "subindo" | "ok" | "erro"; msg?: string; link?: string };

const campo = "w-full px-3 py-2.5 rounded-xl border border-border bg-background text-base sm:text-sm";
const reais = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const raiz = (n: string) => n.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);

export function TresTelas(p: { clientId: string; loja: string; molde: Molde; cidadePadrao: Local | null; raioPadrao: number; campanhas: Campanha[]; conjuntos: Conjunto[] }) {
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
      {passo === 3 && campanha && <TelaAnuncios clientId={p.clientId} conjuntos={daCampanha} />}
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
          {p.campanhas.map((c) => (
            <button key={c.id} type="button" onClick={() => p.escolher(c.id)} className={`flex items-center gap-3 rounded-xl border p-3 text-left hover:bg-surface-muted ${p.escolhida === c.id ? "border-accent bg-accent/5" : "border-border"}`}>
              <span className="min-w-0 flex-1"><span className="block font-semibold truncate">{c.nome}</span><span className="text-xs text-foreground-muted">{c.cboCents ? `Orçamento na campanha (CBO) · ${reais(c.cboCents)}/dia` : "Orçamento nos conjuntos (ABO)"}</span></span>
              <Status ativo={c.ativa} />
            </button>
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
    if (!r.ok) return setErro(r.erro);
    p.criado({ id: r.id, campanhaId: p.campanha.id, nome: n, ativo: false, orcamentoCents: cbo ? null : cents });
    setNome("");
  }
  return (
    <div className="grid lg:grid-cols-[1fr_1.1fr] gap-4 items-start [&>*]:min-w-0">
      <Caixa titulo={`Conjuntos da campanha (${p.conjuntos.length})`} ajuda={p.campanha.nome}>
        {p.conjuntos.length === 0 && <p className="text-sm text-foreground-muted">Nenhum conjunto ainda. Crie ao lado — quantos quiser.</p>}
        {p.conjuntos.map((c) => (
          <div key={c.id} className="flex items-center gap-2 rounded-xl border border-border p-3">
            <span className="min-w-0 flex-1"><span className="block font-semibold truncate">{c.nome}</span><span className="text-xs text-foreground-muted">{c.orcamentoCents ? `${reais(c.orcamentoCents)}/dia` : cbo ? "verba da campanha" : "—"}</span></span>
            <Status ativo={c.ativo} />
          </div>
        ))}
        <button type="button" disabled={p.conjuntos.length === 0} onClick={p.seguir} className="px-5 py-3 rounded-xl bg-accent text-white font-semibold disabled:opacity-40">Seguir pros anúncios →</button>
      </Caixa>
      <Caixa titulo="+ Novo conjunto" ajuda="Só o conjunto, sem foto. Crie um, ajuste e crie o próximo.">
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
function TelaAnuncios({ clientId, conjuntos }: { clientId: string; conjuntos: Conjunto[] }) {
  const [fotos, setFotos] = useState<Foto[]>([]);
  const [legenda, setLegenda] = useState("");
  const [rodando, setRodando] = useState(false);
  const [escrevendo, setEscrevendo] = useState<Set<string>>(new Set());

  // A IA escreve a legenda de cada anúncio pelo NOME (o carro) e pela loja (cidade, rodapé com endereço/WhatsApp e o jeito
  // das legendas que a loja já usou). O texto geral entra como informação extra (promoção, condição…).
  async function escrever(alvos: Foto[]) {
    const fila = [...alvos];
    await Promise.all([0, 1, 2].map(async () => {
      for (let f = fila.shift(); f; f = fila.shift()) {
        const chave = f.chave;
        setEscrevendo((s) => new Set(s).add(chave));
        const r = await gerarLegenda(clientId, `${f.nome.trim()}${legenda.trim() ? `. ${legenda.trim()}` : ""}`, "").catch(() => ({ ok: false as const, erro: "Falhou." }));
        setEscrevendo((s) => { const n = new Set(s); n.delete(chave); return n; });
        muda(chave, r.ok && "legenda" in r && r.legenda ? { legenda: r.legenda } : { msg: `IA: ${("erro" in r && r.erro) || "não escreveu"}` });
      }
    }));
  }
  const semLegenda = fotos.filter((f) => f.estado !== "ok" && f.nome.trim().length >= 2 && !f.legenda?.trim());
  const input = useRef<HTMLInputElement>(null);
  const muda = (chave: string, m: Partial<Foto>) => setFotos((l) => l.map((f) => (f.chave === chave ? { ...f, ...m } : f)));
  const padrao = conjuntos.length === 1 ? conjuntos[0].id : "";

  async function adicionar(lista: FileList | null) {
    if (!lista) return;
    const novas: { f: Foto; arq: File }[] = [...lista].filter((a) => a.type.startsWith("image/")).map((arq) => ({
      arq,
      f: { chave: `${Date.now()}-${Math.random()}`, url: URL.createObjectURL(arq), nomeArquivo: arq.name, hash: null, erroFoto: null, nome: raiz(arq.name), legenda: null, conjuntoId: padrao, estado: "fila" },
    }));
    setFotos((l) => [...l, ...novas.map((n) => n.f)]);
    // Já pede as legendas pra IA (pelo nome que veio do arquivo) enquanto as fotos sobem; dá pra corrigir o nome e reescrever.
    void escrever(novas.map((n) => n.f).filter((f) => f.nome.trim().length >= 2));
    // Sobe pra biblioteca da conta, 3 de cada vez.
    const fila = [...novas];
    await Promise.all([0, 1, 2].map(async () => {
      for (let n = fila.shift(); n; n = fila.shift()) {
        const fd = new FormData();
        fd.set("clientId", clientId);
        fd.set("foto", n.arq);
        const r = await Promise.race([subirFotoDaLoja(fd), new Promise<{ ok: false; erro: string }>((res) => setTimeout(() => res({ ok: false, erro: "Demorou demais. Tira e põe de novo." }), 90_000))]).catch(() => ({ ok: false as const, erro: "Falhou a subida." }));
        muda(n.f.chave, r.ok && "hash" in r && r.hash ? { hash: r.hash } : { erroFoto: ("erro" in r && r.erro) || "Falhou." });
      }
    }));
  }

  const prontas = fotos.filter((f) => f.estado !== "ok");
  const falta = prontas.find((f) => !f.hash) ? "Esperando as fotos subirem…" : prontas.find((f) => !f.conjuntoId) ? "Escolha o conjunto de cada anúncio." : (escrevendo.size > 0 ? "Esperando a IA…" : prontas.some((f) => (f.legenda?.trim() ?? "").length < 10) ? "Falta legenda — clique em Escrever legendas com IA." : null);
  const porConjunto = useMemo(() => conjuntos.map((c) => ({ c, n: fotos.filter((f) => f.conjuntoId === c.id).length })), [conjuntos, fotos]);

  async function subirTodos() {
    setRodando(true);
    let i = 0;
    for (const f of fotos.filter((x) => x.estado !== "ok")) {
      i++;
      // Sem nome (ou nome de arquivo tipo "1.jpg"): vira "<conjunto> 01", "<conjunto> 02"…
      const conj = conjuntos.find((c) => c.id === f.conjuntoId)?.nome.replace(/^\[Conj\]\s*/i, "").replace(/[[\]]/g, "").trim() || "Anúncio";
      const nome = f.nome.trim().length >= 2 ? f.nome.trim() : `${conj} ${String(i).padStart(2, "0")}`;
      muda(f.chave, { estado: "subindo", msg: undefined, nome });
      const criar = () => criarAnuncioNovo({ clientId, carro: nome, titulo: f.nome.trim().length >= 2 ? nome : null, legenda: (f.legenda ?? "").trim(), hashes: [f.hash!], video: null, cidade: null, raioKm: null, adsetId: f.conjuntoId }).catch((e) => ({ ok: false as const, erro: String(e).slice(0, 150) }));
      let r = await criar();
      // Muitos anúncios seguidos: a Meta às vezes pede pra esperar (limite de chamadas). Espera e tenta de novo, até 3 vezes.
      for (let t = 1; !r.ok && t <= 3 && /limit|too many|rate|#17|#4\b|#80004|tempor|timeout|demor|unexpected/i.test(r.erro); t++) {
        muda(f.chave, { msg: `A Meta pediu pra esperar — tentando de novo em ${t * 30}s…` });
        await new Promise((ok) => setTimeout(ok, t * 30_000));
        r = await criar();
      }
      muda(f.chave, r.ok ? { estado: "ok", link: r.link, msg: r.avisos.join(" ") || undefined } : { estado: "erro", msg: r.erro });
    }
    setRodando(false);
  }

  return (
    <div className="flex flex-col gap-4">
      <Caixa titulo="3. Anúncios" ajuda="Cada foto vira um anúncio. Escolha em qual conjunto cada um entra.">
        <button type="button" onClick={() => input.current?.click()} className="rounded-2xl border-2 border-dashed border-border hover:border-accent p-6 flex flex-col items-center gap-1.5 text-foreground-muted">
          <ImagePlus size={28} /><span className="font-semibold text-foreground">Adicionar fotos</span><span className="text-xs">pode selecionar várias de uma vez</span>
        </button>
        <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => { void adicionar(e.target.files); e.target.value = ""; }} />
        <label className="flex flex-col gap-1 text-sm font-semibold">Informação extra pra IA (opcional)<textarea rows={2} className={campo} value={legenda} onChange={(e) => setLegenda(e.target.value)} placeholder="Ex.: Torra Torra — preços abaixo da FIPE, só este mês" /><span className="text-xs font-normal text-foreground-muted">A IA escreve a legenda de cada anúncio pelo nome dele + os dados da loja. Isso aqui entra em todas.</span></label>
        {fotos.length > 0 && (
          <button type="button" disabled={semLegenda.length === 0 || escrevendo.size > 0} onClick={() => void escrever(semLegenda)} className="self-start px-4 py-3 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white font-semibold disabled:opacity-40 inline-flex items-center gap-2">
            {escrevendo.size > 0 ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />} {escrevendo.size > 0 ? `Escrevendo… (${escrevendo.size})` : semLegenda.length ? `Escrever ${semLegenda.length} legenda(s) com IA` : "Todas as legendas escritas ✓"}
          </button>
        )}
        {fotos.length > 1 && conjuntos.length > 1 && (
          <label className="flex items-center gap-2 text-sm flex-wrap">Pôr todos no conjunto:
            <select className={`${campo} max-w-xs`} value="" onChange={(e) => e.target.value && setFotos((l) => l.map((f) => (f.estado === "ok" ? f : { ...f, conjuntoId: e.target.value })))}>
              <option value="">escolher…</option>{conjuntos.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </label>
        )}
      </Caixa>

      {fotos.length > 0 && (
        <div className="sticky top-2 z-30 rounded-2xl border border-border bg-surface/95 backdrop-blur p-3 flex flex-col sm:flex-row sm:items-center gap-2 shadow-lg">
          <p className="text-xs text-foreground-muted flex-1">{porConjunto.filter((x) => x.n).map((x) => `${x.c.nome}: ${x.n}`).join(" · ") || "Nenhum anúncio com conjunto ainda"}</p>
          {falta && prontas.length > 0 && <p className="text-xs text-amber-600 dark:text-amber-400">{falta}</p>}
          <button type="button" disabled={rodando || !!falta || prontas.length === 0} onClick={subirTodos} className="px-5 py-3 rounded-xl bg-accent text-white font-semibold disabled:opacity-40 inline-flex items-center justify-center gap-2">
            {rodando ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} {prontas.length === 0 ? "Tudo criado ✓" : `Criar ${prontas.length} anúncio(s) pausado(s)`}
          </button>
        </div>
      )}
      {fotos.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
          {fotos.map((f) => (
            <div key={f.chave} className={`rounded-2xl border bg-surface overflow-hidden flex flex-col ${f.estado === "ok" ? "border-emerald-500/60" : f.estado === "erro" ? "border-red-500/60" : "border-border"}`}>
              <div className="relative aspect-[4/3] bg-surface-muted">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.url} alt="" className="w-full h-full object-cover" />
                {!f.hash && !f.erroFoto && <span className="absolute inset-0 bg-black/40 flex items-center justify-center text-white text-xs gap-1"><Loader2 size={14} className="animate-spin" /> subindo foto…</span>}
                {f.estado !== "ok" && <button type="button" onClick={() => setFotos((l) => l.filter((x) => x.chave !== f.chave))} className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/60 text-white" aria-label="Tirar"><Trash2 size={14} /></button>}
              </div>
              <div className="p-3 flex flex-col gap-2">
                <input className={campo} value={f.nome} disabled={f.estado === "ok"} onChange={(e) => muda(f.chave, { nome: e.target.value })} placeholder="Nome (opcional)" />
                <select className={campo} value={f.conjuntoId} disabled={f.estado === "ok"} onChange={(e) => muda(f.chave, { conjuntoId: e.target.value })}>
                  <option value="">Qual conjunto?</option>{conjuntos.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
                <textarea rows={5} className={`${campo} text-xs`} value={f.legenda ?? ""} disabled={f.estado === "ok" || escrevendo.has(f.chave)} placeholder={escrevendo.has(f.chave) ? "IA escrevendo…" : "Legenda deste anúncio"} onChange={(e) => muda(f.chave, { legenda: e.target.value })} />
                {f.estado !== "ok" && <button type="button" disabled={f.nome.trim().length < 2 || escrevendo.has(f.chave)} onClick={() => void escrever([f])} className="self-start text-xs font-semibold text-violet-600 dark:text-violet-400 inline-flex items-center gap-1 disabled:opacity-40">{escrevendo.has(f.chave) ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />} {f.legenda?.trim() ? "Reescrever com IA" : "Escrever com IA"}</button>}
                {f.erroFoto && <p className="text-xs text-red-500">{f.erroFoto}</p>}
                {f.estado === "subindo" && <p className="text-xs text-accent flex gap-1 items-center"><Loader2 size={12} className="animate-spin" /> criando anúncio…</p>}
                {f.estado === "ok" && <p className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold flex gap-1 items-center"><Check size={12} /> Anúncio criado (pausado) {f.link && <a href={f.link} target="_blank" rel="noreferrer" className="underline inline-flex items-center gap-0.5">ver <ExternalLink size={10} /></a>}</p>}
                {f.msg && <p className={`text-xs ${f.estado === "erro" ? "text-red-500" : "text-foreground-muted"}`}>{f.msg}</p>}
              </div>
            </div>
          ))}
        </div>
      )}

    </div>
  );
}
