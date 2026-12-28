import Link from "next/link";
import { CircleCheck, TriangleAlert } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { CARTEIRA, escopoDaCarteira, type PessoaDaCasa } from "@/lib/carteira";
import { formatDateTime } from "@/lib/labels";
import { oQueORoboFez, type AcaoDoRobo } from "@/lib/meta/o-que-o-robo-fez";
import { Religar } from "../meu-dia/religar";

/** O que ela já fez nos anúncios, com a frase que a fez agir e o jeito de desfazer. */
export async function Feito({ user }: { user: PessoaDaCasa }) {
  const lojas = await prisma.client.findMany({ where: { ...CARTEIRA, ...escopoDaCarteira(user) }, select: { id: true } });
  const { feitos, falhas } = await oQueORoboFez(lojas.map((l) => l.id));

  if (feitos.length === 0 && falhas.length === 0) {
    return (
      <section className="rounded-2xl border border-border bg-surface p-10 text-center">
        <p className="text-lg font-semibold">Ela não mexeu em nada</p>
        <p className="text-sm text-foreground-muted mt-1">Aqui aparece o que ela pausou hoje e ontem, e o que não conseguiu fazer nos últimos 7 dias.</p>
      </section>
    );
  }
  return (
    <div className="flex flex-col gap-5">
      {falhas.length > 0 && (
        <Lista titulo="Não conseguiu" explicacao="O anúncio pode continuar gastando. Confira na Meta." acoes={falhas} falhou />
      )}
      {feitos.length > 0 && <Lista titulo="Fez hoje e ontem" explicacao="Pausou algo errado? Dá para religar." acoes={feitos} />}
    </div>
  );
}

function Lista({ titulo, explicacao, acoes, falhou = false }: { titulo: string; explicacao: string; acoes: AcaoDoRobo[]; falhou?: boolean }) {
  return (
    <section className="rounded-2xl border border-border bg-surface overflow-hidden">
      <header className="px-5 py-4">
        <h2 className="text-lg font-semibold">{titulo}</h2>
        <p className="text-sm text-foreground-muted">{explicacao}</p>
      </header>
      <ul className="divide-y divide-border border-t border-border">
        {acoes.map((a) => (
          <li key={a.id} className="px-5 py-4 flex items-start gap-3.5">
            {falhou ? <TriangleAlert size={19} className="shrink-0 mt-0.5 text-red-700 dark:text-red-400" aria-hidden /> : <CircleCheck size={19} className="shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" aria-hidden />}
            <div className="min-w-0 flex-1">
              <p className="font-semibold break-words">{falhou ? "Não conseguiu mexer em" : "Mexeu em"} {a.anuncio}</p>
              <p className="text-sm text-foreground-muted">
                <Link href={`/clientes/${a.clientId}?aba=anuncios`} className="font-medium hover:text-accent-texto">{a.loja}</Link> · {formatDateTime(a.quando)}
              </p>
              {a.frase && <p className="mt-1.5 text-sm">“{a.frase}”{a.pedidoPor ? <span className="text-foreground-muted"> · {a.pedidoPor}</span> : null}</p>}
              {falhou && a.erro && <p className="mt-1.5 text-sm text-red-700 dark:text-red-400">{a.erro}</p>}
              {!falhou && a.pausou && (
                <div className="mt-2">
                  {a.religado ? <p className="text-sm font-medium text-foreground-muted">Já foi religado</p> : <Religar itens={[{ clientId: a.clientId, nivel: a.nivel, objetoId: a.objetoId }]} rotulo="Religar" />}
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
