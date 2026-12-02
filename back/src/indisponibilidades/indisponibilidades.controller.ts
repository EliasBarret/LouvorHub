import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseBoolPipe,
  ParseIntPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PerfilMembro } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AdminGuard } from '../common/guards/admin.guard';
import {
  CreateIndisponibilidadeDto,
  UpdateIndisponibilidadeDto,
} from './dto/create-indisponibilidade.dto';
import { DisponibilidadeService } from './disponibilidade.service';
import { IndisponibilidadesService } from './indisponibilidades.service';

type UsuarioLogado = { id: number; perfil: PerfilMembro };

@ApiTags('Indisponibilidades')
@ApiBearerAuth()
@Controller('api')
export class IndisponibilidadesController {
  constructor(
    private indisponibilidades: IndisponibilidadesService,
    private disponibilidade: DisponibilidadeService,
  ) {}

  @Get('indisponibilidades')
  @ApiOperation({
    summary:
      'Minhas indisponibilidades (por padrão, só as que ainda não terminaram)',
  })
  listar(
    @CurrentUser() user: UsuarioLogado,
    @Query('todas', new ParseBoolPipe({ optional: true })) todas?: boolean,
  ) {
    return this.indisponibilidades.listar(user.id, todas);
  }

  @Get('usuarios/:usuarioId/indisponibilidades')
  @UseGuards(AdminGuard)
  @ApiOperation({
    summary: 'Histórico de ausências de um usuário, com datas e motivos (ADM)',
  })
  listarDoUsuario(@Param('usuarioId', ParseIntPipe) usuarioId: number) {
    return this.indisponibilidades.listar(usuarioId, true);
  }

  @Post('indisponibilidades')
  @ApiOperation({
    summary: 'Informar um período em que não posso ser escalado',
  })
  criar(
    @CurrentUser() user: UsuarioLogado,
    @Body() dto: CreateIndisponibilidadeDto,
  ) {
    return this.indisponibilidades.criar(user.id, dto);
  }

  @Put('indisponibilidades/:id')
  @ApiOperation({ summary: 'Alterar uma das minhas indisponibilidades' })
  atualizar(
    @CurrentUser() user: UsuarioLogado,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateIndisponibilidadeDto,
  ) {
    return this.indisponibilidades.atualizar(user.id, id, dto);
  }

  @Delete('indisponibilidades/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remover uma das minhas indisponibilidades' })
  remover(
    @CurrentUser() user: UsuarioLogado,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.indisponibilidades.remover(user.id, id);
  }

  @Get('igrejas/:igrejaId/disponibilidade')
  @ApiOperation({
    summary:
      'Disponibilidade dos membros da igreja numa data (ADM, Pastor ou Ministro)',
  })
  async getDisponibilidade(
    @CurrentUser() user: UsuarioLogado,
    @Param('igrejaId', ParseIntPipe) igrejaId: number,
    @Query('data') data: string,
    @Query('excluirRepertorioId', new ParseIntPipe({ optional: true }))
    excluirRepertorioId?: number,
  ) {
    await this.disponibilidade.validarAcesso(user, igrejaId);
    return this.disponibilidade.getDisponibilidade(igrejaId, data, {
      excluirRepertorioId,
    });
  }
}
