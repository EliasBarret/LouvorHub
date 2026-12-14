import { Module } from '@nestjs/common';
import { NotificacoesModule } from '../notificacoes/notificacoes.module';
import { PerfisDeteccaoAcordesGuard } from '../common/guards/perfis-deteccao-acordes.guard';
import { AcordesController } from './acordes.controller';
import {
  AcordesWebhookController,
  SegredoWebhookGuard,
} from './acordes-webhook.controller';
import { AcordesService } from './acordes.service';
import { AcordesScheduler } from './acordes.scheduler';
import { AudioWorkerClient } from './audio-worker.client';

@Module({
  imports: [NotificacoesModule],
  controllers: [AcordesController, AcordesWebhookController],
  providers: [
    AcordesService,
    AcordesScheduler,
    AudioWorkerClient,
    PerfisDeteccaoAcordesGuard,
    SegredoWebhookGuard,
  ],
})
export class AcordesModule {}
