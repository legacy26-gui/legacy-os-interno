import { redirect } from "next/navigation";
import { enderecoDaLoja } from "@/lib/loja-abas";

// A loja tem um endereço só: /clientes/[id]. Este continua existindo porque está em link antigo, no celular e em mensagem do
// robô — e leva pra aba certa, com o mês junto. Quem pode ver é conferido lá.
export default async function EnderecoAntigo({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ month?: string }> }) {
  const [{ id }, { month }] = await Promise.all([params, searchParams]);
  redirect(enderecoDaLoja(id, "rotina", month && /^\d{4}-\d{2}$/.test(month) ? month : undefined));
}
