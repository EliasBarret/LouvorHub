import {
  Controller,
  Get,
  ParseBoolPipe,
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
import type { Response } from 'express';
import { ImportacaoService, XLSX_MIME } from './importacao.service';
import type { ArquivoEnviado } from './importacao.service';
import { MAX_BYTES_IMPORTACAO } from './planilha';
import { PerfisMusicaGuard } from '../../common/guards/perfis-musica.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Musicas')
@ApiBearerAuth()
@UseGuards(PerfisMusicaGuard)
@Controller('api/musicas/importar')
export class ImportacaoController {
  constructor(private importacao: ImportacaoService) {}

  @Get('modelo')
  @ApiOperation({ summary: 'Baixar o modelo .xlsx de importação' })
  async modelo(@Res() res: Response) {
    const arquivo = await this.importacao.modelo();
    res.set({
      'Content-Type': XLSX_MIME,
      'Content-Disposition':
        'attachment; filename="modelo-musicas-louvorhub.xlsx"',
      'Content-Length': String(arquivo.length),
    });
    res.end(arquivo);
  }

  @Post()
  @ApiOperation({
    summary:
      'Importar músicas de uma planilha .xlsx (simular=true por padrão: só valida)',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { arquivo: { type: 'string', format: 'binary' } },
    },
  })
  @UseInterceptors(
    FileInterceptor('arquivo', {
      limits: { fileSize: MAX_BYTES_IMPORTACAO, files: 1 },
    }),
  )
  importar(
    @UploadedFile() arquivo: ArquivoEnviado | undefined,
    @Query('simular', new ParseBoolPipe({ optional: true }))
    simular: boolean | undefined,
    @CurrentUser() user: { id: number },
  ) {
    return this.importacao.importar(arquivo, simular ?? true, user.id);
  }
}
