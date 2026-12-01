import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  ParseIntPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PerfilMembro } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import {
  GerarEscalaDto,
  GerarMesDto,
  SalvarPreferenciaDto,
} from './dto/gerar-escala.dto';
import { GeracaoEscalaService } from './geracao-escala.service';

type UsuarioLogado = { id: number; perfil: PerfilMembro };

@ApiTags('Escalas')
@ApiBearerAuth()
@Controller('api/escalas')
export class EscalasController {
  constructor(private geracao: GeracaoEscalaService) {}

  @Get('parametros')
  @ApiOperation({
    summary:
      'Parâmetros da geração: funções da igreja, padrões do culto e preferência salva (ADM, Pastor ou Ministro)',
  })
  getParametros(
    @CurrentUser() user: UsuarioLogado,
    @Query('igrejaId', ParseIntPipe) igrejaId: number,
    @Query('tipoCultoId', new ParseIntPipe({ optional: true }))
    tipoCultoId?: number,
  ) {
    return this.geracao.getParametros(user, igrejaId, tipoCultoId);
  }

  @Post('sugestao')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Sugere músicas e equipe para uma data. Não grava nada: o ministro revisa e envia pelo assistente.',
  })
  sugerir(@CurrentUser() user: UsuarioLogado, @Body() dto: GerarEscalaDto) {
    return this.geracao.sugerir(user, dto);
  }

  @Post('sugestao-mes')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Sugere as escalas de todas as ocorrências do culto num mês. Não grava nada.',
  })
  sugerirMes(@CurrentUser() user: UsuarioLogado, @Body() dto: GerarMesDto) {
    return this.geracao.sugerirMes(user, dto);
  }

  @Get('preferencias')
  @ApiOperation({ summary: 'Parâmetros salvos como padrão de um culto' })
  getPreferencia(
    @CurrentUser() user: UsuarioLogado,
    @Query('igrejaId', ParseIntPipe) igrejaId: number,
    @Query('tipoCultoId', ParseIntPipe) tipoCultoId: number,
  ) {
    return this.geracao.obterPreferencia(user, igrejaId, tipoCultoId);
  }

  @Put('preferencias')
  @ApiOperation({ summary: 'Salvar os parâmetros como padrão de um culto' })
  salvarPreferencia(
    @CurrentUser() user: UsuarioLogado,
    @Body() dto: SalvarPreferenciaDto,
  ) {
    return this.geracao.salvarPreferencia(user, dto);
  }
}
