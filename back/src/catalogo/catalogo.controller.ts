import {
  Body,
  Controller,
  Get,
  Param,
  ParseEnumPipe,
  ParseIntPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CatalogoService } from './catalogo.service';
import type { FiltroCuradoria } from './catalogo.service';
import {
  BloquearArtistaDto,
  StatusArtistaDto,
} from './dto/artista-catalogo.dto';
import { AdminGuard } from '../common/guards/admin.guard';
import { PerfisMusicaGuard } from '../common/guards/perfis-musica.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

const FILTROS_CURADORIA = {
  bloqueado: 'bloqueado',
  confiavel: 'confiavel',
  revisar: 'revisar',
} as const;

@ApiTags('Catálogo gospel')
@ApiBearerAuth()
@UseGuards(PerfisMusicaGuard)
@Controller('api/musicas/catalogo')
export class CatalogoController {
  constructor(private catalogo: CatalogoService) {}

  @Get('buscar')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Busca na biblioteca e no catálogo gospel (Deezer, com filtro anti-secular)',
  })
  buscar(@Query('q') q = '') {
    return this.catalogo.buscar(String(q));
  }

  @Get('sugestoes')
  @ApiOperation({
    summary: 'Sugestões do ranking gospel que ainda não estão na biblioteca',
  })
  sugestoes() {
    return this.catalogo.sugestoes();
  }

  @Get('faixa/:id')
  @ApiOperation({
    summary: 'Dados de uma faixa do Deezer para pré-preencher o cadastro',
  })
  faixa(@Param('id', ParseIntPipe) id: number) {
    return this.catalogo.faixa(id);
  }

  @Get('artistas')
  @UseGuards(AdminGuard)
  @ApiOperation({
    summary: 'Curadoria (ADM): artistas bloqueados, confiáveis ou para revisar',
  })
  listarArtistas(
    @Query('status', new ParseEnumPipe(FILTROS_CURADORIA, { optional: true }))
    status?: FiltroCuradoria,
  ) {
    return this.catalogo.listarArtistas(status);
  }

  @Put('artistas/:id')
  @UseGuards(AdminGuard)
  @ApiOperation({
    summary: 'Curadoria (ADM): confiar, bloquear ou voltar ao automático',
  })
  definirStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: StatusArtistaDto,
    @CurrentUser() user: { id: number },
  ) {
    return this.catalogo.definirStatus(id, dto.status, user.id);
  }

  @Post('artistas/bloquear')
  @UseGuards(AdminGuard)
  @ApiOperation({
    summary: 'Curadoria (ADM): bloquear o artista de um resultado de busca',
  })
  bloquear(
    @Body() dto: BloquearArtistaDto,
    @CurrentUser() user: { id: number },
  ) {
    return this.catalogo.bloquear(dto.externoId, dto.nome.trim(), user.id);
  }
}
