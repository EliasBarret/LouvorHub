import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Patch,
  Param,
  ParseIntPipe,
  Post,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { NotificacoesService } from './notificacoes.service';
import { PushService } from './push.service';
import {
  CancelarInscricaoPushDto,
  InscricaoPushDto,
} from './dto/inscricao-push.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('Notificações')
@ApiBearerAuth()
@Controller('api/notificacoes')
export class NotificacoesController {
  constructor(
    private notificacoesService: NotificacoesService,
    private pushService: PushService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Listar notificações do usuário' })
  getAll(
    @CurrentUser() user: any,
    @Query('pagina', new ParseIntPipe({ optional: true })) pagina = 0,
    @Query('tamanhoPagina', new ParseIntPipe({ optional: true })) tamanhoPagina = 50,
  ) {
    return this.notificacoesService.getAll(user.id, pagina, tamanhoPagina);
  }

  @Get('nao-lidas/count')
  @ApiOperation({ summary: 'Quantidade de notificações não lidas' })
  getNaoLidas(@CurrentUser() user: any) {
    return this.notificacoesService.getNaoLidasCount(user.id);
  }

  @Patch('marcar-todas-lidas')
  @ApiOperation({ summary: 'Marcar todas as notificações como lidas' })
  @HttpCode(HttpStatus.NO_CONTENT)
  marcarTodasLidas(@CurrentUser() user: any) {
    return this.notificacoesService.marcarTodasLidas(user.id);
  }

  @Patch(':id/lida')
  @ApiOperation({ summary: 'Marcar notificação como lida' })
  marcarLida(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: any) {
    return this.notificacoesService.marcarComoLida(id, user.id);
  }

  @Get('push/chave-publica')
  @ApiOperation({
    summary:
      'Chave pública VAPID para inscrição push (null se o push estiver desativado)',
  })
  getChavePublicaPush() {
    return { chavePublica: this.pushService.chavePublica };
  }

  @Post('push/inscricoes')
  @ApiOperation({
    summary: 'Registrar este aparelho para receber notificações push',
  })
  @HttpCode(HttpStatus.NO_CONTENT)
  inscreverPush(
    @CurrentUser() user: any,
    @Body() dto: InscricaoPushDto,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.pushService.inscrever(user.id, dto, userAgent);
  }

  @Delete('push/inscricoes')
  @ApiOperation({
    summary: 'Parar de receber notificações push neste aparelho',
  })
  @HttpCode(HttpStatus.NO_CONTENT)
  cancelarPush(
    @CurrentUser() user: any,
    @Body() dto: CancelarInscricaoPushDto,
  ) {
    return this.pushService.cancelar(user.id, dto.endpoint);
  }
}
