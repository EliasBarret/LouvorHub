-- Nova escala (fase 1.1): paleta de cores, pedido de confirmação de presença e dias de cada tipo de culto

-- AlterTable
ALTER TABLE "tipos_culto" ADD COLUMN     "dias_semana" INTEGER[] DEFAULT ARRAY[]::INTEGER[];

-- AlterTable
ALTER TABLE "repertorios" ADD COLUMN     "paleta_cores" JSONB,
ADD COLUMN     "pedir_confirmacao" BOOLEAN NOT NULL DEFAULT false;

-- As escalas já existentes ficam sem pedido de confirmação (nenhuma cobrança retroativa);
-- as novas passam a pedir por padrão, como definido no schema.prisma.
ALTER TABLE "repertorios" ALTER COLUMN "pedir_confirmacao" SET DEFAULT true;
