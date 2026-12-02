
-- CreateEnum
CREATE TYPE "FormatoMusica" AS ENUM ('musica', 'medley');

-- CreateEnum
CREATE TYPE "OrigemMusica" AS ENUM ('manual', 'deezer', 'importacao');

-- CreateEnum
CREATE TYPE "StatusArtistaCatalogo" AS ENUM ('automatico', 'confiavel', 'bloqueado');

-- AlterTable
ALTER TABLE "musicas" ADD COLUMN     "capa_url" TEXT,
ADD COLUMN     "duracao_seg" INTEGER,
ADD COLUMN     "externo_id" TEXT,
ADD COLUMN     "formato" "FormatoMusica" NOT NULL DEFAULT 'musica',
ADD COLUMN     "isrc" TEXT,
ADD COLUMN     "origem" "OrigemMusica" NOT NULL DEFAULT 'manual';

-- AlterTable
ALTER TABLE "repertorios_musicas" ADD COLUMN     "versao_id" INTEGER;

-- CreateTable
CREATE TABLE "musicas_versoes" (
    "id" SERIAL NOT NULL,
    "musica_id" INTEGER NOT NULL,
    "nome" TEXT NOT NULL,
    "principal" BOOLEAN NOT NULL DEFAULT false,
    "tom" TEXT NOT NULL DEFAULT '',
    "tom_feminino" TEXT NOT NULL DEFAULT '',
    "bpm" INTEGER NOT NULL DEFAULT 0,
    "duracao_seg" INTEGER,
    "tipos" "TipoMusica"[] DEFAULT ARRAY[]::"TipoMusica"[],
    "link_youtube" TEXT NOT NULL DEFAULT '',
    "link_spotify" TEXT NOT NULL DEFAULT '',
    "link_cifra" TEXT NOT NULL DEFAULT '',
    "referencias" JSONB,
    "observacoes" TEXT NOT NULL DEFAULT '',
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "musicas_versoes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "medleys_partes" (
    "id" SERIAL NOT NULL,
    "medley_id" INTEGER NOT NULL,
    "musica_id" INTEGER NOT NULL,
    "versao_id" INTEGER,
    "ordem" INTEGER NOT NULL,
    "tom" TEXT,
    "trecho" TEXT,

    CONSTRAINT "medleys_partes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "artistas_catalogo" (
    "id" SERIAL NOT NULL,
    "provedor" TEXT NOT NULL DEFAULT 'deezer',
    "externo_id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "status" "StatusArtistaCatalogo" NOT NULL DEFAULT 'automatico',
    "albuns_gospel" INTEGER NOT NULL DEFAULT 0,
    "albuns_outros" INTEGER NOT NULL DEFAULT 0,
    "atualizado_por_id" INTEGER,
    "atualizado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "artistas_catalogo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalogo_cache" (
    "chave" TEXT NOT NULL,
    "valor" JSONB NOT NULL,
    "expira_em" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "catalogo_cache_pkey" PRIMARY KEY ("chave")
);

-- CreateIndex
CREATE INDEX "musicas_versoes_musica_id_idx" ON "musicas_versoes"("musica_id");

-- CreateIndex
CREATE INDEX "medleys_partes_musica_id_idx" ON "medleys_partes"("musica_id");

-- CreateIndex
CREATE UNIQUE INDEX "medleys_partes_medley_id_ordem_key" ON "medleys_partes"("medley_id", "ordem");

-- CreateIndex
CREATE UNIQUE INDEX "artistas_catalogo_provedor_externo_id_key" ON "artistas_catalogo"("provedor", "externo_id");

-- CreateIndex
CREATE INDEX "catalogo_cache_expira_em_idx" ON "catalogo_cache"("expira_em");

-- CreateIndex
CREATE UNIQUE INDEX "musicas_origem_externo_id_key" ON "musicas"("origem", "externo_id");

-- AddForeignKey
ALTER TABLE "musicas_versoes" ADD CONSTRAINT "musicas_versoes_musica_id_fkey" FOREIGN KEY ("musica_id") REFERENCES "musicas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "medleys_partes" ADD CONSTRAINT "medleys_partes_medley_id_fkey" FOREIGN KEY ("medley_id") REFERENCES "musicas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "medleys_partes" ADD CONSTRAINT "medleys_partes_musica_id_fkey" FOREIGN KEY ("musica_id") REFERENCES "musicas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "medleys_partes" ADD CONSTRAINT "medleys_partes_versao_id_fkey" FOREIGN KEY ("versao_id") REFERENCES "musicas_versoes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "repertorios_musicas" ADD CONSTRAINT "repertorios_musicas_versao_id_fkey" FOREIGN KEY ("versao_id") REFERENCES "musicas_versoes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Migração de dados: cada música existente ganha a versão "Original" (principal), espelho dos campos atuais.
-- COALESCE: em produção algumas colunas antigas aceitam NULL (ex.: link_spotify), as da versão não.
-- NOT EXISTS: pode ser repetido sem duplicar (preenche músicas criadas depois pelo app antigo).
INSERT INTO "musicas_versoes" ("musica_id", "nome", "principal", "tom", "tom_feminino", "bpm", "tipos", "link_youtube", "link_spotify", "ordem")
SELECT m."id", 'Original', true, COALESCE(m."tom", ''), COALESCE(m."tom_feminino", ''), COALESCE(m."bpm", 0),
       COALESCE(m."tipos", ARRAY[]::"TipoMusica"[]), COALESCE(m."link_youtube", ''), COALESCE(m."link_spotify", ''), 0
FROM "musicas" m
WHERE NOT EXISTS (SELECT 1 FROM "musicas_versoes" v WHERE v."musica_id" = m."id");
