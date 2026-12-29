import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireModuleAccess } from "@/lib/dal";
import { escopoDaCarteira } from "@/lib/carteira";
import { canAccessModule } from "@/lib/permissions";
import { ClientForm } from "../../client-form";
import { updateClient } from "@/lib/actions/clients";

export default async function EditarClientePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireModuleAccess("clientes");
  const { id } = await params;
  // O recorte da carteira entra na mesma consulta: editar é mais sensível que
  // ver, e a tela de edição não pode abrir pra cliente que não é dele.
  const client = await prisma.client.findFirst({ where: { id, ...escopoDaCarteira(user) } });
  if (!client) notFound();

  const veValores = canAccessModule(user.role, "financeiro", user.email);
  // O formulário roda no navegador: o que for passado pra ele viaja junto com a página.
  const semValores: Partial<typeof client> = { ...client };
  if (!veValores) {
    delete semValores.monthlyValue;
    delete semValores.dueDay;
  }

  const boundUpdate = updateClient.bind(null, id);

  return (
    <div className="max-w-3xl">
      <h1 className="text-xl font-semibold mb-6">Editar Cliente</h1>
      <div className="rounded-2xl border border-border bg-surface p-6">
        <ClientForm client={semValores} action={boundUpdate} canSeeValues={veValores} />
      </div>
    </div>
  );
}
