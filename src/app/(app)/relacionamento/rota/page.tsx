import { CircleCheck, Route } from "lucide-react";
import { rotaDoDia } from "@/lib/relacionamento/rota";
import { CartaoDaParada, PorNaRota } from "./parada";

export const metadata = { title: "Rota de hoje" };

// A rota do dia: feita pra ser usada no celular, na rua, com uma mão.
export default async function RotaPage() {
  const { paradas, feitas, sugeridas } = await rotaDoDia();
  const dia = new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div>
        <h2 className="text-xl font-bold">
          {paradas.length === 0 ? "Nenhuma visita marcada para hoje" : `${paradas.length} ${paradas.length === 1 ? "visita" : "visitas"} na rota`}
        </h2>
        <p className="text-sm text-foreground-muted first-letter:uppercase">{dia}</p>
      </div>

      {paradas.length > 0 && (
        <ol className="flex flex-col gap-4">
          {paradas.map((p, i) => <CartaoDaParada key={p.registroId} parada={p} numero={i + 1} />)}
        </ol>
      )}

      {feitas.length > 0 && (
        <section className="rounded-2xl border border-border bg-surface p-5">
          <h2 className="font-semibold">Feitas hoje</h2>
          <ul className="mt-3 flex flex-col gap-2 text-sm">
            {feitas.map((f) => (
              <li key={f.id} className="flex items-center gap-2.5">
                <CircleCheck size={18} className="shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
                <span className="flex-1 font-medium">{f.loja}</span>
                {f.satisfacao && <span className="text-foreground-muted">nota {f.satisfacao} de 5</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {sugeridas.length > 0 && (
        <section className="rounded-2xl border border-border bg-surface overflow-hidden">
          <header className="px-5 py-4">
            <h2 className="font-semibold flex items-center gap-2"><Route size={18} className="text-accent-texto" aria-hidden /> Lojas pedindo visita</h2>
            {sugeridas.some((s) => s.noCaminho) && <p className="text-sm text-foreground-muted mt-0.5">Primeiro as que ficam nas cidades de hoje</p>}
          </header>
          <ul className="divide-y divide-border border-t border-border">
            {sugeridas.map((s) => <PorNaRota key={s.id} loja={s} />)}
          </ul>
        </section>
      )}

      {paradas.length === 0 && sugeridas.length === 0 && <p className="text-sm text-foreground-muted">Nenhuma loja está pedindo visita agora.</p>}
    </div>
  );
}
