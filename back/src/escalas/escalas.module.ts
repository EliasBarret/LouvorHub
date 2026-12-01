import { Module } from '@nestjs/common';
import { IndisponibilidadesModule } from '../indisponibilidades/indisponibilidades.module';
import { EscalasController } from './escalas.controller';
import { GeracaoEscalaService } from './geracao-escala.service';

@Module({
  imports: [IndisponibilidadesModule],
  controllers: [EscalasController],
  providers: [GeracaoEscalaService],
})
export class EscalasModule {}
