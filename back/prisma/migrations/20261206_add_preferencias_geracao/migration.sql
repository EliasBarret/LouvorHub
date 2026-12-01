-- Geração automática de escalas (fase 2): parâmetros salvos como padrão por igreja e tipo de culto

-- CreateTable
CREATE TABLE "preferencias_geracao" (
    "id" SERIAL NOT NULL,
    "igreja_id" INTEGER NOT NULL,
    "tipo_culto_id" INTEGER NOT NULL,
    "config" JSONB NOT NULL,
    "atualizado_em" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "preferencias_geracao_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "preferencias_geracao_igreja_id_tipo_culto_id_key" ON "preferencias_geracao"("igreja_id", "tipo_culto_id");

-- AddForeignKey
ALTER TABLE "preferencias_geracao" ADD CONSTRAINT "preferencias_geracao_igreja_id_fkey" FOREIGN KEY ("igreja_id") REFERENCES "igrejas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "preferencias_geracao" ADD CONSTRAINT "preferencias_geracao_tipo_culto_id_fkey" FOREIGN KEY ("tipo_culto_id") REFERENCES "tipos_culto"("id") ON DELETE CASCADE ON UPDATE CASCADE;
