-- Chat do vendedor (Legacy One): foto/áudio/vídeo nas mensagens do CRM e assinatura com o nome do vendedor.
ALTER TABLE "loja_lead_mensagens" ADD COLUMN IF NOT EXISTS "midiaUrl" TEXT;
ALTER TABLE "loja_lead_mensagens" ADD COLUMN IF NOT EXISTS "midiaTipo" TEXT;
ALTER TABLE "loja_whatsapp" ADD COLUMN IF NOT EXISTS "assinar" BOOLEAN NOT NULL DEFAULT true;
