-- App da loja (Falcão): os acessos dos lojistas (dono e vendedores), separados dos usuários da equipe.
CREATE TABLE IF NOT EXISTS "lojistas" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "clientId" TEXT NOT NULL REFERENCES "clients"("id") ON DELETE CASCADE,
  "nome" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "whatsapp" TEXT,
  "senhaHash" TEXT NOT NULL,
  "papel" TEXT NOT NULL DEFAULT 'vendedor',
  "ativo" BOOLEAN NOT NULL DEFAULT true,
  "trocarSenha" BOOLEAN NOT NULL DEFAULT true,
  "ultimoAcessoEm" TIMESTAMP(3),
  "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "lojistas_email_key" ON "lojistas"("email");
CREATE INDEX IF NOT EXISTS "lojistas_clientId_idx" ON "lojistas"("clientId");
