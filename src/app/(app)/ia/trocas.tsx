import { ExternalLink } from "lucide-react";
import type { Troca } from "@/lib/inteligencia/sugestoes";
import { AnunciarAgora } from "../clientes/[id]/anunciar-agora";

/** Os carros que podem entrar no lugar do que sai. Todos do site da loja e sem anúncio. */
export function Trocas({ trocas }: { trocas?: Troca[] }) {
  if (!trocas?.length) return null;
  return (
    <div className="mt-3 rounded-xl border border-border bg-background p-3.5">
      <p className="text-sm font-semibold">{trocas.length === 1 ? "Para pôr no lugar" : `${trocas.length} ${trocas.every((t) => t.parecido) ? "parecidos" : "opções"} para pôr no lugar`}</p>
      <ul className="mt-1 divide-y divide-border">
        {trocas.map((t) => (
          <li key={t.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0">
              <a href={t.url} target="_blank" rel="noopener noreferrer" className="font-medium inline-flex items-center gap-1.5 hover:text-accent-texto">
                {t.titulo} <ExternalLink size={13} aria-hidden />
              </a>
              <span className="block text-sm text-foreground-muted">{t.motivo}</span>
            </span>
            <AnunciarAgora carroId={t.id} carro={t.titulo} />
          </li>
        ))}
      </ul>
    </div>
  );
}
