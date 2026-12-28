import "server-only";

import { agente, lerComando, type Comando } from "@/lib/equipe-ia/gente";
import { abertos, ensinar, falandoCom, guardarTexto, semTabela } from "@/lib/equipe-ia/guarda";
import { aprovar, recusar } from "@/lib/equipe-ia/decidir";
import { textoDaReuniao, textoDosRecados } from "@/lib/equipe-ia/mensagens";
import { conversar, reunir } from "@/lib/equipe-ia/pensar";

// A equipe de IA no privado do robô: "Nina, me dá 3 ideias pra Vilela", "equipe, como a gente bate a meta?", "aprova 12".
// Só o dono: eles enxergam a casa inteira, e aprovar cria tarefa pra equipe.

interface Pessoa {
  id: string;
  name: string;
  role: "ADMIN" | "GERENTE" | "GESTOR_TRAFEGO";
}

export const comandoDaEquipe = (pessoa: Pessoa, texto: string) => (pessoa.role === "ADMIN" ? lerComando(texto) : null);

/** Mensagem sem nome logo depois de uma conversa com a Nina continua sendo com a Nina. */
export async function continuacao(pessoa: Pessoa, texto: string, agora: Date): Promise<Comando | null> {
  if (pessoa.role !== "ADMIN") return null;
  const quem = await falandoCom(pessoa.id, agora).catch(() => null);
  return quem ? { tipo: "conversar", agente: quem, texto, explicito: false } : null;
}

export async function atenderEquipe(pessoa: Pessoa, c: Comando, dizer: (texto: string) => Promise<void>, agora: Date): Promise<string> {
  try {
    switch (c.tipo) {
      case "conversar":
        await dizer(`🦅 *${agente(c.agente).nome}*\n${await conversar(pessoa, c.agente, c.texto, agora)}`);
        break;
      case "reuniao": {
        await dizer("🦅 Reunindo a equipe. Leva cerca de um minuto.");
        const { reuniao, propostas } = await reunir(pessoa, c.tema, agora);
        await dizer(textoDaReuniao(reuniao, propostas));
        break;
      }
      case "aprovar":
        await dizer((await aprovar(c.numero, pessoa, "whatsapp", agora)).texto);
        break;
      case "recusar":
        await dizer((await recusar(c.numero, c.motivo, agora)).texto);
        break;
      case "ensinar":
        await ensinar(c.para, c.regra);
        await dizer(`Guardado para ${c.para === "todos" ? "toda a equipe" : agente(c.para).nome}: _${c.regra}_`);
        break;
      case "recados": {
        const lista = await abertos();
        await dizer(lista.length ? textoDosRecados(`🦅 *Esperando você*`, lista.slice(0, 5)) : "🦅 Nada em aberto. Quer que eles pensem em algo? Manda *equipe, …* com o assunto.");
        break;
      }
      case "avisos":
        await guardarTexto("avisos", c.ligar ? "ligado" : "desligado");
        await dizer(c.ligar ? "🦅 Combinado. Eles escrevem de manhã, quando tiverem algo bom." : "🦅 Certo, eles só falam quando você chamar. Para voltar: *equipe, pode avisar*.");
    }
  } catch (e) {
    console.error("[equipe-ia]", e);
    await dizer(semTabela(e) ? "A equipe de IA ainda não foi ligada no sistema." : "A equipe de IA não conseguiu responder agora. Tenta de novo em instantes.");
  }
  return c.tipo;
}

