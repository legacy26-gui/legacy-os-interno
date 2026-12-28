import Link from "next/link";
import { Ban, CircleCheck, Hand, type LucideIcon } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { CARTEIRA } from "@/lib/carteira";
import { escritaLiberada } from "@/lib/meta/escrever-na-graph";
import { TRAVAS } from "@/lib/ia-no-grupo/avisos";

// Até onde ela vai. Só do dono (a página confere antes de chamar).
//
// Descreve o que está valendo DE VERDADE agora, lido do sistema. Não tem botão que ainda não faz nada: chave de enfeite numa
// tela de segurança é pior que chave nenhuma.
export async function Limites() {
  const [comRobo, total] = await Promise.all([
    prisma.client.count({ where: { ...CARTEIRA, whatsappDesligaAuto: true, whatsappGrupoId: { not: null } } }),
    prisma.client.count({ where: CARTEIRA }),
  ]);
  const escreve = escritaLiberada();

  return (
    <div className="flex flex-col gap-5">
      {!escreve && <p className="rounded-2xl bg-accent/20 dark:bg-accent/10 p-5 text-sm">O sistema está sem permissão de escrita na Meta, então nem ela nem a equipe conseguem pausar anúncio por aqui.</p>}
      <Bloco
        icone={CircleCheck}
        titulo="Faz sozinha"
        itens={[
          `Pausa o anúncio quando a loja avisa no grupo que o carro foi vendido. Ligado em ${comRobo} de ${total} lojas.`,
          "Registra quem pediu, a frase e a hora de tudo que mexeu.",
        ]}
        rodape={<Link href="/configuracoes/whatsapp" className="text-sm font-semibold text-accent-texto hover:underline">Escolher as lojas</Link>}
      />
      <Bloco
        icone={Hand}
        titulo="Só com o ok de alguém"
        itens={[
          "Pausar anúncio que gasta e não traz contato.",
          "Preparar anúncio de carro novo ou parado. Nasce pausado, e uma pessoa publica.",
          "Religar qualquer anúncio.",
        ]}
      />
      <Bloco
        icone={Ban}
        titulo="Ainda não faz"
        itens={[
          `Puxar assunto nos grupos. Está em modo teste; quando ligar, será no máximo ${TRAVAS.porDia} mensagem por loja por dia, de segunda a sexta, das ${TRAVAS.horaInicial}h às ${TRAVAS.horaFinal}h.`,
          "Mexer na verba.",
          "Responder leads do comercial.",
        ]}
      />
    </div>
  );
}

function Bloco({ icone: Icone, titulo, itens, rodape }: { icone: LucideIcon; titulo: string; itens: string[]; rodape?: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-surface p-5">
      <h2 className="text-lg font-semibold flex items-center gap-2.5"><Icone size={20} className="text-accent-texto" aria-hidden /> {titulo}</h2>
      <ul className="mt-3 flex flex-col gap-2 text-[15px] list-disc pl-5 marker:text-accent-texto">
        {itens.map((i) => <li key={i}>{i}</li>)}
      </ul>
      {rodape && <div className="mt-4">{rodape}</div>}
    </section>
  );
}
