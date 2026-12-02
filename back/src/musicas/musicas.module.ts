import { Module } from '@nestjs/common';
import { MusicasController } from './musicas.controller';
import { MusicasService } from './musicas.service';
import { ImportacaoController } from './importacao/importacao.controller';
import { ImportacaoService } from './importacao/importacao.service';
import { PerfisMusicaGuard } from '../common/guards/perfis-musica.guard';

@Module({
  // Importação antes: rotas literais (`importar/...`) não podem cair em `:id`.
  controllers: [ImportacaoController, MusicasController],
  providers: [MusicasService, ImportacaoService, PerfisMusicaGuard],
  exports: [MusicasService],
})
export class MusicasModule {}
