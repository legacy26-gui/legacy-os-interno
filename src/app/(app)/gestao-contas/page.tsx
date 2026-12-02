import { redirect } from "next/navigation";

// A Gestão de Contas virou o bloco "Saúde das contas" do Meu Dia (pedido do Guilherme, 02/12/2026).
export default function GestaoContasPage() {
  redirect("/meu-dia#saude");
}
