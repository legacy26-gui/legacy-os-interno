import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { exigirLojista } from "@/lib/loja/sessao";
import { configDaLoja } from "@/lib/loja/config";
import { CascaDaLoja, TopoDaTela } from "../casca";
import { pedirAAquila, type AjustesDaAquila } from "@/lib/loja/aquila";
import { Ajustes } from "./ajustes";
import { AjustesDaAquilaNaTela } from "./aquila";

export const metadata = { title: "Ajustes — Legacy One" };

export default async function PaginaDeAjustes() {
  const l = await exigirLojista();
  if (!l.ehDono) redirect("/loja");
  const [cfg, w, vendedores, aquila] = await Promise.all([
    configDaLoja(l.clientId),
    prisma.lojaWhatsapp.findUnique({ where: { clientId: l.clientId }, select: { assinar: true } }),
    prisma.lojista.findMany({ where: { clientId: l.clientId, ativo: true, papel: "vendedor" }, select: { nome: true } }),
    pedirAAquila<{ ajustes: AjustesDaAquila }>(l.clientId, { acao: "ajustes" }),
  ]);
  return (
    <CascaDaLoja>
      <TopoDaTela titulo="Ajustes" sub="Funil do CRM, acordos com os bancos, rodízio e atendimento da IA." />
      <div className="max-w-[1000px] mx-auto px-4 sm:px-8 py-6 flex flex-col gap-5">
        {aquila.ok ? <AjustesDaAquilaNaTela inicial={aquila.ajustes} /> : !aquila.naoLigada && <p role="status" className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-5 text-sm">{aquila.erro}</p>}
        <Ajustes inicial={{ ...cfg, assinar: w?.assinar ?? true }} vendedores={vendedores.map((v) => v.nome.split(" ")[0])} comAquila={aquila.ok || !aquila.naoLigada} />
      </div>
    </CascaDaLoja>
  );
}
