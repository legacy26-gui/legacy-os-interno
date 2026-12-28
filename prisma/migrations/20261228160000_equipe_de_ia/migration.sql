-- Equipe de IA. Só cria tabela nova: não mexe em nada que já existe.
CREATE TABLE IF NOT EXISTS "equipe_ia_textos" ("chave" TEXT NOT NULL, "texto" TEXT NOT NULL, "atualizadoEm" TIMESTAMP(3) NOT NULL, CONSTRAINT "equipe_ia_textos_pkey" PRIMARY KEY ("chave"));
CREATE TABLE IF NOT EXISTS "equipe_ia_regras" ("id" TEXT NOT NULL, "para" TEXT NOT NULL, "texto" TEXT NOT NULL, "criadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "equipe_ia_regras_pkey" PRIMARY KEY ("id"));
CREATE TABLE IF NOT EXISTS "equipe_ia_recados" ("id" TEXT NOT NULL, "numero" SERIAL NOT NULL, "agente" TEXT NOT NULL, "titulo" TEXT NOT NULL, "texto" TEXT NOT NULL, "pessoaId" TEXT, "pessoaNome" TEXT, "prazo" DATE, "origem" TEXT NOT NULL DEFAULT 'recado', "situacao" TEXT NOT NULL DEFAULT 'aberto', "motivo" TEXT, "tarefaId" TEXT, "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "decididoEm" TIMESTAMP(3), CONSTRAINT "equipe_ia_recados_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX IF NOT EXISTS "equipe_ia_recados_numero_key" ON "equipe_ia_recados"("numero");
CREATE INDEX IF NOT EXISTS "equipe_ia_recados_situacao_criadoEm_idx" ON "equipe_ia_recados"("situacao", "criadoEm");
CREATE TABLE IF NOT EXISTS "equipe_ia_conversas" ("userId" TEXT NOT NULL, "agente" TEXT NOT NULL, "turnos" JSONB NOT NULL DEFAULT '[]', "atualizadoEm" TIMESTAMP(3) NOT NULL, CONSTRAINT "equipe_ia_conversas_pkey" PRIMARY KEY ("userId", "agente"));
CREATE TABLE IF NOT EXISTS "equipe_ia_reunioes" ("id" TEXT NOT NULL, "tema" TEXT NOT NULL, "falas" JSONB NOT NULL, "resumo" TEXT NOT NULL, "discordam" TEXT, "criadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "equipe_ia_reunioes_pkey" PRIMARY KEY ("id"));
CREATE INDEX IF NOT EXISTS "equipe_ia_reunioes_criadaEm_idx" ON "equipe_ia_reunioes"("criadaEm");
