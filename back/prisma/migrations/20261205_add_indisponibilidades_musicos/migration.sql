-- Indisponibilidades por data (fase 1.3): períodos em que a pessoa não pode ser escalada

-- CreateTable
CREATE TABLE "indisponibilidades_musicos" (
    "id" SERIAL NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "data_inicio" DATE NOT NULL,
    "data_fim" DATE NOT NULL,
    "motivo" TEXT,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "indisponibilidades_musicos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "indisponibilidades_musicos_usuario_id_data_inicio_idx" ON "indisponibilidades_musicos"("usuario_id", "data_inicio");

-- AddForeignKey
ALTER TABLE "indisponibilidades_musicos" ADD CONSTRAINT "indisponibilidades_musicos_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
