import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/dal";
import { ehAgente } from "@/lib/equipe-ia/gente";
import { conversar, reunir } from "@/lib/equipe-ia/pensar";

// A tela falando com a equipe de IA. É rota, e não ação de formulário, porque ação trava a troca de tela até responder, e uma
// reunião leva cerca de um minuto.

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (user.role !== "ADMIN" || !user.empresas.includes("AGENCIA")) return NextResponse.json({ erro: "Só o dono fala com a equipe de IA." }, { status: 403 });
  const corpo = (await req.json().catch(() => null)) as { com?: unknown; texto?: unknown } | null;
  const texto = typeof corpo?.texto === "string" ? corpo.texto.trim().slice(0, 3000) : "";
  if (!texto) return NextResponse.json({ erro: "Escreva alguma coisa." }, { status: 400 });
  try {
    if (ehAgente(corpo?.com)) return NextResponse.json({ resposta: await conversar(user, corpo.com, texto) });
    const { reuniao, propostas } = await reunir(user, texto);
    return NextResponse.json({ resposta: [reuniao.resumo, reuniao.discordam && `Ainda discordam: ${reuniao.discordam}`].filter(Boolean).join("\n\n"), propostas: propostas.length });
  } catch (e) {
    console.error("[equipe-ia] tela", e);
    return NextResponse.json({ erro: "A equipe não conseguiu responder agora. Tente de novo em instantes." }, { status: 502 });
  }
}
