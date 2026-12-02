import { Module } from '@nestjs/common';
import { AdminGuard } from '../common/guards/admin.guard';
import { DisponibilidadeService } from './disponibilidade.service';
import { IndisponibilidadesController } from './indisponibilidades.controller';
import { IndisponibilidadesService } from './indisponibilidades.service';

@Module({
  controllers: [IndisponibilidadesController],
  providers: [IndisponibilidadesService, DisponibilidadeService, AdminGuard],
  exports: [DisponibilidadeService],
})
export class IndisponibilidadesModule {}
