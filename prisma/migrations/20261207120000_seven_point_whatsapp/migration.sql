-- Seven Point Motors: a página tem dois WhatsApp; o Business é o +55 41 9971-2906 (pedido do Guilherme, 07/12/2026).
UPDATE "anuncio_da_loja" SET "whatsapp" = '554199712906'
WHERE "clientId" IN (SELECT "id" FROM "clients" WHERE "companyName" ILIKE '%seven point%');
