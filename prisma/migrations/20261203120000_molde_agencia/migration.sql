CREATE TABLE "molde_da_agencia" (
  "id" TEXT NOT NULL,
  "objetivo" TEXT NOT NULL DEFAULT 'leads',
  "orcamentoCents" INTEGER NOT NULL DEFAULT 2000,
  "idadeMin" INTEGER NOT NULL DEFAULT 25,
  "idadeMax" INTEGER NOT NULL DEFAULT 55,
  "genero" TEXT NOT NULL DEFAULT 'todos',
  "raioKm" INTEGER NOT NULL DEFAULT 30,
  "boasVindas" TEXT,
  "mensagemPronta" TEXT,
  "atualizadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "molde_da_agencia_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "anuncio_da_loja" (
  "id" TEXT NOT NULL,
  "clientId" TEXT NOT NULL,
  "contaId" TEXT NOT NULL,
  "paginaId" TEXT NOT NULL,
  "paginaNome" TEXT,
  "whatsapp" TEXT,
  "campanhaId" TEXT,
  "cidadeChave" TEXT,
  "cidadeNome" TEXT,
  "raioKm" INTEGER,
  "atualizadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "anuncio_da_loja_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "anuncio_da_loja_clientId_key" ON "anuncio_da_loja"("clientId");
ALTER TABLE "anuncio_da_loja" ADD CONSTRAINT "anuncio_da_loja_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;
