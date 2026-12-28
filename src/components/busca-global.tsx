"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Sparkles, Store } from "lucide-react";
import { buscarLojas, type LojaAchada } from "@/lib/actions/busca";

// A busca do topo: digita o nome da loja e vai direto nela, ou manda a pergunta pro Copiloto.

const ESPERA_MS = 200;

export function BuscaGlobal() {
  const router = useRouter();
  const [texto, setTexto] = useState("");
  const [achadas, setAchadas] = useState<LojaAchada[]>([]);
  const [destaque, setDestaque] = useState(0);
  const [aberta, setAberta] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const termo = texto.trim();
  const mostrar = aberta && termo.length >= 2;

  // Espera a pessoa parar de digitar, e descarta a resposta que chegou atrasada: sem isso, a busca de "al" pode
  // voltar depois da de "alfa" e trocar a lista certa pela errada.
  useEffect(() => {
    if (termo.length < 2) return;
    let valendo = true;
    const espera = setTimeout(async () => {
      const lojas = await buscarLojas(termo).catch(() => []);
      if (!valendo) return;
      setAchadas(lojas);
      setDestaque(0);
    }, ESPERA_MS);
    return () => {
      valendo = false;
      clearTimeout(espera);
    };
  }, [termo]);

  useEffect(() => {
    if (!aberta) return;
    const fora = (e: MouseEvent) => {
      if (caixa.current && !caixa.current.contains(e.target as Node)) setAberta(false);
    };
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, [aberta]);

  const opcoes = [
    ...achadas.map((l) => ({ chave: l.id, href: `/clientes/${l.id}`, nome: l.nome, dica: l.onde, copiloto: false })),
    { chave: "copiloto", href: `/copiloto?pergunta=${encodeURIComponent(termo)}`, nome: "Perguntar ao Copiloto", dica: termo, copiloto: true },
  ];

  function ir(href: string) {
    setAberta(false);
    setTexto("");
    setAchadas([]);
    router.push(href);
  }

  function tecla(e: React.KeyboardEvent) {
    if (e.key === "Escape") return setAberta(false);
    if (!mostrar) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setDestaque((d) => Math.min(opcoes.length - 1, d + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setDestaque((d) => Math.max(0, d - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      ir(opcoes[Math.min(destaque, opcoes.length - 1)].href);
    }
  }

  return (
    <div ref={caixa} className="relative w-full max-w-xl">
      <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-foreground-muted pointer-events-none" />
      <input
        type="search"
        role="combobox"
        aria-expanded={mostrar}
        aria-controls="resultado-da-busca"
        aria-label="Buscar loja ou perguntar ao Copiloto"
        placeholder="Busque uma loja ou pergunte"
        value={texto}
        onChange={(e) => {
          setTexto(e.target.value);
          setAberta(true);
        }}
        onFocus={() => setAberta(true)}
        onKeyDown={tecla}
        className="w-full h-11 pl-10 pr-3 rounded-xl border border-border bg-surface-muted text-base sm:text-sm placeholder:text-foreground-muted focus:outline-none focus:ring-2 focus:ring-accent/60"
      />
      {mostrar && (
        <ul id="resultado-da-busca" role="listbox" className="absolute z-50 top-[calc(100%+6px)] inset-x-0 p-1.5 rounded-xl border border-border bg-surface shadow-lg">
          {opcoes.map((o, i) => (
            <li key={o.chave} role="option" aria-selected={i === destaque}>
              <button
                type="button"
                onMouseEnter={() => setDestaque(i)}
                onClick={() => ir(o.href)}
                className={`w-full min-h-11 px-3 rounded-lg flex items-center gap-3 text-sm text-left ${i === destaque ? "bg-surface-muted" : ""}`}
              >
                {o.copiloto ? <Sparkles size={16} className="text-accent-texto shrink-0" /> : <Store size={16} className="text-foreground-muted shrink-0" />}
                <span className="font-medium shrink-0">{o.nome}</span>
                {o.dica && <span className="ml-auto text-xs text-foreground-muted truncate">{o.dica}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
