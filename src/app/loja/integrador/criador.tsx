"use client";

import { useState, useTransition } from "react";
import { Loader2, Sparkles, Plus, X } from "lucide-react";
import { criarAnuncioDoIntegrador, descricaoComIa } from "@/lib/actions/loja";
import { DESTINOS } from "@/lib/loja/destinos";

export type CarroDoEstoque = { id: string; titulo: string; precoCents: number | null; km: number | null; ano: number | null; foto: string | null };

const reais = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const campo = "w-full px-4 py-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-yellow-400";
const rot = "text-xs font-semibold text-zinc-500 flex flex-col gap-1";

export function CriadorDeAnuncio({ carros, loja }: { carros: CarroDoEstoque[]; loja: string }) {
  const vazio = { carroId: "", titulo: "", descricao: "", preco: "", km: "", ano: "", fotos: [] as string[], destinos: ["instagram", "facebook"] as string[] };
  const [f, setF] = useState(vazio);
  const [url, setUrl] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [pend, start] = useTransition();
  const [escrevendo, startIa] = useTransition();
  const precoCents = Math.round(Number(f.preco.replace(/\./g, "").replace(",", ".")) * 100) || null;
  const usarCarro = (id: string) => {
    const c = carros.find((x) => x.id === id);
    if (!c) return setF({ ...f, carroId: "" });
    setF({ ...f, carroId: c.id, titulo: c.titulo, preco: c.precoCents ? String(c.precoCents / 100) : "", km: c.km != null ? String(c.km) : "", ano: c.ano ? String(c.ano) : "", fotos: c.foto ? [c.foto] : [] });
  };
  const toggle = (id: string) => setF({ ...f, destinos: f.destinos.includes(id) ? f.destinos.filter((x) => x !== id) : [...f.destinos, id] });

  return (
    <div className="grid xl:grid-cols-[minmax(0,1fr)_380px] gap-6 items-start">
      <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 flex flex-col gap-4">
        <div className="flex flex-col gap-1"><h2 className="font-semibold">1. O carro</h2><p className="text-xs text-zinc-500">Puxe do estoque ou preencha do zero.</p></div>
        <select className={campo} value={f.carroId} onChange={(e) => usarCarro(e.target.value)}>
          <option value="">Carro novo (preencher do zero)</option>
          {carros.map((c) => <option key={c.id} value={c.id}>{c.titulo}{c.precoCents ? ` — ${reais(c.precoCents)}` : ""}</option>)}
        </select>
        <label className={rot}>Título<input className={campo} value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} placeholder="Ex.: Jeep Compass Longitude 2.0 Flex 2021" /></label>
        <div className="grid grid-cols-3 gap-2">
          <label className={rot}>Preço (R$)<input className={campo} inputMode="decimal" value={f.preco} onChange={(e) => setF({ ...f, preco: e.target.value })} placeholder="129.900" /></label>
          <label className={rot}>Km<input className={campo} inputMode="numeric" value={f.km} onChange={(e) => setF({ ...f, km: e.target.value.replace(/\D/g, "") })} placeholder="45000" /></label>
          <label className={rot}>Ano<input className={campo} value={f.ano} onChange={(e) => setF({ ...f, ano: e.target.value })} placeholder="2021/2022" /></label>
        </div>

        <div className="flex flex-col gap-1"><h2 className="font-semibold mt-2">2. Fotos</h2><p className="text-xs text-zinc-500">As do estoque entram sozinhas. Pode colar o link de outras.</p></div>
        <div className="flex gap-2 flex-wrap">
          {f.fotos.map((u) => (
            <div key={u} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={u} alt="" className="w-24 h-20 rounded-xl object-cover" />
              <button type="button" onClick={() => setF({ ...f, fotos: f.fotos.filter((x) => x !== u) })} className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-black text-white flex items-center justify-center" aria-label="Tirar"><X size={12} /></button>
            </div>
          ))}
        </div>
        <div className="flex gap-2">
          <input className={campo} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://… (link da foto)" />
          <button type="button" onClick={() => { if (/^https?:\/\//.test(url)) { setF({ ...f, fotos: [...f.fotos, url] }); setUrl(""); } }} className="px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 shrink-0"><Plus size={16} /></button>
        </div>

        <div className="flex items-end justify-between gap-2 mt-2"><h2 className="font-semibold">3. Descrição</h2>
          <button type="button" disabled={escrevendo || f.titulo.length < 3} onClick={() => startIa(async () => { const r = await descricaoComIa({ titulo: f.titulo, precoCents, km: Number(f.km) || null, ano: f.ano }); if (r.ok) setF((x) => ({ ...x, descricao: r.descricao })); else setMsg({ ok: false, t: r.erro }); })} className="text-xs font-semibold px-3 py-2 rounded-lg bg-zinc-900 text-white dark:bg-white dark:text-[#090B0D] inline-flex items-center gap-1.5 disabled:opacity-40">{escrevendo ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />} Falcão escreve</button>
        </div>
        <textarea rows={7} className={campo} value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} placeholder="O que o cliente precisa saber do carro…" />

        <div className="flex flex-col gap-1 mt-2"><h2 className="font-semibold">4. Onde publicar</h2><p className="text-xs text-zinc-500">Marque os canais. Um anúncio só, publicado em todos.</p></div>
        {["Site", "Redes sociais", "Portais"].map((g) => (
          <div key={g} className="flex flex-col gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-zinc-400">{g}</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {DESTINOS.filter((d) => d.grupo === g).map((d) => {
                const on = f.destinos.includes(d.id);
                return (
                  <button key={d.id} type="button" onClick={() => toggle(d.id)} className={`flex items-center gap-2.5 p-3 rounded-xl border text-left text-sm font-medium ${on ? "border-yellow-400/70 bg-zinc-50 dark:bg-[#111419]" : "border-zinc-200 dark:border-zinc-800 text-zinc-500"}`}>
                    <span className="w-7 h-7 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#090B0D] shrink-0 flex items-center justify-center text-[11px] font-medium text-zinc-500" aria-hidden>{d.nome.slice(0, 2)}</span>
                    <span className="flex-1 leading-tight">{d.nome}</span>
                    <span className={`w-4 h-4 rounded border flex items-center justify-center text-[10px] ${on ? "bg-yellow-400 border-yellow-400 text-[#090B0D]" : "border-zinc-400 dark:border-zinc-600"}`}>{on ? "" : ""}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
        <button type="button" onClick={() => setF({ ...f, destinos: DESTINOS.map((d) => d.id) })} className="self-start text-xs font-semibold underline text-zinc-500">Marcar todos</button>

        {msg && <p className={`text-sm ${msg.ok ? "text-emerald-600" : "text-red-600"}`}>{msg.t}</p>}
        <button disabled={pend} onClick={() => start(async () => { setMsg(null); const r = await criarAnuncioDoIntegrador({ carroId: f.carroId || null, titulo: f.titulo, descricao: f.descricao, precoCents, km: Number(f.km) || null, ano: f.ano, fotos: f.fotos, destinos: f.destinos }); if (r.ok) { setMsg({ ok: true, t: `Anúncio criado e enviado pra ${f.destinos.length} canal(is).` }); setF(vazio); } else setMsg({ ok: false, t: r.erro }); })} className="py-3.5 rounded-xl bg-yellow-400 text-[#090B0D] font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-2">{pend ? <Loader2 size={18} className="animate-spin" /> : null} Publicar em {f.destinos.length} canal(is)</button>
      </section>

      {/* Prévia */}
      <aside className="xl:sticky xl:top-4 flex flex-col gap-2">
        <p className="text-xs font-semibold uppercase tracking-widest text-zinc-400">Prévia</p>
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
          <div className="flex items-center gap-2 p-3"><span className="w-8 h-8 rounded-full bg-zinc-900 text-white dark:bg-white dark:text-[#090B0D] flex items-center justify-center text-xs font-semibold">{loja.slice(0, 2).toUpperCase()}</span><p className="text-sm font-semibold">{loja}</p></div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {f.fotos[0] ? <img src={f.fotos[0]} alt="" className="w-full aspect-square object-cover" /> : <div className="w-full aspect-square bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-sm text-zinc-400">Foto do carro</div>}
          <div className="p-3 flex flex-col gap-1">
            <p className="font-semibold">{f.titulo || "Título do anúncio"}</p>
            <p className="text-sm">{precoCents ? <b className="text-lg">{reais(precoCents)}</b> : "Preço"}{f.km ? ` · ${Number(f.km).toLocaleString("pt-BR")} km` : ""}{f.ano ? ` · ${f.ano}` : ""}</p>
            <p className="text-xs text-zinc-500 whitespace-pre-wrap line-clamp-6">{f.descricao || "A descrição aparece aqui."}</p>
          </div>
        </div>
      </aside>
    </div>
  );
}
