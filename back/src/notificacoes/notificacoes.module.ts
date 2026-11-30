import { Module } from '@nestjs/common';
import { NotificacoesController } from './notificacoes.controller';
import { NotificacoesService } from './notificacoes.service';
import { NotificacoesScheduler } from './notificacoes.scheduler';
import { PushService } from './push.service';

@Module({
  controllers: [NotificacoesController],
  providers: [NotificacoesService, NotificacoesScheduler, PushService],
  exports: [NotificacoesService],
})
export class NotificacoesModule {}
