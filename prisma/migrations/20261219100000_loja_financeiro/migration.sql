-- Financeiro do app da loja: custos (do carro e da loja) e vendas de carro, pra margem por carro e DRE do mês.
CREATE TABLE IF NOT EXISTS "loja_custos" (
  "id" TEXT PRIMARY KEY,
  "clientId" TEXT NOT NULL REFERENCES "clients"("id") ON DELETE CASCADE,
  "carroId" TEXT REFERENCES "estoque_carros"("id") ON DELETE SET NULL,
  "categoria" TEXT NOT NULL,
  "descricao" TEXT,
  "valorCents" INTEGER NOT NULL,
  "data" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lojistaId" TEXT,
  "origem" TEXT NOT NULL DEFAULT 'app',
  "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "loja_custos_clientId_data_idx" ON "loja_custos"("clientId", "data");
CREATE INDEX IF NOT EXISTS "loja_custos_carroId_idx" ON "loja_custos"("carroId");
CREATE TABLE IF NOT EXISTS "loja_vendas_carro" (
  "id" TEXT PRIMARY KEY,
  "clientId" TEXT NOT NULL REFERENCES "clients"("id") ON DELETE CASCADE,
  "carroId" TEXT UNIQUE REFERENCES "estoque_carros"("id") ON DELETE SET NULL,
  "titulo" TEXT NOT NULL,
  "vendaCents" INTEGER NOT NULL,
  "retornoCents" INTEGER NOT NULL DEFAULT 0,
  "forma" TEXT NOT NULL DEFAULT 'avista',
  "vendidoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "vendedorId" TEXT,
  "leadId" TEXT,
  "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "loja_vendas_carro_clientId_vendidoEm_idx" ON "loja_vendas_carro"("clientId", "vendidoEm");
