import { Module } from '@nestjs/common';
import { DisponibilidadeService } from './disponibilidade.service';
import { IndisponibilidadesController } from './indisponibilidades.controller';
import { IndisponibilidadesService } from './indisponibilidades.service';

@Module({
  controllers: [IndisponibilidadesController],
  providers: [IndisponibilidadesService, DisponibilidadeService],
  exports: [DisponibilidadeService],
})
export class IndisponibilidadesModule {}
