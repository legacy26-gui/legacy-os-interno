-- App da loja (Legacy One): CRM (leads + conversas espelhadas do WhatsApp), Integrador (anúncios) e Simulação de financiamento.
CREATE TABLE IF NOT EXISTS "loja_leads" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "clientId" TEXT NOT NULL REFERENCES "clients"("id") ON DELETE CASCADE,
  "nome" TEXT NOT NULL,
  "telefone" TEXT,
  "origem" TEXT NOT NULL DEFAULT 'whatsapp',
  "carroInteresse" TEXT,
  "etapa" TEXT NOT NULL DEFAULT 'novo',
  "valorCents" INTEGER,
  "vendedorId" TEXT REFERENCES "lojistas"("id") ON DELETE SET NULL,
  "proximoContato" TIMESTAMP(3),
  "motivoPerda" TEXT,
  "analiseIa" JSONB,
  "ultimaMensagemEm" TIMESTAMP(3),
  "naoLidas" INTEGER NOT NULL DEFAULT 0,
  "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "atualizadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "loja_leads_clientId_etapa_idx" ON "loja_leads"("clientId", "etapa");
CREATE INDEX IF NOT EXISTS "loja_leads_clientId_telefone_idx" ON "loja_leads"("clientId", "telefone");
CREATE TABLE IF NOT EXISTS "loja_lead_mensagens" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "leadId" TEXT NOT NULL REFERENCES "loja_leads"("id") ON DELETE CASCADE,
  "de" TEXT NOT NULL,
  "texto" TEXT NOT NULL,
  "via" TEXT NOT NULL DEFAULT 'whatsapp',
  "autorId" TEXT,
  "externoId" TEXT,
  "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "loja_lead_mensagens_leadId_criadoEm_idx" ON "loja_lead_mensagens"("leadId", "criadoEm");
CREATE UNIQUE INDEX IF NOT EXISTS "loja_lead_mensagens_externoId_key" ON "loja_lead_mensagens"("externoId");
CREATE TABLE IF NOT EXISTS "loja_whatsapp" (
  "clientId" TEXT NOT NULL PRIMARY KEY REFERENCES "clients"("id") ON DELETE CASCADE,
  "segredo" TEXT NOT NULL,
  "numero" TEXT,
  "zapiInstancia" TEXT,
  "zapiToken" TEXT,
  "ultimoEventoEm" TIMESTAMP(3),
  "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS "loja_anuncios" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "clientId" TEXT NOT NULL REFERENCES "clients"("id") ON DELETE CASCADE,
  "carroId" TEXT,
  "titulo" TEXT NOT NULL,
  "descricao" TEXT NOT NULL,
  "precoCents" INTEGER,
  "km" INTEGER,
  "ano" TEXT,
  "fotos" JSONB NOT NULL DEFAULT '[]',
  "destinos" JSONB NOT NULL DEFAULT '[]',
  "criadoPorId" TEXT,
  "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "loja_anuncios_clientId_idx" ON "loja_anuncios"("clientId");
CREATE TABLE IF NOT EXISTS "loja_simulacoes" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "clientId" TEXT NOT NULL REFERENCES "clients"("id") ON DELETE CASCADE,
  "lojistaId" TEXT,
  "leadId" TEXT,
  "clienteNome" TEXT,
  "cpfFinal" TEXT NOT NULL,
  "valorCents" INTEGER NOT NULL,
  "entradaCents" INTEGER NOT NULL,
  "prazo" INTEGER NOT NULL,
  "resultado" JSONB NOT NULL,
  "teste" BOOLEAN NOT NULL DEFAULT true,
  "custoCents" INTEGER NOT NULL DEFAULT 100,
  "consentimentoEm" TIMESTAMP(3) NOT NULL,
  "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "loja_simulacoes_clientId_criadoEm_idx" ON "loja_simulacoes"("clientId", "criadoEm");
