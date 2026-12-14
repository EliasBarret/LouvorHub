import {
  Body,
  CanActivate,
  Controller,
  ExecutionContext,
  HttpCode,
  Injectable,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request } from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';
import { Public } from '../common/decorators/public.decorator';
import { AcordesService } from './acordes.service';
import { WebhookAnaliseDto } from './dto/webhook-analise.dto';

const digest = (valor: string) => createHash('sha256').update(valor).digest();

/** Confere o X-Webhook-Secret antes da validação do corpo (quem não tem o segredo não recebe detalhes). */
@Injectable()
export class SegredoWebhookGuard implements CanActivate {
  constructor(private config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const esperado = this.config.get<string>('ACORDES_WEBHOOK_SECRET')?.trim();
    const recebido = context
      .switchToHttp()
      .getRequest<Request>()
      .header('x-webhook-secret');
    if (
      !esperado ||
      !recebido ||
      !timingSafeEqual(digest(esperado), digest(recebido))
    ) {
      throw new UnauthorizedException('Segredo do webhook inválido.');
    }
    return true;
  }
}

/** Chamado só pelo audio-worker (rede privada). Sem JWT: a autenticação é o segredo compartilhado. */
@ApiExcludeController()
@Public()
@SkipThrottle()
@Controller('api/acordes')
export class AcordesWebhookController {
  constructor(private acordes: AcordesService) {}

  @Post('webhook')
  @HttpCode(200)
  @UseGuards(SegredoWebhookGuard)
  receber(@Body() dto: WebhookAnaliseDto) {
    return this.acordes.receberResultado(dto);
  }
}
