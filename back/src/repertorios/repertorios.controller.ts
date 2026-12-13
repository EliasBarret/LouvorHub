import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Patch,
  Body,
  Param,
  ParseIntPipe,
  Query,
  HttpCode,
  HttpStatus,
  ForbiddenException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PerfilMembro } from '@prisma/client';
import { RepertoriosService } from './repertorios.service';
import { CreateRepertorioDto, DefinirConducaoDto, UpdateRepertorioDto } from './dto/create-repertorio.dto';
import { ReprovacaoDto } from './dto/aprovacao.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('Repertórios')
@ApiBearerAuth()
@Controller('api/repertorios')
export class RepertoriosController {
  constructor(private repertoriosService: RepertoriosService) {}

  @Get()
  @ApiOperation({ summary: 'Listar repertórios' })
  getAll(
    @Query('pagina', new ParseIntPipe({ optional: true })) pagina = 0,
    @Query('tamanhoPagina', new ParseIntPipe({ optional: true })) tamanhoPagina = 50,
    @CurrentUser() user: any,
  ) {
    return this.repertoriosService.getAll(pagina, tamanhoPagina, user);
  }

  @Get('pendentes')
  @ApiOperation({ summary: 'Listar repertórios pendentes de aprovação' })
  getPendentes(@CurrentUser() user: any) {
    return this.repertoriosService.getPendentes(user);
  }

  @Get('tipos-culto')
  @ApiOperation({ summary: 'Listar tipos de culto disponíveis' })
  getTiposCulto() {
    return this.repertoriosService.getTiposCulto();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Buscar repertório por ID' })
  getById(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: any) {
    return this.repertoriosService.getByIdForUsuario(id, user);
  }

  @Post()
  @ApiOperation({ summary: 'Criar novo repertório' })
  create(@Body() dto: CreateRepertorioDto, @CurrentUser() user: any) {
    const perfisPermitidos = ['ADM', 'Pastor', 'Ministro'];
    if (!perfisPermitidos.includes(user.perfil)) {
      throw new ForbiddenException('Apenas Administrador, Pastor ou Ministro podem criar repertórios.');
    }
    return this.repertoriosService.create(dto, user.id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Atualizar repertório (ADM, Pastor ou Ministro)' })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateRepertorioDto,
    @CurrentUser() user: any,
  ) {
    const perfisPermitidos = ['ADM', 'Pastor', 'Ministro'];
    if (!perfisPermitidos.includes(user.perfil)) {
      throw new ForbiddenException('Apenas Administrador, Pastor ou Ministro podem editar repertórios.');
    }
    return this.repertoriosService.update(id, dto);
  }

  @Patch(':id/musicas/:musicaId/conducao')
  @ApiOperation({ summary: 'Definir quem conduz uma música da escala (ADM, Pastor ou Ministro)' })
  definirConducao(
    @Param('id', ParseIntPipe) id: number,
    @Param('musicaId', ParseIntPipe) musicaId: number,
    @Body() dto: DefinirConducaoDto,
    @CurrentUser() user: any,
  ) {
    const perfisPermitidos = ['ADM', 'Pastor', 'Ministro'];
    if (!perfisPermitidos.includes(user.perfil)) {
      throw new ForbiddenException('Apenas Administrador, Pastor ou Ministro podem definir a condução.');
    }
    return this.repertoriosService.definirConducao(id, musicaId, dto.usuarioId ?? null);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Excluir escala (ADM, Pastor ou Ministro)' })
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: { id: number; perfil: PerfilMembro }) {
    return this.repertoriosService.remove(id, user);
  }

  @Patch(':id/publicar')
  @ApiOperation({ summary: 'Publicar repertório (enviar para aprovação)' })
  publicar(@Param('id', ParseIntPipe) id: number) {
    return this.repertoriosService.publicar(id);
  }

  @Patch(':id/aprovar')
  @ApiOperation({ summary: 'Aprovar repertório (pastor)' })
  aprovar(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: any) {
    return this.repertoriosService.aprovar(id, user.id);
  }

  @Patch(':id/reprovar')
  @ApiOperation({ summary: 'Reprovar repertório (pastor)' })
  reprovar(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: any,
    @Body() dto: ReprovacaoDto,
  ) {
    return this.repertoriosService.reprovar(id, user.id, dto);
  }
}
