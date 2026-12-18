import { NextResponse } from "next/server";
import { rodarRepasse } from "@/lib/loja/repasse";

// Cron a cada 5 min: repasse de lead parado (ver src/lib/loja/repasse.ts). O app aberto também roda pela loja dele.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const segredo = process.env.CRON_SECRET?.trim();
  if (segredo && req.headers.get("authorization") !== `Bearer ${segredo}`) return NextResponse.json({ ok: false }, { status: 401 });
  return NextResponse.json({ ok: true, repassados: await rodarRepasse() });
}
