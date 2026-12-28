"use client";

import Link from "next/link";
import { NotaDoLead } from "@/app/loja/ui";
import { IconeDaAquila } from "@/app/loja/aquila-marca";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, CalendarDays, Calculator, Camera, Car, Mic, Paperclip, Send, Square, Trash2, X, Zap } from "lucide-react";
import { agendarVisita, assumirLead, devolverParaAquila, enviarNoChat, fotosDoCarroNoSite, mensagensDoChat, quemAtende, simularFinanciamento } from "@/lib/actions/loja";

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
// Respostas rápidas que mudam conforme a última mensagem do cliente. Por regra (palavras-chave), sem IA: sai na hora e
// não custa nada. A primeira da lista é a que mais combina.
function respostasRapidas(ultima: string, carro: string, nome: string): string[] {
  const n = nome.split(" ")[0].replace(/[^\p{L}]/gu, "") || "";
  const oi = n && !/cliente|teste/i.test(n) ? `${n}, ` : "";
  const c = carro ? carro.split(" ").slice(0, 2).map((w) => w[0] + w.slice(1).toLowerCase()).join(" ") : "o carro";
  const t = ultima.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const regras: [RegExp, string[]][] = [
    [/foto|imagem|video/, [`${oi}te mandei as fotos do ${c}! Quer vir ver ele pessoalmente? 😊`, `Claro! Já te mando mais fotos e um vídeo do ${c}.`]],
    [/disponivel|ainda tem|tem ainda|vendeu/, [`${oi}tá disponível sim! Quer vir ver o ${c} hoje ou amanhã?`, `Disponível! Quer que eu reserve um horário pra você ver?`]],
    [/preco|valor|desconto|menor|baixa|negoci|ultimo/, [`${oi}pra fechar hoje consigo melhorar a condição! Vai ser à vista, financiado ou com troca?`, `Vem ver o ${c} que a gente senta e chega num valor bom pros dois 🤝`]],
    [/troca|meu carro|avalia/, [`Aceitamos sim! Me manda modelo, ano, km e umas fotos do seu carro que eu te passo a avaliação.`, `${oi}traz seu carro aqui que a gente avalia na hora e já sai com a proposta.`]],
    [/financ|parcela|simul|entrada|credito|cpf|\d+x/, [`${oi}consigo simular em 9 bancos agora! Me passa seu CPF e data de nascimento?`, `Qual valor de entrada você pensa em dar? Aí já te mando as parcelas.`]],
    [/visita|passar ai|ir ai|endereco|onde fica|localiza|amanha|hoje|horario|sabado/, [`Perfeito! Te espero. Qual horário fica melhor pra você?`, `Te mando a localização da loja. Chegando aqui é só chamar meu nome 😉`]],
    [/km|quilometr|revis|laudo|dono|batid|motor|cambio|consumo/, [`${oi}o ${c} tá revisado e com tudo em dia. Quer que eu te mande os detalhes?`, `Pode vir ver e fazer um test drive, a gente mostra tudo.`]],
    [/obrigad|valeu|blz|beleza|ok\b|fechado|combinado/, [`Eu que agradeço! Qualquer coisa me chama aqui 🙌`, `Combinado! Te espero então.`]],
  ];
  const r: string[] = [];
  for (const [re, xs] of regras) if (re.test(t)) r.push(...xs);
  r.push(`Oi${n && !/cliente|teste/i.test(n) ? ` ${n}` : ""}! Tudo bem? Vi que você se interessou no ${c}. Posso te ajudar?`, `Quer vir ver o ${c} pessoalmente? Qual o melhor dia pra você?`, `Consigo fazer uma simulação de financiamento pra você. Me passa seu CPF e data de nascimento?`, `Aceitamos seu carro na troca! Me manda modelo, ano e km.`);
  return [...new Set(r)];
}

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

export function Chat(p: { aquilaAtendendo: boolean; podeDevolver: boolean; id: string; nome: string; telefone: string | null; carro: string; valorCents: number; vendedor: string | null; eu: string; carros: CarroDoEstoque[]; semDono: boolean; nota: number | null; notaMotivo: string | null; visita: { quando: string; status: string } | null }) {
  const [agendando, setAgendando] = useState(false);
  const [semDono, setSemDono] = useState(p.semDono);
  const [aquila, setAquila] = useState(p.aquilaAtendendo);
  const [trocando, setTrocando] = useState(false);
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
    const [novas, quem] = await Promise.all([mensagensDoChat(p.id, ultimo.current), quemAtende(p.id)]);
    if (quem) setAquila(quem.aquila);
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

  // Trocar quem atende. Um botão só, no mesmo lugar: nunca há dúvida de quem está falando com o cliente.
  async function trocar(paraAquila: boolean) {
    setTrocando(true);
    if (paraAquila) {
      const r = await devolverParaAquila(p.id).catch(() => ({ ok: false, erro: "Sem internet. Tente de novo." }));
      if (r.ok) setAquila(true); else alert(r.erro);
    } else {
      const r: { ok: boolean; aviso?: string } = await assumirLead(p.id).catch(() => ({ ok: false }));
      if (r.ok) { setAquila(false); setSemDono(false); if (r.aviso) alert(r.aviso); } else alert("Não consegui assumir. Tente de novo.");
    }
    setTrocando(false);
    await buscar();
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

  const ultimaDoCliente = [...msgs].reverse().find((m) => m.de === "cliente");
  const rapidas = respostasRapidas(ultimaDoCliente?.texto ?? "", p.carro, p.nome);
  const [menuAnexo, setMenuAnexo] = useState(false);
  const [carroEscolhido, setCarroEscolhido] = useState<CarroDoEstoque | null>(null);
  const pegarFoto = async (e: React.ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; e.target.value = ""; setMenuAnexo(false); if (f) setFoto(await comprimir(f)); };
  return (
    <div className="flex flex-col h-full min-h-0 bg-[#efeae2] dark:bg-[#0b141a]">
      {/* Topo da conversa */}
      <header className="flex items-center gap-3 px-3 py-2.5 bg-[#FFFFFF] dark:bg-[#0C0E11] text-zinc-900 dark:text-[#F5F5F5] border-b border-zinc-200 dark:border-[#282C32]">
        <Link href="/loja/conversas" className="lg:hidden p-1 -ml-1" aria-label="Voltar"><ArrowLeft size={22} /></Link>
        <div className="min-w-0 flex-1">
          <p className="font-semibold truncate">{p.nome}</p>
          <p className="text-[11px] text-zinc-500 dark:text-white/50 truncate">{p.telefone ? (semDono ? `+${p.telefone.slice(0, 4)} •••• ${p.telefone.slice(-4)}` : `+${p.telefone}`) : "sem telefone"}{p.carro ? ` · ${p.carro}` : ""} · {p.vendedor ? `com ${p.vendedor}` : "sem vendedor"}</p>
        </div>
        <NotaDoLead nota={p.nota} titulo={p.notaMotivo} />
        <button onClick={() => setAgendando(!agendando)} className="p-1.5 shrink-0 text-zinc-700 dark:text-white/70 hover:text-yellow-700 dark:hover:text-yellow-400" aria-label="Agendar visita" title="Agendar visita"><CalendarDays size={19} strokeWidth={1.6} /></button>
        <Link href={`/loja/crm/${p.id}`} className="text-xs font-semibold text-yellow-700 dark:text-yellow-400 shrink-0">Ficha</Link>
      </header>

      {p.visita && !agendando && <button onClick={() => setAgendando(true)} className={`text-xs font-semibold px-3 py-1.5 text-left ${p.visita.status === "confirmada" ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200" : "bg-amber-100 text-amber-900 dark:bg-amber-900/30 dark:text-amber-200"}`}>Visita {p.visita.quando} · {p.visita.status === "confirmada" ? "confirmada" : "aguardando confirmação"}</button>}
      {agendando && <Agendar id={p.id} fechar={() => setAgendando(false)} />}
      {(aquila || p.podeDevolver) && !semDono && (
        <div className={`flex items-center gap-3 px-3 py-2 text-sm ${aquila ? "bg-yellow-400 text-[#090B0D]" : "bg-white dark:bg-[#111b21] border-b border-zinc-200 dark:border-zinc-800"}`}>
          <IconeDaAquila size={20} className={aquila ? "" : "opacity-50"} />
          <p className="flex-1 min-w-0 font-medium">{aquila ? "A Áquila está atendendo" : "Áquila pausada. O atendimento é da equipe."}</p>
          <button disabled={trocando} onClick={() => trocar(!aquila)} className={`shrink-0 min-h-10 px-3.5 rounded-lg font-semibold disabled:opacity-60 ${aquila ? "bg-[#090B0D] text-white" : "border border-zinc-300 dark:border-zinc-700"}`}>{trocando ? "…" : aquila ? "Assumir" : "Devolver para ela"}</button>
        </div>
      )}
      {/* Mensagens */}
      <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-3 flex flex-col gap-1">
        {msgs.map((m, i) => {
          const d = dia(m.em); const sep = i === 0 || d !== dia(msgs[i - 1].em);
          const minha = m.de === "loja";
          const corpo = m.texto.replace(/^\*[^*]+:\*\n/, "").replace(m.midiaUrl ? /^(🎤 Áudio|📷 Foto|🎬 Vídeo|📷|🎬|🎥|📎)\s*$|^(📷|🎬|🎥|📎)\s*/u : /^$/, "");
          return (
            <div key={m.id} className="contents">
              {sep && <p className="self-center my-2 text-[11px] font-semibold bg-white/90 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 px-3 py-1 rounded-lg shadow-sm">{d}</p>}
              {m.de === "nota" ? (
                <p className="self-center max-w-[90%] text-center text-xs bg-yellow-100 dark:bg-yellow-400/15 text-yellow-900 dark:text-yellow-200 px-3 py-1.5 rounded-lg my-1">{m.autor ? `${m.autor}: ` : ""}{corpo}</p>
              ) : (
                <div className={`max-w-[85%] sm:max-w-[65%] rounded-xl px-2.5 py-1.5 shadow-sm text-[15px] ${minha ? "self-end bg-[#d9fdd3] dark:bg-[#005c4b] rounded-tr-none" : "self-start bg-white dark:bg-[#202c33] rounded-tl-none"}`}>
                  {minha && (m.autor || m.via === "ia") && <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">{m.via === "ia" ? "Áquila" : m.autor}</p>}
                  {m.midiaUrl && (m.midiaTipo === "imagem" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <a href={m.midiaUrl} target="_blank" rel="noreferrer"><img src={m.midiaUrl} alt="" className="rounded-lg max-h-72 w-auto my-1" /></a>
                  ) : m.midiaTipo === "audio" ? <audio controls src={m.midiaUrl} className="my-1 w-60 max-w-full" />
                    : m.midiaTipo === "video" ? <video controls src={m.midiaUrl} className="rounded-lg max-h-72 my-1" />
                    : <a href={m.midiaUrl} target="_blank" rel="noreferrer" className="underline text-sm">Abrir arquivo</a>)}
                  {corpo && <p className="whitespace-pre-wrap break-words">{corpo}</p>}
                  <p className="text-[10px] text-zinc-500 text-right -mb-0.5">
                    {m.falhou ? <span className="text-rose-600 font-semibold">não foi · {m.falhou}</span> : <>{m.via === "registro" ? "só registrado · " : ""}{hora(m.em)}{minha && (m.pendente ? "" : <span className={m.via === "registro" ? "" : "text-[#53bdeb]"}> ✓✓</span>)}</>}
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
                return (
          <div className="bg-yellow-50 dark:bg-yellow-400/10 border-t border-yellow-300 dark:border-yellow-400/30 px-3 py-2 flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {c.foto ? <img src={c.foto} alt="" className="w-12 h-12 rounded-lg object-cover" /> : <span className="text-2xl"></span>}
            <p className="text-xs flex-1 min-w-0"><b>O cliente pediu {video ? "vídeo" : "foto"}.</b> <span className="block truncate text-zinc-600 dark:text-zinc-300">{c.titulo}</span></p>
            <button onClick={() => { setDispensado(ult.id); setCarroEscolhido(c); }} className="text-xs font-semibold bg-yellow-400 text-[#090B0D] rounded-lg px-3 py-2 shrink-0">Escolher fotos</button>
            <button onClick={() => setDispensado(ult.id)} aria-label="Dispensar"><X size={16} /></button>
          </div>
        );
      })()}

      {carroEscolhido && <EnviarCarro carro={carroEscolhido} fechar={() => setCarroEscolhido(null)} enviar={async (fotos, legenda) => {
        setCarroEscolhido(null);
        if (!fotos.length) { if (legenda) await mandar({ texto: legenda }); return; }
        // A legenda vai na primeira foto; as outras vão sem texto (igual mandar várias no WhatsApp).
        for (let i = 0; i < fotos.length; i++) await mandar(i === 0 && legenda ? { imagem: fotos[i], legenda } : { imagem: fotos[i] });
      }} />}

      {/* Gavetas: respostas rápidas, carros, simulação */}
      {painel && (
        <div className="bg-white dark:bg-zinc-900 border-t border-zinc-200 dark:border-zinc-800 max-h-[55dvh] overflow-y-auto">
          <div className="flex items-center justify-between px-4 py-2 sticky top-0 bg-white dark:bg-zinc-900 border-b border-zinc-100 dark:border-zinc-800">
            <p className="font-semibold text-sm">{painel === "rapidas" ? "Respostas rápidas" : painel === "carros" ? "Mandar carro do estoque" : "Simular financiamento"}</p>
            <button onClick={() => setPainel(null)} aria-label="Fechar"><X size={18} /></button>
          </div>
          {painel === "rapidas" && rapidas.map((r) => <button key={r} onClick={() => { setTexto(r); setPainel(null); }} className="block w-full text-left px-4 py-3 text-sm border-b border-zinc-100 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800">{r}</button>)}
          {painel === "carros" && <Carros carros={p.carros} escolher={(c) => { setPainel(null); setCarroEscolhido(c); }} />}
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
          <p className="text-sm flex-1">Lead novo! Toque em <b>Assumir</b> pra começar o atendimento — aí ele fica com você.</p>
          <button disabled={trocando} onClick={() => trocar(false)} className="bg-yellow-400 text-[#090B0D] font-semibold rounded-lg px-4 py-2.5 shrink-0">Assumir</button>
        </div>
      )}
      {/* Sugestões (mudam conforme a última mensagem do cliente) */}
      {!semDono && !gravando && !texto && !foto && !painel && !carroEscolhido && (
        <div className="flex gap-2 overflow-x-auto px-2 pt-2 bg-[#f0f2f5] dark:bg-[#202c33] [scrollbar-width:none]">
          {rapidas.slice(0, 3).map((r) => <button key={r} onClick={() => setTexto(r)} className="shrink-0 max-w-[75%] truncate text-[13px] bg-white dark:bg-[#2a3942] text-[#008069] dark:text-[#00a884] font-medium rounded-full px-3 py-1.5 border border-[#d1d7db] dark:border-transparent">{r}</button>)}
        </div>
      )}
      {/* Menu do clipe (igual ao WhatsApp) */}
      {menuAnexo && !semDono && (
        <div className="grid grid-cols-5 gap-2 px-3 py-3 bg-[#f0f2f5] dark:bg-[#202c33]">
          {[
            { r: "Galeria", cor: "bg-[#7f66ff]", i: <Paperclip size={22} />, arquivo: false },
            { r: "Câmera", cor: "bg-[#ff2e74]", i: <Camera size={22} />, arquivo: true },
          ].map((x) => (
            <label key={x.r} className="flex flex-col items-center gap-1 cursor-pointer text-[11px] text-zinc-600 dark:text-zinc-300">
              <span className={`w-12 h-12 rounded-full ${x.cor} text-white flex items-center justify-center`}>{x.i}</span>{x.r}
              <input type="file" accept="image/*" {...(x.arquivo ? { capture: "environment" as const } : {})} className="hidden" onChange={pegarFoto} />
            </label>
          ))}
          {[
            { r: "Estoque", cor: "bg-[#02a698]", i: <Car size={22} />, on: () => setPainel("carros") },
            { r: "Simular", cor: "bg-[#ffbc38]", i: <Calculator size={22} />, on: () => setPainel("simular") },
            { r: "Rápidas", cor: "bg-[#0795dc]", i: <Zap size={22} />, on: () => setPainel("rapidas") },
          ].map((x) => (
            <button key={x.r} onClick={() => { setMenuAnexo(false); x.on(); }} className="flex flex-col items-center gap-1 text-[11px] text-zinc-600 dark:text-zinc-300">
              <span className={`w-12 h-12 rounded-full ${x.cor} text-white flex items-center justify-center`}>{x.i}</span>{x.r}
            </button>
          ))}
        </div>
      )}
      {/* Barra de escrever (igual ao WhatsApp: + | caixa com câmera | microfone/enviar) */}
      <div className={`${semDono ? "hidden" : "flex"} items-end gap-1.5 px-2 py-2 bg-[#f0f2f5] dark:bg-[#202c33] pb-[max(0.5rem,env(safe-area-inset-bottom))]`}>
        {gravando ? (
          <div className="flex-1 flex items-center gap-3 bg-white dark:bg-[#2a3942] rounded-full px-4 py-3">
            <button onClick={() => parar(true)} aria-label="Descartar"><Trash2 size={20} className="text-zinc-500" /></button>
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" />
            <span className="text-sm tabular-nums flex-1">{Math.floor(gravando / 60)}:{String(gravando % 60).padStart(2, "0")}</span>
            <span className="text-xs text-zinc-500">gravando…</span>
          </div>
        ) : (
          <>
            <button onClick={() => setMenuAnexo(!menuAnexo)} className={`w-11 h-11 shrink-0 flex items-center justify-center text-[#54656f] dark:text-[#aebac1] text-3xl font-light transition-transform ${menuAnexo ? "rotate-45" : ""}`} aria-label="Anexar">+</button>
            <div className="flex-1 min-w-0 flex items-end bg-white dark:bg-[#2a3942] rounded-3xl">
              <div className={`items-center shrink-0 pl-1.5 ${texto ? "hidden sm:flex" : "flex"}`}>
                {[
                  { t: "Respostas rápidas", k: "rapidas" as const, i: <Zap size={20} /> },
                  { t: "Carro do estoque", k: "carros" as const, i: <Car size={20} /> },
                  { t: "Simular", k: "simular" as const, i: <Calculator size={20} /> },
                ].map((b) => <button key={b.k} onClick={() => setPainel(painel === b.k ? null : b.k)} className="p-2 py-3 text-[#54656f] dark:text-[#aebac1] hover:text-black dark:hover:text-white" aria-label={b.t} title={b.t}>{b.i}</button>)}
              </div>
              <textarea
                value={texto} onChange={(e) => setTexto(e.target.value)} rows={1} placeholder="Mensagem"
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(min-width: 1024px)").matches) { e.preventDefault(); enviarTexto(); } }}
                className="flex-1 min-w-0 resize-none bg-transparent outline-none py-3 px-1 text-base max-h-32 field-sizing-content"
              />
              {!texto && (
                <label className="p-2.5 pr-3 cursor-pointer text-[#54656f] dark:text-[#aebac1]" title="Câmera"><Camera size={20} /><input type="file" accept="image/*" capture="environment" className="hidden" onChange={pegarFoto} /></label>
              )}
            </div>
          </>
        )}
        {texto.trim() || foto ? (
          <button onClick={enviarTexto} className="w-12 h-12 rounded-full bg-[#00a884] text-white flex items-center justify-center shrink-0" aria-label="Enviar"><Send size={20} /></button>
        ) : gravando ? (
          <button onClick={() => parar()} className="w-12 h-12 rounded-full bg-[#00a884] text-white flex items-center justify-center shrink-0" aria-label="Enviar áudio"><Send size={20} /></button>
        ) : (
          <button onClick={gravar} className="w-12 h-12 rounded-full bg-[#00a884] text-white flex items-center justify-center shrink-0 shadow" aria-label="Gravar áudio" title="Gravar áudio"><Mic size={22} /></button>
        )}
      </div>
      {gravando > 0 && <button onClick={() => parar(true)} className="sr-only"><Square /></button>}
    </div>
  );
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
            {c.foto ? <img src={c.foto} alt="" className="w-full h-24 object-cover" /> : <div className="h-24 bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-2xl"></div>}
            <p className="text-xs font-semibold px-2 pt-1.5 line-clamp-2">{c.titulo}</p>
            <p className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold px-2 pb-2">{c.precoCents ? R(c.precoCents) : "—"}</p>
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
        {res.map((b) => <p key={b.banco} className="text-sm flex justify-between"><span>{b.status === "recusado" ? "" : b.status === "aprovado" ? "" : ""} {b.banco}</span><span className="font-semibold">{b.status === "aprovado" && b.parcelaCents ? `${f.prazo}x ${R(b.parcelaCents)}` : b.status === "parcial" ? "pede mais entrada" : "recusou"}</span></p>)}
        <p className="text-xs text-zinc-500 mt-1">Mensagem que vai pro cliente (pode editar depois):</p>
        <p className="text-sm whitespace-pre-wrap bg-[#d9fdd3] dark:bg-emerald-900 rounded-lg p-2">{texto}</p>
        <div className="flex gap-2">
          <button onClick={() => enviar(texto)} className="flex-1 bg-yellow-400 text-[#090B0D] font-semibold rounded-lg py-2.5">Enviar pro cliente</button>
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
      <button disabled={indo} onClick={rodar} className="col-span-2 bg-zinc-900 text-white dark:bg-white dark:text-[#090B0D] font-semibold rounded-lg py-2.5 disabled:opacity-50">{indo ? "Simulando…" : "Simular nos 9 bancos (teste)"}</button>
    </div>
  );
}

// Escolher QUAIS fotos do carro mandar (todas as do site) e se vai texto junto — o vendedor decide.
function EnviarCarro({ carro, fechar, enviar }: { carro: CarroDoEstoque; fechar: () => void; enviar: (fotos: string[], legenda: string) => void }) {
  const [fotos, setFotos] = useState<string[] | null>(null);
  const [marcadas, setMarcadas] = useState<string[]>([]);
  const [comTexto, setComTexto] = useState(true);
  const [legenda, setLegenda] = useState(`🚗 *${carro.titulo}*${carro.precoCents ? `\n💰 ${R(carro.precoCents)}` : ""}`);
  useEffect(() => {
    let vivo = true;
    fotosDoCarroNoSite(carro.id).then((u) => { if (!vivo) return; const l = u.length ? u : carro.foto ? [carro.foto] : []; setFotos(l); setMarcadas(l.slice(0, 1)); });
    return () => { vivo = false; };
  }, [carro.id, carro.foto]);
  const alternar = (u: string) => setMarcadas((m) => (m.includes(u) ? m.filter((x) => x !== u) : [...m, u]));
  return (
    <div className="bg-white dark:bg-[#111b21] border-t border-zinc-200 dark:border-zinc-800 max-h-[70dvh] overflow-y-auto">
      <div className="flex items-center justify-between px-4 py-2 sticky top-0 bg-white dark:bg-[#111b21] border-b border-zinc-100 dark:border-zinc-800 z-10">
        <p className="font-semibold text-sm truncate pr-2">Mandar {carro.titulo}</p>
        <button onClick={fechar} aria-label="Fechar"><X size={18} /></button>
      </div>
      <div className="p-3 flex flex-col gap-3">
        <div className="flex items-center justify-between text-xs">
          <span className="text-zinc-500">{fotos === null ? "Buscando as fotos no site…" : `Toque pra escolher · ${marcadas.length} de ${fotos.length} selecionada${marcadas.length === 1 ? "" : "s"}`}</span>
          {fotos && fotos.length > 1 && <button onClick={() => setMarcadas(marcadas.length === fotos.length ? [] : fotos)} className="font-semibold text-[#008069] dark:text-[#00a884]">{marcadas.length === fotos.length ? "Limpar" : "Todas"}</button>}
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
          {(fotos ?? []).map((u) => {
            const n = marcadas.indexOf(u);
            return (
              <button key={u} onClick={() => alternar(u)} className={`relative aspect-square rounded-lg overflow-hidden ring-2 ${n >= 0 ? "ring-[#00a884]" : "ring-transparent opacity-70"}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={u} alt="" className="w-full h-full object-cover" />
                {n >= 0 && <span className="absolute top-1 right-1 w-6 h-6 rounded-full bg-[#00a884] text-white text-xs font-semibold flex items-center justify-center">{n + 1}</span>}
              </button>
            );
          })}
          {fotos === null && [0, 1, 2].map((i) => <div key={i} className="aspect-square rounded-lg bg-zinc-100 dark:bg-zinc-800 animate-pulse" />)}
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={comTexto} onChange={(e) => setComTexto(e.target.checked)} className="accent-[#00a884] w-4 h-4" /> Mandar texto junto</label>
        {comTexto && <textarea value={legenda} onChange={(e) => setLegenda(e.target.value)} rows={3} className="w-full rounded-lg bg-zinc-100 dark:bg-zinc-800 p-2.5 text-base sm:text-sm outline-none resize-none" />}
        {comTexto && (
          <div className="flex flex-wrap gap-1.5 text-xs">
            {[["+ Link do anúncio", `\n\nTodas as fotos: ${carro.url}`], ["+ Convite pra visita", "\n\nQuer vir ver ele pessoalmente?"], ["+ Simulação", "\n\nQuer que eu simule o financiamento pra você?"]].map(([r, t]) => <button key={r} onClick={() => setLegenda((l) => l + t)} className="px-2.5 py-1 rounded-full border border-zinc-300 dark:border-zinc-700">{r}</button>)}
          </div>
        )}
        <button disabled={!marcadas.length && !(comTexto && legenda.trim())} onClick={() => enviar(marcadas, comTexto ? legenda.trim() : "")} className="py-3 rounded-xl bg-[#00a884] text-white font-semibold disabled:opacity-40">
          Enviar {marcadas.length ? `${marcadas.length} foto${marcadas.length === 1 ? "" : "s"}` : "texto"}{comTexto && marcadas.length && legenda.trim() ? " com texto" : ""}
        </button>
      </div>
    </div>
  );
}

function Agendar({ id, fechar }: { id: string; fechar: () => void }) {
  const [d, setD] = useState(() => ({ dia: new Date(Date.now() - 3 * 3600_000 + 86_400_000).toISOString().slice(0, 10), hora: "10:00" }));
  const [erro, setErro] = useState<string | null>(null);
  const [pend, setPend] = useState(false);
  const campo = "min-w-0 px-3 py-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-base sm:text-sm outline-none";
  return (
    <div className="bg-white dark:bg-[#111b21] border-b border-zinc-200 dark:border-zinc-800 px-3 py-2.5 flex flex-wrap items-center gap-2">
      <span className="text-sm font-semibold">Visita</span>
      <input type="date" className={campo} value={d.dia} onChange={(e) => setD({ ...d, dia: e.target.value })} />
      <input type="time" className={campo} value={d.hora} onChange={(e) => setD({ ...d, hora: e.target.value })} />
      <button disabled={pend} onClick={async () => { setPend(true); setErro(null); const r = await agendarVisita(id, d); setPend(false); if (!r.ok) setErro(r.erro); else { fechar(); location.reload(); } }} className="text-sm font-semibold bg-[#00a884] text-white rounded-lg px-4 py-2 disabled:opacity-50">{pend ? "…" : "Marcar"}</button>
      <button onClick={fechar} className="text-sm text-zinc-500">Cancelar</button>
      {erro && <p className="w-full text-xs text-red-600">{erro}</p>}
    </div>
  );
}
