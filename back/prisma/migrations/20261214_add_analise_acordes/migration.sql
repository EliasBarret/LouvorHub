-- Detecção de acordes a partir do YouTube ou de um áudio enviado (só acrescenta tipos e tabelas)

-- CreateEnum
CREATE TYPE "StatusAnaliseAcordes" AS ENUM ('pendente', 'processando', 'concluida', 'falhou');

-- CreateEnum
CREATE TYPE "OrigemAnaliseAcordes" AS ENUM ('youtube', 'upload');

-- AlterEnum
ALTER TYPE "TipoNotificacao" ADD VALUE 'analise_acordes_concluida';
ALTER TYPE "TipoNotificacao" ADD VALUE 'analise_acordes_falhou';

-- CreateTable
CREATE TABLE "analises_acordes" (
    "id" SERIAL NOT NULL,
    "origem" "OrigemAnaliseAcordes" NOT NULL,
    "youtube_id" TEXT,
    "hash_arquivo" TEXT,
    "link_referencia" TEXT,
    "titulo" TEXT,
    "duracao_seg" INTEGER,
    "tom_detectado" TEXT,
    "bpm" DOUBLE PRECISION,
    "status" "StatusAnaliseAcordes" NOT NULL DEFAULT 'pendente',
    "motivo_falha" TEXT,
    "mensagem_erro" TEXT,
    "acordes" JSONB,
    "batidas" JSONB,
    "versao_analisador" TEXT,
    "solicitado_por_id" INTEGER,
    "iniciado_em" TIMESTAMP(3),
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "analises_acordes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "solicitacoes_analise_acordes" (
    "id" SERIAL NOT NULL,
    "analise_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "solicitacoes_analise_acordes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "analises_acordes_youtube_id_key" ON "analises_acordes"("youtube_id");

-- CreateIndex
CREATE UNIQUE INDEX "analises_acordes_hash_arquivo_key" ON "analises_acordes"("hash_arquivo");

-- CreateIndex
CREATE INDEX "analises_acordes_status_idx" ON "analises_acordes"("status");

-- CreateIndex
CREATE INDEX "analises_acordes_solicitado_por_id_iniciado_em_idx" ON "analises_acordes"("solicitado_por_id", "iniciado_em");

-- CreateIndex
CREATE INDEX "solicitacoes_analise_acordes_usuario_id_criado_em_idx" ON "solicitacoes_analise_acordes"("usuario_id", "criado_em");

-- CreateIndex
CREATE UNIQUE INDEX "solicitacoes_analise_acordes_analise_id_usuario_id_key" ON "solicitacoes_analise_acordes"("analise_id", "usuario_id");

-- AddForeignKey
ALTER TABLE "analises_acordes" ADD CONSTRAINT "analises_acordes_solicitado_por_id_fkey" FOREIGN KEY ("solicitado_por_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "solicitacoes_analise_acordes" ADD CONSTRAINT "solicitacoes_analise_acordes_analise_id_fkey" FOREIGN KEY ("analise_id") REFERENCES "analises_acordes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "solicitacoes_analise_acordes" ADD CONSTRAINT "solicitacoes_analise_acordes_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
