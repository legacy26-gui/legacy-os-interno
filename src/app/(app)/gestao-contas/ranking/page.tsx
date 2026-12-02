import { redirect } from "next/navigation";

// O ranking de gestores mora nos Indicadores da Equipe agora.
export default function RankingAntigo() {
  redirect("/indicadores/gestores");
}
