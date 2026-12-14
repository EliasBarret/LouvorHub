import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { AcordesService, MINUTOS_MAXIMOS_PROCESSANDO } from './acordes.service';

@Injectable()
export class AcordesScheduler {
  private readonly logger = new Logger(AcordesScheduler.name);

  constructor(private acordes: AcordesService) {}

  /** Se o worker cair ou o callback se perder, a tela não fica "processando" para sempre. */
  @Cron(CronExpression.EVERY_5_MINUTES)
  async expirarTravadas() {
    try {
      const expiradas = await this.acordes.expirarTravadas();
      if (expiradas > 0) {
        this.logger.warn(
          `${expiradas} análise(s) de acordes sem resposta há mais de ${MINUTOS_MAXIMOS_PROCESSANDO} min marcadas como falha.`,
        );
      }
    } catch (erro) {
      this.logger.error(
        `Falha ao expirar análises travadas: ${(erro as Error).message}`,
      );
    }
  }
}
