import {
  Body,
  Controller,
  DefaultValuePipe,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { StatusAnaliseAcordes } from '@prisma/client';
import type { Response } from 'express';
import { tmpdir } from 'node:os';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { PerfisDeteccaoAcordesGuard } from '../common/guards/perfis-deteccao-acordes.guard';
import {
  AcordesService,
  MAX_BYTES_AUDIO,
  ResultadoPedido,
} from './acordes.service';
import type { ArquivoAudio } from './acordes.service';
import { AnalisarYoutubeDto } from './dto/analisar-youtube.dto';

/** 200 quando o resultado já está pronto (cache ou falha); 202 enquanto processa. */
function responder(res: Response, { analise }: ResultadoPedido) {
  const andamento: StatusAnaliseAcordes[] = [
    StatusAnaliseAcordes.pendente,
    StatusAnaliseAcordes.processando,
  ];
  res.status(andamento.includes(analise.status) ? 202 : 200);
  return analise;
}

@ApiTags('Detecção de acordes')
@ApiBearerAuth()
@UseGuards(PerfisDeteccaoAcordesGuard)
@Controller('api/acordes')
export class AcordesController {
  constructor(private acordes: AcordesService) {}

  @Get()
  @ApiOperation({ summary: 'Minhas análises (sem os acordes) e a cota do dia' })
  listar(
    @CurrentUser() user: { id: number },
    @Query('pagina', new DefaultValuePipe(0), ParseIntPipe) pagina: number,
    @Query('tamanho', new DefaultValuePipe(50), ParseIntPipe) tamanho: number,
  ) {
    return this.acordes.listar(user.id, pagina, tamanho);
  }

  @Post('youtube')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Analisar um vídeo do YouTube (200 se já analisado, 202 enquanto processa)',
  })
  async youtube(
    @Body() dto: AnalisarYoutubeDto,
    @CurrentUser() user: { id: number },
    @Res({ passthrough: true }) res: Response,
  ) {
    return responder(
      res,
      await this.acordes.analisarYoutube(user.id, dto.link),
    );
  }

  @Post('upload')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Analisar um arquivo de áudio (até 20 MB); o link do YouTube é só referência',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        arquivo: { type: 'string', format: 'binary' },
        linkReferencia: { type: 'string' },
      },
    },
  })
  // Em disco, não na memória: o processo roda com pouca memória (--max-old-space-size=400).
  @UseInterceptors(
    FileInterceptor('arquivo', {
      dest: tmpdir(),
      limits: { fileSize: MAX_BYTES_AUDIO, files: 1, fields: 4 },
    }),
  )
  async upload(
    @UploadedFile() arquivo: ArquivoAudio | undefined,
    // Campo solto (não DTO): um erro de validação aqui deixaria o arquivo temporário para trás.
    @Body('linkReferencia') linkReferencia: string | undefined,
    @CurrentUser() user: { id: number },
    @Res({ passthrough: true }) res: Response,
  ) {
    return responder(
      res,
      await this.acordes.analisarUpload(
        user.id,
        arquivo,
        typeof linkReferencia === 'string' ? linkReferencia : undefined,
      ),
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Status e resultado de uma análise' })
  obter(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: { id: number },
  ) {
    return this.acordes.obter(user.id, id);
  }

  @Delete(':id/solicitacao')
  @ApiOperation({ summary: 'Remover a análise do meu histórico' })
  async remover(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: { id: number },
  ) {
    await this.acordes.removerDoHistorico(user.id, id);
    return null;
  }
}
