import Link from "next/link";
import {
  CalendarCheck, Car, ChevronDown, ChevronRight, CircleCheck, FileText, ListChecks, Receipt, Rocket, Video, Wallet, WifiOff,
  type LucideIcon,
} from "lucide-react";
import type { GrupoDeHoje } from "@/lib/hoje/agrupar";

// A lista do que precisa da pessoa hoje. Uma linha por assunto; clica e abre as lojas.
//
// <details> do próprio navegador, sem JavaScript: abre no celular lento antes de a página terminar de carregar,
// e já vem com teclado e leitor de tela funcionando. O `name` igual faz abrir um por vez.

const ICONES: Record<string, LucideIcon> = {
  "whatsapp-desconectado": WifiOff,
  "sem-verba": Wallet,
  "venda-parada": Car,
  "gravacao-atrasada": Video,
  "implantacao-parada": Rocket,
  "mensalidade-vencida": Receipt,
  "relatorio-nao-enviado": FileText,
  "reuniao-marcada": CalendarCheck,
  aprovar: CircleCheck,
};

/** Quantos aparecem antes do "ver todos": acima disso a linha aberta vira a parede que esta tela veio evitar. */
const NO_GRUPO = 8;

// Vermelho só no nível máximo. Se tudo é vermelho, nada é urgente.
const COR_DO_ICONE = {
  1: "bg-surface-muted text-accent-texto",
  2: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  3: "bg-red-500/15 text-red-700 dark:text-red-400",
} as const;

export function ListaDePendencias({ grupos }: { grupos: GrupoDeHoje[] }) {
  if (grupos.length === 0) {
    return (
      <section className="rounded-2xl border border-border bg-surface p-10 text-center">
        <CircleCheck size={34} className="mx-auto text-emerald-600 dark:text-emerald-400" />
        <p className="mt-3 text-lg font-semibold">Tudo resolvido por agora</p>
        <p className="text-sm text-foreground-muted mt-1">Se aparecer algo novo, entra aqui.</p>
      </section>
    );
  }

  return (
    <section aria-label="O que precisa de você" className="rounded-2xl border border-border bg-surface overflow-hidden divide-y divide-border">
      {grupos.map((g, i) => {
        const Icone = ICONES[g.id] ?? ListChecks;
        const sobram = g.itens.length - NO_GRUPO;
        return (
          <details key={g.id} name="pendencias" open={i === 0} className="group">
            <summary className="list-none [&::-webkit-details-marker]:hidden cursor-pointer flex items-center gap-4 min-h-[76px] px-4 sm:px-5 py-3 hover:bg-surface-muted/50 transition-colors">
              <span className={`shrink-0 w-11 h-11 rounded-xl flex items-center justify-center ${COR_DO_ICONE[g.nivel]}`}>
                <Icone size={20} aria-hidden />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block font-semibold leading-snug">{g.titulo}</span>
                <span className="block text-sm text-foreground-muted">{g.porque}</span>
              </span>
              <ChevronDown size={19} className="shrink-0 text-foreground-muted transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <ul className="px-4 sm:pl-20 sm:pr-5 pb-4">
              {g.itens.slice(0, NO_GRUPO).map((item) => (
                <li key={item.chave} className="border-t border-border first:border-t-0">
                  <Link href={item.link} className="flex items-center gap-3 min-h-12 py-2 text-sm hover:text-accent-texto">
                    <span className="flex-1 min-w-0">
                      <span className="block font-medium truncate">{item.titulo}</span>
                      {item.detalhe && <span className="block text-xs text-foreground-muted">{item.detalhe}</span>}
                    </span>
                    <span className="shrink-0 inline-flex items-center gap-0.5 text-xs font-semibold text-foreground-muted">
                      Resolver <ChevronRight size={15} aria-hidden />
                    </span>
                  </Link>
                </li>
              ))}
              {sobram > 0 && (
                <li className="pt-3 text-sm">
                  <Link href="/alertas" className="font-semibold text-accent-texto hover:underline">
                    Ver mais {sobram}
                  </Link>
                </li>
              )}
            </ul>
          </details>
        );
      })}
    </section>
  );
}
