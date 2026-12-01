-- Confirmação de presença por escala (fase 1.2)

-- CreateEnum
CREATE TYPE "StatusPresenca" AS ENUM ('pendente', 'confirmado', 'recusado');

-- AlterEnum
ALTER TYPE "TipoNotificacao" ADD VALUE IF NOT EXISTS 'presenca_recusada';
ALTER TYPE "TipoNotificacao" ADD VALUE IF NOT EXISTS 'lembrete_presenca';

-- AlterTable
ALTER TABLE "escalacoes_musicos" ADD COLUMN     "motivo_recusa" TEXT,
ADD COLUMN     "respondido_em" TIMESTAMP(3),
ADD COLUMN     "status_presenca" "StatusPresenca" NOT NULL DEFAULT 'confirmado';

-- As escalações que já existem entram como confirmadas (nenhuma cobrança retroativa);
-- as novas começam pendentes, como definido no schema.prisma.
ALTER TABLE "escalacoes_musicos" ALTER COLUMN "status_presenca" SET DEFAULT 'pendente';
