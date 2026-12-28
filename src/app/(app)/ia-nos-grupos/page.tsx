import { redirect } from "next/navigation";

// Virou uma aba da tela IA. O endereço continua valendo pra quem já tinha o link.
export default function EnderecoAntigo() {
  redirect("/ia?aba=grupos");
}
