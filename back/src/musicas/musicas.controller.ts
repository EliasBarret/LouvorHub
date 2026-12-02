import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  ParseIntPipe,
  ParseEnumPipe,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { FormatoMusica } from '@prisma/client';
import { MusicasService } from './musicas.service';
import { CreateMusicaDto, UpdateMusicaDto } from './dto/create-musica.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('Musicas')
@ApiBearerAuth()
@Controller('api/musicas')
export class MusicasController {
  constructor(private musicasService: MusicasService) {}

  @Get()
  @ApiOperation({ summary: 'Listar todas as músicas (filtro opcional por formato: musica | medley)' })
  getAll(
    @Query('pagina', new ParseIntPipe({ optional: true })) pagina = 0,
    @Query('tamanhoPagina', new ParseIntPipe({ optional: true })) tamanhoPagina = 50,
    @Query('formato', new ParseEnumPipe(FormatoMusica, { optional: true })) formato?: FormatoMusica,
  ) {
    return this.musicasService.getAll(pagina, tamanhoPagina, formato);
  }

  @Get('buscar')
  @ApiOperation({ summary: 'Buscar músicas por título, artista ou tom' })
  buscar(@Query('q') q = '') {
    return this.musicasService.buscar(q);
  }

  @Get('tags')
  @ApiOperation({ summary: 'Listar tags disponíveis' })
  getTags() {
    return this.musicasService.getTags();
  }

  @Get('tons')
  @ApiOperation({ summary: 'Listar tons disponíveis' })
  getTons() {
    return this.musicasService.getTons();
  }

  @Get('instrumentos')
  @ApiOperation({ summary: 'Listar instrumentos disponíveis' })
  getInstrumentos() {
    return this.musicasService.getInstrumentos();
  }

  @Get('uso')
  @ApiOperation({
    summary: 'Uso das músicas nos repertórios (última vez, próxima vez e vezes no período)',
  })
  getUso(
    @Query('igrejaId', new ParseIntPipe({ optional: true })) igrejaId?: number,
    @Query('meses', new ParseIntPipe({ optional: true })) meses?: number,
    @Query('excluirRepertorioId', new ParseIntPipe({ optional: true })) excluirRepertorioId?: number,
  ) {
    return this.musicasService.getUso({ igrejaId, meses, excluirRepertorioId });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Buscar música por ID' })
  getById(@Param('id', ParseIntPipe) id: number) {
    return this.musicasService.getById(id);
  }

  @Get(':id/historico')
  @ApiOperation({ summary: 'Histórico de uso da música em repertórios (últimos 10)' })
  getHistorico(@Param('id', ParseIntPipe) id: number) {
    return this.musicasService.getHistorico(id);
  }

  @Post()
  @ApiOperation({ summary: 'Criar nova música' })
  create(@Body() dto: CreateMusicaDto, @CurrentUser() user: any) {
    return this.musicasService.create(dto, user.id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Atualizar música' })
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateMusicaDto) {
    return this.musicasService.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remover música' })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.musicasService.remove(id);
  }
}
