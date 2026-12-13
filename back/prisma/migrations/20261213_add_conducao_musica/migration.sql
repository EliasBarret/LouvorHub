-- Responsável por conduzir cada música do repertório (feature #003)

-- AlterTable
ALTER TABLE "repertorios_musicas" ADD COLUMN "conducao_id" INTEGER;

-- AddForeignKey
ALTER TABLE "repertorios_musicas" ADD CONSTRAINT "repertorios_musicas_conducao_id_fkey" FOREIGN KEY ("conducao_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;
