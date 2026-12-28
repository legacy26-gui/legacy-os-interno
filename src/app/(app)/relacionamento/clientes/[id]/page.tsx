import { FichaDoRelacionamento } from "./ficha";

// A loja vista por quem visita. É a mesma ficha da aba Relacionamento da loja: o CS pode não ter a tela Lojas, então o
// endereço daqui continua valendo.
export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <FichaDoRelacionamento id={id} />;
}
