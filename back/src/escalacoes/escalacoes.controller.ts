import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  ParseIntPipe,
  HttpCode,
  HttpStatus,
  ForbiddenException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { EscalacoesService } from './escalacoes.service';
import { CreateEscalacaoDto } from './dto/create-escalacao.dto';
import { ConfirmacaoDto } from './dto/confirmacao.dto';
import { PresencaDto, SubstituirDto } from './dto/presenca.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';

const PERFIS_QUE_GERENCIAM = ['ADM', 'Pastor', 'Ministro'];

function exigirGestao(user: { perfil: string }) {
  if (!PERFIS_QUE_GERENCIAM.includes(user.perfil)) {
    throw new ForbiddenException('Apenas Administrador, Pastor ou Ministro podem gerenciar a equipe.');
  }
}

@ApiTags('Escalações')
@ApiBearerAuth()
@Controller('api')
export class EscalacoesController {
  constructor(private escalacaoService: EscalacoesService) {}

  @Get('escalacoes/minhas')
  @ApiOperation({ summary: 'Resumo das escalações do usuário logado' })
  getMinhas(@CurrentUser() user: any) {
    return this.escalacaoService.getMinhasEscalacoes(user.id, user.perfil);
  }

  @Get('escalacoes/detalhe/:repertorioId')
  @ApiOperation({ summary: 'Detalhe de escalação do usuário para um repertório' })
  getDetalhe(
    @Param('repertorioId', ParseIntPipe) repertorioId: number,
    @CurrentUser() user: any,
  ) {
    return this.escalacaoService.getDetalhe(repertorioId, user.id, user.perfil);
  }

  @Patch('escalacoes/:repertorioId/presenca')
  @ApiOperation({ summary: 'Confirmar ou recusar a própria presença na escala' })
  responderPresenca(
    @Param('repertorioId', ParseIntPipe) repertorioId: number,
    @Body() dto: PresencaDto,
    @CurrentUser() user: any,
  ) {
    return this.escalacaoService.responderPresenca(user.id, repertorioId, dto);
  }

  @Post('escalacoes/:repertorioId/substituir')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Substituir uma pessoa por outra em todas as músicas dela (ADM, Pastor ou Ministro)' })
  substituir(
    @Param('repertorioId', ParseIntPipe) repertorioId: number,
    @Body() dto: SubstituirDto,
    @CurrentUser() user: any,
  ) {
    exigirGestao(user);
    return this.escalacaoService.substituir(user, repertorioId, dto);
  }

  @Get('escalacoes/:repertorioId/substitutos/:usuarioId')
  @ApiOperation({ summary: 'Sugestões de quem pode assumir o lugar de alguém na escala' })
  getSubstitutos(
    @Param('repertorioId', ParseIntPipe) repertorioId: number,
    @Param('usuarioId', ParseIntPipe) usuarioId: number,
    @CurrentUser() user: any,
  ) {
    exigirGestao(user);
    return this.escalacaoService.getSubstitutos(user, repertorioId, usuarioId);
  }

  @Post('escalacoes/:repertorioId/lembrar')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Lembrar todos que ainda não responderam a presença' })
  lembrarTodos(
    @Param('repertorioId', ParseIntPipe) repertorioId: number,
    @CurrentUser() user: any,
  ) {
    exigirGestao(user);
    return this.escalacaoService.lembrar(user, repertorioId);
  }

  @Post('escalacoes/:repertorioId/lembrar/:usuarioId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Lembrar uma pessoa que ainda não respondeu a presença' })
  lembrar(
    @Param('repertorioId', ParseIntPipe) repertorioId: number,
    @Param('usuarioId', ParseIntPipe) usuarioId: number,
    @CurrentUser() user: any,
  ) {
    exigirGestao(user);
    return this.escalacaoService.lembrar(user, repertorioId, usuarioId);
  }

  @Post('escalacoes')
  @ApiOperation({ summary: 'Escalar músico em um repertório' })
  escalar(@Body() dto: CreateEscalacaoDto) {
    return this.escalacaoService.escalar(dto);
  }

  @Delete('escalacoes/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remover músico de um repertório' })
  remover(@Param('id', ParseIntPipe) id: number) {
    return this.escalacaoService.remover(id);
  }

  @Post('confirmacoes')
  @ApiOperation({ summary: 'Confirmar/negar conhecimento de uma música' })
  confirmar(@Body() dto: ConfirmacaoDto) {
    return this.escalacaoService.confirmar(dto);
  }

  @Get('confirmacoes/repertorio/:id')
  @ApiOperation({ summary: 'Visão geral das confirmações de um repertório' })
  getConfirmacoes(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: any) {
    return this.escalacaoService.getConfirmacoesRepertorio(id, user.id, user.perfil);
  }
}
