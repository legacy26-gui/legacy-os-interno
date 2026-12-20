import { prisma } from "@/lib/prisma";
import { exigirLojista } from "@/lib/loja/sessao";
import { CascaDaLoja, TopoDaTela } from "../casca";
import { CriadorDeAnuncio } from "./criador";
import { DESTINOS } from "@/lib/loja/destinos";

export const metadata = { title: "Integrador — Legacy One" };

export default async function Integrador() {
  const l = await exigirLojista();
  const [carros, anuncios] = await Promise.all([
    prisma.estoqueCarro.findMany({ where: { clientId: l.clientId, sumiuEm: null }, orderBy: { titulo: "asc" }, select: { id: true, titulo: true, precoCents: true, km: true, anoModelo: true, foto: true }, take: 300 }),
    prisma.lojaAnuncio.findMany({ where: { clientId: l.clientId }, orderBy: { criadoEm: "desc" }, take: 30 }),
  ]);
  const nome = (id: string) => DESTINOS.find((d) => d.id === id)?.nome ?? id;
  const loja = l.client.nomeNoApp || l.client.companyName;
  return (
    <CascaDaLoja>
      <TopoDaTela titulo="Integrador" sub="Cria o anúncio uma vez e publica no Instagram, Facebook, tráfego e portais." />
      <div className="max-w-[1400px] mx-auto px-4 sm:px-8 py-6 flex flex-col gap-6">
        <div className="rounded-xl bg-white dark:bg-[#111419] border border-zinc-200 dark:border-zinc-800 border-l-2 border-l-yellow-400 px-4 py-3 text-[13px] text-zinc-600 dark:text-zinc-300">Os canais estão sendo conectados: os anúncios ficam prontos e entram em cada canal assim que a integração dele for liberada.</div>
        <CriadorDeAnuncio carros={carros.map((c) => ({ id: c.id, titulo: c.titulo, precoCents: c.precoCents, km: c.km, ano: c.anoModelo, foto: c.foto }))} loja={loja} />
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Anúncios criados</h2>
          {anuncios.length === 0 ? <p className="text-sm text-zinc-500">Nenhum anúncio ainda.</p> : (
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 divide-y divide-zinc-200 dark:divide-zinc-800">
              {anuncios.map((a) => {
                const fotos = a.fotos as string[];
                const destinos = a.destinos as { destino: string; status: string }[];
                return (
                  <div key={a.id} className="flex gap-3 p-4 items-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {fotos[0] ? <img src={fotos[0]} alt="" className="w-16 h-14 rounded-lg object-cover shrink-0" /> : <div className="w-16 h-14 rounded-lg bg-zinc-100 dark:bg-zinc-800 shrink-0" />}
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold truncate">{a.titulo}</p>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {destinos.map((d) => <span key={d.destino} className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${d.status === "publicado" ? "bg-emerald-500/15 text-emerald-700" : d.status === "erro" ? "bg-red-500/15 text-red-600" : "bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300"}`}>{nome(d.destino)} · {d.status === "aguardando" ? "aguardando" : d.status}</span>)}
                      </div>
                    </div>
                    <span className="text-xs text-zinc-500 shrink-0">{a.criadoEm.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </CascaDaLoja>
  );
}
