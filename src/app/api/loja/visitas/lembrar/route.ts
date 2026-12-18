import { NextResponse } from "next/server";
import { rodarConfirmacoes } from "@/lib/loja/visitas";

// Cron a cada 30 min: confirmação de véspera e lembrete 2h antes das visitas (só lojas que ligaram em Ajustes).
// Rodar de novo não repete mensagem (cada visita guarda quando pediu e quando lembrou).
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function GET(req: Request) {
  const segredo = process.env.CRON_SECRET?.trim();
  if (segredo && req.headers.get("authorization") !== `Bearer ${segredo}`) return NextResponse.json({ ok: false }, { status: 401 });
  return NextResponse.json({ ok: true, ...(await rodarConfirmacoes()) });
}
