-- Histórico da FIPE de cada carro do estoque: é o que permite avisar "a FIPE deste carro caiu X%".
CREATE TABLE IF NOT EXISTS "estoque_fipes" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "carroId" TEXT NOT NULL REFERENCES "estoque_carros"("id") ON DELETE CASCADE,
  "fipeCents" INTEGER NOT NULL,
  "referencia" TEXT,
  "vistoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "estoque_fipes_carroId_vistoEm_idx" ON "estoque_fipes"("carroId", "vistoEm");
