import { redirect } from "next/navigation";

// Tela antiga. Toda loja sobe anúncio pela tela nova: campanha → conjuntos → anúncios (/subir).
export default async function Antiga({ params }: { params: Promise<{ clientId: string }> }) {
  redirect(`/meta-ads/${(await params).clientId}/subir`);
}
