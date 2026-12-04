import { NovoRegistro, Quadro } from "../componentes";
import { opcoes, registrosNaTela } from "../servidor";

export default async function Pagina() {
  const [op, registros] = await Promise.all([
    opcoes(),
    registrosNaTela({ tipo: "indicacao", status: { not: "cancelado" } }, [{ prioridade: "asc" }, { quando: "asc" }, { criadoEm: "desc" }]),
  ]);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-xl font-bold">Central de indicações</h2>
          <p className="text-sm text-foreground-muted">Lojas indicadas pelos clientes, com dono, telefone, cidade e potencial — até virar cliente.</p>
        </div>
        <NovoRegistro tipos={["indicacao"]} clientes={op.clientes} pessoas={op.pessoas} grande />
      </div>
      <Quadro tipo="indicacao" registros={registros} />
    </div>
  );
}
