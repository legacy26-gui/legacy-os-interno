import Link from "next/link";
import { carteiraDoRelacionamento, DIAS_SEM_CONTATO } from "@/lib/relacionamento/dados";

// Mapa e viagens: a carteira por cidade, pra montar a rota. Cidade com mais lojas pedindo visita vem primeiro.
export default async function Mapa() {
  const carteira = await carteiraDoRelacionamento();
  const porCidade = new Map<string, typeof carteira>();
  for (const c of carteira) {
    const k = c.cidade ? `${c.cidade}${c.estado ? `/${c.estado}` : ""}` : "Sem cidade cadastrada";
    porCidade.set(k, [...(porCidade.get(k) ?? []), c]);
  }
  const precisa = (c: (typeof carteira)[number]) => c.diasSemContato === null || c.diasSemContato > DIAS_SEM_CONTATO || c.saude.faixa === "critica" || c.saude.faixa === "atencao";
  const cidades = [...porCidade.entries()].map(([cidade, lojas]) => ({ cidade, lojas, pedem: lojas.filter(precisa).length })).sort((a, b) => b.pedem - a.pedem || b.lojas.length - a.lojas.length);
  return (
    <div className="flex flex-col gap-4">
      <div><h2 className="text-xl font-bold">🗺️ Mapa e viagens</h2><p className="text-sm text-foreground-muted">Cidades com mais lojas pedindo visita aparecem primeiro — dá pra resolver várias numa viagem só.</p></div>
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3 items-start">
        {cidades.map((x) => (
          <section key={x.cidade} className={`rounded-3xl border bg-surface p-4 flex flex-col gap-2 ${x.pedem ? "border-amber-500/50" : "border-border"}`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold">📍 {x.cidade}</h3>
              {x.cidade !== "Sem cidade cadastrada" && <a target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/${encodeURIComponent(x.cidade)}`} className="text-xs text-accent-texto font-semibold">Abrir mapa ↗</a>}
            </div>
            <p className="text-xs text-foreground-muted">{x.lojas.length} loja(s){x.pedem ? <> · <b className="text-amber-600 dark:text-amber-400">{x.pedem} pedindo visita</b></> : " · tudo em dia"}</p>
            <ul className="flex flex-col gap-1">
              {x.lojas.sort((a, b) => Number(precisa(b)) - Number(precisa(a))).map((c) => (
                <li key={c.id}><Link href={`/relacionamento/clientes/${c.id}`} className="flex justify-between gap-2 text-sm rounded-lg px-2 py-1 hover:bg-surface-muted">
                  <span className="truncate">{precisa(c) ? "🟠" : "🟢"} {c.nome}</span>
                  <span className="text-xs text-foreground-muted shrink-0">{c.diasSemContato === null ? "nunca" : `${c.diasSemContato}d`}</span>
                </Link></li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
