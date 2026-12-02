import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export const DIA_MS = 24 * 60 * 60 * 1000;

/** Cache no Postgres (sobrevive ao sleep do Render): gêneros de álbum, iTunes e ranking. */
@Injectable()
export class CatalogoCacheService {
  private readonly logger = new Logger(CatalogoCacheService.name);

  constructor(private prisma: PrismaService) {}

  async obter<T>(chave: string): Promise<T | undefined> {
    const item = await this.prisma.catalogoCache.findUnique({
      where: { chave },
    });
    if (!item || item.expiraEm.getTime() < Date.now()) return undefined;
    return item.valor as T;
  }

  async obterVarios<T>(chaves: string[]): Promise<Map<string, T>> {
    if (chaves.length === 0) return new Map();
    const itens = await this.prisma.catalogoCache.findMany({
      where: { chave: { in: chaves }, expiraEm: { gt: new Date() } },
    });
    return new Map(itens.map((item) => [item.chave, item.valor as T]));
  }

  async guardar(chave: string, valor: unknown, ttlMs: number): Promise<void> {
    const dados = {
      valor: valor as Prisma.InputJsonValue,
      expiraEm: new Date(Date.now() + ttlMs),
    };
    await this.prisma.catalogoCache.upsert({
      where: { chave },
      create: { chave, ...dados },
      update: dados,
    });
  }

  async remover(chave: string): Promise<void> {
    await this.prisma.catalogoCache.deleteMany({ where: { chave } });
  }

  /** Só apaga cache vencido; não notifica ninguém. */
  @Cron(CronExpression.EVERY_DAY_AT_4AM)
  async limparExpirados(): Promise<void> {
    const { count } = await this.prisma.catalogoCache.deleteMany({
      where: { expiraEm: { lt: new Date() } },
    });
    if (count)
      this.logger.log(`Cache do catálogo: ${count} itens vencidos removidos.`);
  }
}
