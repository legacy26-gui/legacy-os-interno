CREATE TABLE IF NOT EXISTS "loja_visitas" (
  "id" TEXT PRIMARY KEY,
  "clientId" TEXT NOT NULL REFERENCES "clients"("id") ON DELETE CASCADE,
  "leadId" TEXT NOT NULL REFERENCES "loja_leads"("id") ON DELETE CASCADE,
  "vendedorId" TEXT,
  "quando" TIMESTAMP(3) NOT NULL,
  "carro" TEXT,
  "status" TEXT NOT NULL DEFAULT 'agendada',
  "origem" TEXT NOT NULL DEFAULT 'app',
  "obs" TEXT,
  "confirmacaoPedidaEm" TIMESTAMP(3),
  "lembreteEm" TIMESTAMP(3),
  "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "atualizadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "loja_visitas_clientId_quando_idx" ON "loja_visitas"("clientId", "quando");
CREATE INDEX IF NOT EXISTS "loja_visitas_leadId_idx" ON "loja_visitas"("leadId");
ALTER TABLE "loja_leads" ADD COLUMN IF NOT EXISTS "nota" INTEGER;
ALTER TABLE "loja_leads" ADD COLUMN IF NOT EXISTS "notaMotivo" TEXT;
ALTER TABLE "loja_leads" ADD COLUMN IF NOT EXISTS "ficha" JSONB;
ALTER TABLE "loja_leads" ADD COLUMN IF NOT EXISTS "lidoPelaIaEm" TIMESTAMP(3);
ALTER TABLE "loja_config" ADD COLUMN IF NOT EXISTS "confirmarVisitas" BOOLEAN NOT NULL DEFAULT false;
