import { Module } from '@nestjs/common';
import { MusicasModule } from '../musicas/musicas.module';
import { AdminGuard } from '../common/guards/admin.guard';
import { PerfisMusicaGuard } from '../common/guards/perfis-musica.guard';
import { CatalogoController } from './catalogo.controller';
import { CatalogoService } from './catalogo.service';
import { CatalogoCacheService } from './catalogo-cache.service';
import { DeezerClient } from './deezer.client';
import { ItunesClient } from './itunes.client';
import { GetSongBpmClient } from './getsongbpm.client';

@Module({
  imports: [MusicasModule],
  controllers: [CatalogoController],
  providers: [
    CatalogoService,
    CatalogoCacheService,
    DeezerClient,
    ItunesClient,
    GetSongBpmClient,
    AdminGuard,
    PerfisMusicaGuard,
  ],
})
export class CatalogoModule {}
