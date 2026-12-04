CREATE TABLE "rel_registros" (
  "id" TEXT NOT NULL,
  "tipo" TEXT NOT NULL,
  "clientId" TEXT,
  "titulo" TEXT NOT NULL,
  "descricao" TEXT,
  "status" TEXT NOT NULL DEFAULT 'aberto',
  "prioridade" TEXT NOT NULL DEFAULT 'media',
  "quando" TIMESTAMP(3),
  "feitoEm" TIMESTAMP(3),
  "responsavelId" TEXT,
  "dados" JSONB,
  "origem" TEXT NOT NULL DEFAULT 'sistema',
  "criadoPorId" TEXT,
  "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "atualizadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "rel_registros_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "rel_registros_tipo_status_idx" ON "rel_registros"("tipo", "status");
CREATE INDEX "rel_registros_clientId_criadoEm_idx" ON "rel_registros"("clientId", "criadoEm");
CREATE INDEX "rel_registros_quando_idx" ON "rel_registros"("quando");
ALTER TABLE "rel_registros" ADD CONSTRAINT "rel_registros_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "rel_registros" ADD CONSTRAINT "rel_registros_responsavelId_fkey" FOREIGN KEY ("responsavelId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "rel_registros" ADD CONSTRAINT "rel_registros_criadoPorId_fkey" FOREIGN KEY ("criadoPorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "clients" ADD COLUMN "donoNome" TEXT;
ALTER TABLE "clients" ADD COLUMN "donoAniversario" DATE;
ALTER TABLE "clients" ADD COLUMN "lojaAniversario" DATE;
