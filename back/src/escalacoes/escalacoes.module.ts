import { Module } from '@nestjs/common';
import { EscalacoesController } from './escalacoes.controller';
import { EscalacoesService } from './escalacoes.service';
import { NotificacoesModule } from '../notificacoes/notificacoes.module';
import { IndisponibilidadesModule } from '../indisponibilidades/indisponibilidades.module';

@Module({
  imports: [NotificacoesModule, IndisponibilidadesModule],
  controllers: [EscalacoesController],
  providers: [EscalacoesService],
  exports: [EscalacoesService],
})
export class EscalacoesModule {}
