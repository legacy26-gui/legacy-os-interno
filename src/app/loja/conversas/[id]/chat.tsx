"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Calculator, Camera, Car, Mic, Paperclip, Send, Square, Trash2, X, Zap } from "lucide-react";
import { assumirLead, enviarNoChat, mensagensDoChat, simularFinanciamento } from "@/lib/actions/loja";

type Msg = Awaited<ReturnType<typeof mensagensDoChat>>[number] & { pendente?: boolean; falhou?: string };
type CarroDoEstoque = { id: string; titulo: string; precoCents: number | null; foto: string | null; ano: number | null; url: string };

// Acha no estoque o carro que o cliente quer, pelas palavras do "carro de interesse" (ou da última mensagem).
function carroDoInteresse(carros: CarroDoEstoque[], texto: string): CarroDoEstoque | null {
  const palavras = texto.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
  if (!palavras.length) return null;
  let melhor: CarroDoEstoque | null = null, nota = 0;
  for (const c of carros) {
    const t = c.titulo.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const n = palavras.filter((w) => t.includes(w)).length;
    if (n > nota) { nota = n; melhor = c; }
  }
  return melhor;
}

const R = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const hora = (s: string) => new Date(s).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
const dia = (s: string) => new Date(s).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "long" });
const RAPIDAS = [
  "Oi! Tudo bem? Aqui é da loja, vi que você se interessou no carro. Posso te ajudar?",
  "Esse carro ainda está disponível! Quer vir ver pessoalmente? Qual o melhor dia pra você?",
  "Consigo fazer uma simulação de financiamento pra você. Me passa seu CPF e data de nascimento?",
  "Aceitamos seu carro na troca! Me manda o modelo, ano e quilometragem que eu te passo uma avaliação.",
  "Te mando a localização da loja. Estamos te esperando!",
];

// Comprime a foto no aparelho antes de mandar (≤1280px, JPEG) — fica leve no 4G.
async function comprimir(f: File): Promise<string> {
  const url = URL.createObjectURL(f);
  const img = await new Promise<HTMLImageElement>((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = erro; i.src = url; });
  const k = Math.min(1, 1280 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(url);
  return c.toDataURL("image/jpeg", 0.8);
}
const paraDataUrl = (b: Blob) => new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.readAsDataURL(b); });

export function Chat(p: { id: string; nome: string; telefone: string | null; carro: string; valorCents: number; vendedor: string | null; eu: string; carros: CarroDoEstoque[]; semDono: boolean }) {
  const [semDono, setSemDono] = useState(p.semDono);
  const [dispensado, setDispensado] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [texto, setTexto] = useState("");
  const [painel, setPainel] = useState<null | "rapidas" | "carros" | "simular">(null);
  const [foto, setFoto] = useState<string | null>(null);
  const [gravando, setGravando] = useState(0);
  const rec = useRef<MediaRecorder | null>(null);
  const partes = useRef<Blob[]>([]);
  const cancelar = useRef(false);
  const fim = useRef<HTMLDivElement>(null);
  const ultimo = useRef<string | null>(null);

  const buscar = useCallback(async () => {
    const novas = await mensagensDoChat(p.id, ultimo.current);
    if (novas.length) {
      ultimo.current = novas[novas.length - 1].em;
      setMsgs((v) => [...v.filter((m) => !m.pendente && !novas.some((n) => n.id === m.id)), ...novas, ...v.filter((m) => m.pendente)]);
    }
  }, [p.id]);
  useEffect(() => { buscar(); const t = setInterval(buscar, 4000); return () => clearInterval(t); }, [buscar]);
  useEffect(() => { fim.current?.scrollIntoView({ block: "end" }); }, [msgs.length]);

  async function mandar(d: { texto?: string; imagem?: string; audio?: string; legenda?: string }) {
    const tmp: Msg = { id: `tmp${Date.now()}`, de: "loja", texto: d.legenda ?? d.texto ?? "", via: "whatsapp", midiaUrl: d.imagem ?? d.audio ?? null, midiaTipo: d.imagem ? "imagem" : d.audio ? "audio" : null, autor: p.eu, em: new Date().toISOString(), pendente: true };
    setMsgs((v) => [...v, tmp]);
    const r = await enviarNoChat(p.id, d);
    if (!r.ok) setMsgs((v) => v.map((m) => (m.id === tmp.id ? { ...m, falhou: r.erro } : m)));
    else { setMsgs((v) => v.filter((m) => m.id !== tmp.id)); await buscar(); }
  }

  function enviarTexto() {
    const t = texto.trim();
    if (foto) { mandar({ imagem: foto, legenda: t }); setFoto(null); setTexto(""); return; }
    if (!t) return;
    setTexto(""); mandar({ texto: t });
  }

  async function gravar() {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      const tipo = ["audio/ogg;codecs=opus", "audio/webm;codecs=opus", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
      const m = new MediaRecorder(s, tipo ? { mimeType: tipo } : undefined);
      partes.current = []; cancelar.current = false;
      m.ondataavailable = (e) => partes.current.push(e.data);
      m.onstop = async () => {
        s.getTracks().forEach((t) => t.stop());
        setGravando(0);
        if (cancelar.current || !partes.current.length) return;
        mandar({ audio: await paraDataUrl(new Blob(partes.current, { type: m.mimeType })) });
      };
      m.start(); rec.current = m;
      const inicio = Date.now();
      setGravando(1);
      const t = setInterval(() => { if (rec.current?.state !== "recording") return clearInterval(t); setGravando(Math.max(1, Math.round((Date.now() - inicio) / 1000))); }, 500);
    } catch { alert("Libera o microfone no navegador pra gravar áudio."); }
  }
  const parar = (descartar = false) => { cancelar.current = descartar; rec.current?.stop(); rec.current = null; };

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#efeae2] dark:bg-zinc-950">
      {/* Topo da conversa */}
      <header className="flex items-center gap-3 px-3 py-2.5 bg-black text-white border-b-2 border-yellow-400">
        <Link href="/loja/conversas" className="lg:hidden p-1 -ml-1" aria-label="Voltar"><ArrowLeft size={22} /></Link>
        <div className="min-w-0 flex-1">
          <p className="font-bold truncate">{p.nome}</p>
          <p className="text-[11px] text-white/50 truncate">{p.telefone ? (semDono ? `+${p.telefone.slice(0, 4)} •••• ${p.telefone.slice(-4)}` : `+${p.telefone}`) : "sem telefone"}{p.carro ? ` · 🚗 ${p.carro}` : ""} · {p.vendedor ? `com ${p.vendedor}` : "sem vendedor"}</p>
        </div>
        <Link href={`/loja/crm/${p.id}`} className="text-xs font-semibold text-yellow-400 shrink-0">Ficha</Link>
      </header>

      {/* Mensagens */}
      <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-3 flex flex-col gap-1">
        {msgs.map((m, i) => {
          const d = dia(m.em); const sep = i === 0 || d !== dia(msgs[i - 1].em);
          const minha = m.de === "loja";
          const corpo = m.texto.replace(/^\*[^*]+:\*\n/, "").replace(m.midiaUrl ? /^(🎤 Áudio|📷|🎥|📎)\s*/u : /^$/, "");
          return (
            <div key={m.id} className="contents">
              {sep && <p className="self-center my-2 text-[11px] font-semibold bg-white/90 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 px-3 py-1 rounded-lg shadow-sm">{d}</p>}
              {m.de === "nota" ? (
                <p className="self-center max-w-[90%] text-center text-xs bg-yellow-100 dark:bg-yellow-400/15 text-yellow-900 dark:text-yellow-200 px-3 py-1.5 rounded-lg my-1">📝 {m.autor ? `${m.autor}: ` : ""}{corpo}</p>
              ) : (
                <div className={`max-w-[85%] sm:max-w-[65%] rounded-xl px-2.5 py-1.5 shadow-sm text-[15px] ${minha ? "self-end bg-[#d9fdd3] dark:bg-emerald-900 rounded-tr-sm" : "self-start bg-white dark:bg-zinc-800 rounded-tl-sm"}`}>
                  {minha && (m.autor || m.via === "ia") && <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">{m.via === "ia" ? "🤖 IA da loja" : m.autor}</p>}
                  {m.midiaUrl && (m.midiaTipo === "imagem" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <a href={m.midiaUrl} target="_blank" rel="noreferrer"><img src={m.midiaUrl} alt="" className="rounded-lg max-h-72 w-auto my-1" /></a>
                  ) : m.midiaTipo === "audio" ? <audio controls src={m.midiaUrl} className="my-1 w-60 max-w-full" />
                    : m.midiaTipo === "video" ? <video controls src={m.midiaUrl} className="rounded-lg max-h-72 my-1" />
                    : <a href={m.midiaUrl} target="_blank" rel="noreferrer" className="underline text-sm">📎 Abrir arquivo</a>)}
                  {corpo && <p className="whitespace-pre-wrap break-words">{corpo}</p>}
                  <p className="text-[10px] text-zinc-500 text-right -mb-0.5">
                    {m.falhou ? <span className="text-rose-600 font-semibold">não foi · {m.falhou}</span> : <>{m.via === "registro" ? "só registrado · " : ""}{hora(m.em)}{minha && (m.pendente ? " 🕓" : " ✓✓")}</>}
                  </p>
                </div>
              )}
            </div>
          );
        })}
        <div ref={fim} />
      </div>

      {/* O cliente pediu foto/vídeo: puxa do estoque e manda com um toque. */}
      {(() => {
        const ult = [...msgs].reverse().find((m) => m.de !== "nota");
        if (!ult || ult.de !== "cliente" || dispensado === ult.id || !/\b(foto|fotos|imagem|imagens|v[ií]deo|v[ií]deos)\b/i.test(ult.texto)) return null;
        const c = carroDoInteresse(p.carros, `${p.carro} ${ult.texto}`);
        if (!c) return null;
        const video = /v[ií]deo/i.test(ult.texto);
        const legenda = `🚗 *${c.titulo}*${c.ano ? ` ${c.ano}` : ""}${c.precoCents ? `\n💰 ${R(c.precoCents)}` : ""}\n\n${video ? "Vídeo e todas as fotos aqui" : "Mais fotos aqui"}: ${c.url}`;
        return (
          <div className="bg-yellow-50 dark:bg-yellow-400/10 border-t border-yellow-300 dark:border-yellow-400/30 px-3 py-2 flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {c.foto ? <img src={c.foto} alt="" className="w-12 h-12 rounded-lg object-cover" /> : <span className="text-2xl">🚗</span>}
            <p className="text-xs flex-1 min-w-0"><b>O cliente pediu {video ? "vídeo" : "foto"}.</b> <span className="block truncate text-zinc-600 dark:text-zinc-300">{c.titulo}</span></p>
            <button onClick={() => { setDispensado(ult.id); if (c.foto) mandar({ imagem: c.foto, legenda }); else mandar({ texto: legenda }); }} className="text-xs font-bold bg-yellow-400 text-black rounded-lg px-3 py-2 shrink-0">Mandar do estoque</button>
            <button onClick={() => setDispensado(ult.id)} aria-label="Dispensar"><X size={16} /></button>
          </div>
        );
      })()}

      {/* Gavetas: respostas rápidas, carros, simulação */}
      {painel && (
        <div className="bg-white dark:bg-zinc-900 border-t border-zinc-200 dark:border-zinc-800 max-h-[55dvh] overflow-y-auto">
          <div className="flex items-center justify-between px-4 py-2 sticky top-0 bg-white dark:bg-zinc-900 border-b border-zinc-100 dark:border-zinc-800">
            <p className="font-bold text-sm">{painel === "rapidas" ? "Respostas rápidas" : painel === "carros" ? "Mandar carro do estoque" : "Simular financiamento"}</p>
            <button onClick={() => setPainel(null)} aria-label="Fechar"><X size={18} /></button>
          </div>
          {painel === "rapidas" && RAPIDAS.map((r) => <button key={r} onClick={() => { setTexto(r); setPainel(null); }} className="block w-full text-left px-4 py-3 text-sm border-b border-zinc-100 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800">{r}</button>)}
          {painel === "carros" && <Carros carros={p.carros} escolher={(c) => { setPainel(null); const t = `🚗 *${c.titulo}*${c.ano ? ` ${c.ano}` : ""}${c.precoCents ? `\n💰 ${R(c.precoCents)}` : ""}\n\nQuer agendar uma visita ou fazer uma simulação?`; if (c.foto) mandar({ imagem: c.foto, legenda: t }); else mandar({ texto: t }); }} />}
          {painel === "simular" && <Simular p={p} enviar={(t) => { setPainel(null); mandar({ texto: t }); buscar(); }} />}
        </div>
      )}

      {/* Prévia da foto */}
      {foto && (
        <div className="bg-white dark:bg-zinc-900 border-t border-zinc-200 dark:border-zinc-800 p-3 flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={foto} alt="" className="h-20 rounded-lg" />
          <p className="text-xs text-zinc-500 flex-1">Escreva uma legenda (opcional) e toque em enviar.</p>
          <button onClick={() => setFoto(null)} aria-label="Tirar foto"><X size={18} /></button>
        </div>
      )}

      {semDono && (
        <div className="bg-white dark:bg-zinc-900 border-t border-zinc-200 dark:border-zinc-800 p-3 flex items-center gap-3">
          <p className="text-sm flex-1">Esse lead ainda <b>não tem vendedor</b>. Assuma pra conversar — depois ele fica só com você.</p>
          <button onClick={async () => { await assumirLead(p.id); setSemDono(false); }} className="bg-yellow-400 text-black font-bold rounded-lg px-4 py-2.5 shrink-0">Assumir</button>
        </div>
      )}
      {/* Barra de escrever */}
      <div className={`${semDono ? "hidden" : "flex"} items-end gap-2 px-2 py-2 bg-[#f0f2f5] dark:bg-zinc-900 pb-[max(0.5rem,env(safe-area-inset-bottom))]`}>
        {gravando ? (
          <div className="flex-1 flex items-center gap-3 bg-white dark:bg-zinc-800 rounded-full px-4 py-2.5">
            <button onClick={() => parar(true)} aria-label="Descartar"><Trash2 size={20} className="text-zinc-500" /></button>
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" />
            <span className="text-sm font-mono flex-1">{Math.floor(gravando / 60)}:{String(gravando % 60).padStart(2, "0")} gravando…</span>
          </div>
        ) : (
          <div className="flex-1 min-w-0 flex items-end bg-white dark:bg-zinc-800 rounded-3xl pl-1">
            <div className={`items-center shrink-0 py-1.5 ${texto ? "hidden sm:flex" : "flex"}`}>
              <Icone t="Respostas rápidas" on={() => setPainel(painel === "rapidas" ? null : "rapidas")}><Zap size={20} /></Icone>
              <Icone t="Carro do estoque" on={() => setPainel(painel === "carros" ? null : "carros")}><Car size={20} /></Icone>
              <Icone t="Simular" on={() => setPainel(painel === "simular" ? null : "simular")}><Calculator size={20} /></Icone>
            </div>
            <textarea
              value={texto} onChange={(e) => setTexto(e.target.value)} rows={1} placeholder="Mensagem"
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(min-width: 1024px)").matches) { e.preventDefault(); enviarTexto(); } }}
              className="flex-1 min-w-0 resize-none bg-transparent outline-none py-3 px-1 text-base max-h-32"
            />
            <label className="p-2 py-3 cursor-pointer text-zinc-500" title="Foto da galeria"><Paperclip size={20} /><input type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) setFoto(await comprimir(f)); }} /></label>
            <label className={`p-2 py-3 pr-3 cursor-pointer text-zinc-500 ${texto ? "hidden sm:block" : ""}`} title="Câmera"><Camera size={20} /><input type="file" accept="image/*" capture="environment" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) setFoto(await comprimir(f)); }} /></label>
          </div>
        )}
        {texto.trim() || foto ? (
          <button onClick={enviarTexto} className="w-12 h-12 rounded-full bg-yellow-400 text-black flex items-center justify-center shrink-0" aria-label="Enviar"><Send size={20} /></button>
        ) : gravando ? (
          <button onClick={() => parar()} className="w-12 h-12 rounded-full bg-yellow-400 text-black flex items-center justify-center shrink-0" aria-label="Enviar áudio"><Send size={20} /></button>
        ) : (
          <button onClick={gravar} className="w-12 h-12 rounded-full bg-black text-yellow-400 dark:bg-yellow-400 dark:text-black flex items-center justify-center shrink-0" aria-label="Gravar áudio"><Mic size={20} /></button>
        )}
      </div>
      {gravando > 0 && <button onClick={() => parar(true)} className="sr-only"><Square /></button>}
    </div>
  );
}

function Icone({ t, on, children }: { t: string; on: () => void; children: React.ReactNode }) {
  return <button type="button" title={t} aria-label={t} onClick={on} className="p-2 text-zinc-500 hover:text-black dark:hover:text-white">{children}</button>;
}

function Carros({ carros, escolher }: { carros: CarroDoEstoque[]; escolher: (c: CarroDoEstoque) => void }) {
  const [q, setQ] = useState("");
  const lista = carros.filter((c) => c.titulo.toLowerCase().includes(q.toLowerCase())).slice(0, 40);
  return (
    <div className="p-3">
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar no estoque" className="w-full px-3 py-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-base sm:text-sm outline-none mb-2" />
      {lista.length === 0 && <p className="text-sm text-zinc-500 p-2">Nenhum carro no estoque.</p>}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {lista.map((c) => (
          <button key={c.id} onClick={() => escolher(c)} className="text-left rounded-lg overflow-hidden border border-zinc-200 dark:border-zinc-700 hover:border-yellow-400">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {c.foto ? <img src={c.foto} alt="" className="w-full h-24 object-cover" /> : <div className="h-24 bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-2xl">🚗</div>}
            <p className="text-xs font-semibold px-2 pt-1.5 line-clamp-2">{c.titulo}</p>
            <p className="text-xs text-emerald-700 dark:text-emerald-400 font-bold px-2 pb-2">{c.precoCents ? R(c.precoCents) : "—"}</p>
          </button>
        ))}
      </div>
    </div>
  );
}

function Simular({ p, enviar }: { p: { id: string; nome: string; telefone: string | null; valorCents: number }; enviar: (t: string) => void }) {
  const [f, setF] = useState({ cpf: "", nascimento: "", valor: p.valorCents ? String(p.valorCents / 100) : "", entrada: "", prazo: "48", ok: false });
  const [res, setRes] = useState<null | { banco: string; status: string; parcelaCents?: number | null; taxaMes?: number | null; aprovadoCents?: number | null }[]>(null);
  const [erro, setErro] = useState(""); const [indo, setIndo] = useState(false);
  const num = (s: string) => Math.round(Number(s.replace(/\./g, "").replace(",", ".")) * 100) || 0;
  const campo = "w-full px-3 py-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-base sm:text-sm outline-none";
  async function rodar() {
    setIndo(true); setErro("");
    const r = await simularFinanciamento({ clienteNome: p.nome, cpf: f.cpf, nascimento: f.nascimento, telefone: p.telefone ?? "", valorCents: num(f.valor), entradaCents: num(f.entrada), prazo: Number(f.prazo), consentiu: f.ok, leadId: p.id });
    setIndo(false);
    if (!r.ok) return setErro(r.erro);
    setRes(r.resultado as never);
  }
  if (res) {
    const aprov = res.filter((b) => b.status === "aprovado" && b.parcelaCents).sort((a, b) => a.parcelaCents! - b.parcelaCents!);
    const texto = aprov.length
      ? `Boa notícia, ${p.nome.split(" ")[0]}! 🎉 Fiz sua simulação e ${aprov.length} ${aprov.length === 1 ? "banco aprovou" : "bancos aprovaram"}:\n\n${aprov.slice(0, 3).map((b) => `✅ ${b.banco}: ${f.prazo}x de ${R(b.parcelaCents!)}`).join("\n")}\n\nEntrada de ${R(num(f.entrada))}. Bora fechar?`
      : `${p.nome.split(" ")[0]}, fiz a simulação mas os bancos não aprovaram nessas condições. Podemos tentar com uma entrada maior?`;
    return (
      <div className="p-3 flex flex-col gap-2">
        {res.map((b) => <p key={b.banco} className="text-sm flex justify-between"><span>{b.status === "recusado" ? "❌" : b.status === "aprovado" ? "✅" : "🟡"} {b.banco}</span><span className="font-semibold">{b.status === "aprovado" && b.parcelaCents ? `${f.prazo}x ${R(b.parcelaCents)}` : b.status === "parcial" ? "pede mais entrada" : "recusou"}</span></p>)}
        <p className="text-xs text-zinc-500 mt-1">Mensagem que vai pro cliente (pode editar depois):</p>
        <p className="text-sm whitespace-pre-wrap bg-[#d9fdd3] dark:bg-emerald-900 rounded-lg p-2">{texto}</p>
        <div className="flex gap-2">
          <button onClick={() => enviar(texto)} className="flex-1 bg-yellow-400 text-black font-bold rounded-lg py-2.5">Enviar pro cliente</button>
          <button onClick={() => setRes(null)} className="px-4 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-sm">Refazer</button>
        </div>
      </div>
    );
  }
  return (
    <div className="p-3 grid grid-cols-2 gap-2">
      <input className={campo} inputMode="numeric" placeholder="CPF" value={f.cpf} onChange={(e) => setF({ ...f, cpf: e.target.value })} />
      <input className={campo} type="date" value={f.nascimento} onChange={(e) => setF({ ...f, nascimento: e.target.value })} aria-label="Nascimento" />
      <input className={campo} inputMode="decimal" placeholder="Valor do carro (R$)" value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} />
      <input className={campo} inputMode="decimal" placeholder="Entrada (R$)" value={f.entrada} onChange={(e) => setF({ ...f, entrada: e.target.value })} />
      <select className={campo} value={f.prazo} onChange={(e) => setF({ ...f, prazo: e.target.value })}>{[24, 36, 48, 60].map((x) => <option key={x} value={x}>{x}x</option>)}</select>
      <label className="text-xs flex items-center gap-2"><input type="checkbox" checked={f.ok} onChange={(e) => setF({ ...f, ok: e.target.checked })} /> Cliente autorizou a consulta</label>
      {erro && <p className="col-span-2 text-sm text-rose-600">{erro}</p>}
      <button disabled={indo} onClick={rodar} className="col-span-2 bg-black text-yellow-400 dark:bg-yellow-400 dark:text-black font-bold rounded-lg py-2.5 disabled:opacity-50">{indo ? "Simulando…" : "Simular nos 9 bancos (teste)"}</button>
    </div>
  );
}
