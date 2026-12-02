import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { FormatoMusica, OrigemMusica } from '@prisma/client';
import { CellValue, Row, Workbook, Worksheet } from 'exceljs';
import { PrismaService } from '../../prisma/prisma.service';
import { MusicasService } from '../musicas.service';
import { CreateMusicaDto } from '../dto/create-musica.dto';
import {
  ChaveColuna,
  chaveTexto,
  COLUNAS,
  LinhaLida,
  mapearCabecalho,
  MAX_BYTES_IMPORTACAO,
  MAX_LINHAS_IMPORTACAO,
  planejarImportacao,
  PlanoImportacao,
  ResultadoLinha,
  ROTULO_MOMENTO,
} from './planilha';

export const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** O que o multer entrega (memória) — evita depender de @types/multer. */
export interface ArquivoEnviado {
  originalname: string;
  size: number;
  buffer: Buffer;
}

export interface RelatorioImportacao {
  simulacao: boolean;
  resumo: {
    linhas: number;
    musicas: number;
    medleys: number;
    versoes: number;
    duplicadas: number;
    erros: number;
  };
  linhas: ResultadoLinha[];
}

const COLUNAS_DE_LINK = new Set<ChaveColuna>([
  'linkYoutube',
  'linkSpotify',
  'linkCifra',
]);
const NOME_ABA = 'Músicas';

const EXEMPLOS: Partial<Record<ChaveColuna, string | number>>[] = [
  {
    titulo: 'Bondade de Deus',
    artista: 'Isaias Saad',
    versao: 'Original',
    principal: 'sim',
    tom: 'G',
    bpm: 68,
    momentos: 'Adoração',
  },
  {
    titulo: 'Bondade de Deus',
    artista: 'Isaias Saad',
    versao: 'Tom da Ana',
    tom: 'E',
    bpm: 68,
    momentos: 'Adoração',
  },
  {
    titulo: 'Lugar Secreto',
    artista: 'Gabriela Rocha',
    tom: 'A',
    bpm: 70,
    momentos: 'Adoração; Apelo',
  },
  {
    titulo: 'Deus de Promessas',
    artista: 'Toque no Altar',
    tom: 'D',
    momentos: 'Abertura',
  },
  {
    titulo: 'Bondade + Lugar Secreto + Promessas',
    artista: 'Ministério de Louvor',
    formato: 'medley',
    tom: 'G',
    momentos: 'Adoração',
    partes:
      'Bondade de Deus; Lugar Secreto; Deus de Promessas; Bondade de Deus',
    observacoes: 'Volta ao refrão de Bondade no final',
  },
];

@Injectable()
export class ImportacaoService {
  private readonly logger = new Logger(ImportacaoService.name);

  constructor(
    private prisma: PrismaService,
    private musicas: MusicasService,
  ) {}

  /** Modelo com a aba "Músicas" (vazia), um "Exemplo" e as "Instruções". */
  async modelo(): Promise<Buffer> {
    const workbook = new Workbook();
    workbook.creator = 'LouvorHub';

    const musicas = this.abaComCabecalho(workbook, NOME_ABA);
    const validacoes = (
      musicas as Worksheet & {
        dataValidations: { add(faixa: string, regra: object): void };
      }
    ).dataValidations;
    const ultima = MAX_LINHAS_IMPORTACAO + 1;
    const letra = (chave: ChaveColuna) => musicas.getColumn(chave).letter;
    validacoes.add(`${letra('formato')}2:${letra('formato')}${ultima}`, {
      type: 'list',
      allowBlank: true,
      formulae: ['"música,medley"'],
    });
    validacoes.add(`${letra('principal')}2:${letra('principal')}${ultima}`, {
      type: 'list',
      allowBlank: true,
      formulae: ['"sim"'],
    });

    const exemplo = this.abaComCabecalho(workbook, 'Exemplo');
    exemplo.addRows(EXEMPLOS);

    const instrucoes = workbook.addWorksheet('Instruções');
    instrucoes.columns = [
      { header: 'Coluna', key: 'coluna', width: 20 },
      { header: 'Como preencher', key: 'ajuda', width: 110 },
    ];
    this.estilizarCabecalho(instrucoes.getRow(1));
    instrucoes.addRows([
      ...COLUNAS.map((coluna) => ({
        coluna: coluna.titulo,
        ajuda: coluna.ajuda,
      })),
      {},
      {
        coluna: 'Dicas',
        ajuda: `Preencha a aba "${NOME_ABA}" (a aba "Exemplo" é só para consulta). Uma linha = uma versão.`,
      },
      {
        coluna: '',
        ajuda: `Momentos aceitos: ${Object.values(ROTULO_MOMENTO).join(', ')}.`,
      },
      {
        coluna: '',
        ajuda:
          'Músicas que já estão na biblioteca (mesmo título e artista) são puladas.',
      },
      {
        coluna: '',
        ajuda: `Limite: ${MAX_LINHAS_IMPORTACAO} linhas e 2 MB por arquivo.`,
      },
    ]);
    instrucoes.getColumn('ajuda').alignment = {
      wrapText: true,
      vertical: 'top',
    };

    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  /** Simula por padrão; com `simular=false` grava tudo que está ok numa única transação. */
  async importar(
    arquivo: ArquivoEnviado | undefined,
    simular: boolean,
    userId: number,
  ): Promise<RelatorioImportacao> {
    this.validarArquivo(arquivo);
    const linhas = await this.lerPlanilha(arquivo!.buffer);
    const biblioteca = await this.prisma.musica.findMany({
      select: { id: true, titulo: true, artista: true, formato: true },
    });
    const plano = planejarImportacao(linhas, biblioteca);

    if (!simular && plano.musicas.length) {
      const idPorLinha = await this.gravar(plano, userId);
      for (const resultado of plano.resultados) {
        const id = idPorLinha.get(resultado.linha);
        if (id !== undefined) resultado.musicaId = id;
      }
      this.logger.log(
        `Importação: ${plano.musicas.length} música(s) criada(s) pelo usuário ${userId}.`,
      );
    }
    return this.relatorio(plano, simular);
  }

  private async gravar(
    plano: PlanoImportacao,
    userId: number,
  ): Promise<Map<number, number>> {
    // Músicas antes dos medleys: as partes podem apontar para músicas da própria planilha.
    const ordenadas = [...plano.musicas].sort(
      (a, b) =>
        Number(a.formato === FormatoMusica.medley) -
        Number(b.formato === FormatoMusica.medley),
    );
    return this.prisma.$transaction(
      async (tx) => {
        const idPorGrupo = new Map<number, number>();
        const idPorLinha = new Map<number, number>();
        for (const musica of ordenadas) {
          const dto = {
            titulo: musica.titulo,
            artista: musica.artista,
            formato: musica.formato,
            origem: OrigemMusica.importacao,
            observacoes: musica.observacoes,
            versoes: musica.versoes,
            ...(musica.formato === FormatoMusica.medley && {
              partes: musica.partes.map((ref) => ({
                musicaId:
                  'biblioteca' in ref
                    ? ref.biblioteca
                    : idPorGrupo.get(ref.planilha)!,
              })),
            }),
          } as CreateMusicaDto;
          const id = await this.musicas.criar(dto, userId, tx);
          idPorGrupo.set(musica.grupo, id);
          for (const linha of musica.linhas) idPorLinha.set(linha, id);
        }
        return idPorLinha;
      },
      { maxWait: 10_000, timeout: 120_000 },
    );
  }

  private relatorio(
    plano: PlanoImportacao,
    simulacao: boolean,
  ): RelatorioImportacao {
    const contar = (status: ResultadoLinha['status']) =>
      plano.resultados.filter((r) => r.status === status).length;
    return {
      simulacao,
      resumo: {
        linhas: plano.resultados.length,
        musicas: plano.musicas.filter((m) => m.formato === FormatoMusica.musica)
          .length,
        medleys: plano.musicas.filter((m) => m.formato === FormatoMusica.medley)
          .length,
        versoes: plano.musicas.reduce(
          (total, m) => total + m.versoes.length,
          0,
        ),
        duplicadas: contar('duplicada'),
        erros: contar('erro'),
      },
      linhas: plano.resultados,
    };
  }

  private validarArquivo(arquivo: ArquivoEnviado | undefined) {
    if (!arquivo?.buffer?.length)
      throw new BadRequestException('Envie a planilha no campo "arquivo".');
    if (arquivo.size > MAX_BYTES_IMPORTACAO)
      throw new BadRequestException('A planilha passa de 2 MB.');
    const zip = arquivo.buffer.subarray(0, 4).toString('hex') === '504b0304';
    if (!/\.xlsx$/i.test(arquivo.originalname ?? '') || !zip) {
      throw new BadRequestException(
        'Envie um arquivo .xlsx (no Google Planilhas: Arquivo → Fazer download → .xlsx).',
      );
    }
  }

  private async lerPlanilha(buffer: Buffer): Promise<LinhaLida[]> {
    const workbook = new Workbook();
    try {
      await workbook.xlsx.load(
        buffer as unknown as Parameters<typeof workbook.xlsx.load>[0],
      );
    } catch {
      throw new BadRequestException(
        'Não foi possível ler a planilha. Confira se é um .xlsx válido.',
      );
    }
    const aba =
      workbook.worksheets.find(
        (ws) => chaveTexto(ws.name) === chaveTexto(NOME_ABA),
      ) ?? workbook.worksheets[0];
    if (!aba) throw new BadRequestException('A planilha está vazia.');
    if (aba.actualRowCount - 1 > MAX_LINHAS_IMPORTACAO) {
      throw new BadRequestException(
        `A planilha passa de ${MAX_LINHAS_IMPORTACAO} linhas. Divida em arquivos menores.`,
      );
    }

    const cabecalhos: string[] = [];
    aba.getRow(1).eachCell({ includeEmpty: true }, (celula, coluna) => {
      cabecalhos[coluna - 1] = textoDaCelula(celula.value, false);
    });
    const { colunas, erro } = mapearCabecalho(
      Array.from(cabecalhos, (c) => c ?? ''),
    );
    if (erro) throw new BadRequestException(erro);

    const linhas: LinhaLida[] = [];
    aba.eachRow((linha, numero) => {
      if (numero === 1) return;
      const celulas: LinhaLida['celulas'] = {};
      colunas.forEach((chave, indice) => {
        if (!chave) return;
        const texto = textoDaCelula(
          linha.getCell(indice + 1).value,
          COLUNAS_DE_LINK.has(chave),
        ).trim();
        if (texto) celulas[chave] = texto;
      });
      if (Object.keys(celulas).length) linhas.push({ numero, celulas });
    });
    if (!linhas.length)
      throw new BadRequestException(
        `Nenhuma música abaixo do cabeçalho da aba "${aba.name}".`,
      );
    return linhas;
  }

  private abaComCabecalho(workbook: Workbook, nome: string): Worksheet {
    const aba = workbook.addWorksheet(nome, {
      views: [{ state: 'frozen', ySplit: 1 }],
    });
    aba.columns = COLUNAS.map((coluna) => ({
      header: coluna.titulo,
      key: coluna.chave,
      width: coluna.largura,
    }));
    this.estilizarCabecalho(aba.getRow(1));
    return aba;
  }

  private estilizarCabecalho(linha: Row) {
    linha.eachCell((celula) => {
      celula.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      celula.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF5B3FA0' },
      };
      celula.alignment = { vertical: 'middle' };
    });
    linha.height = 22;
  }
}

/** Texto de qualquer tipo de célula (rich text, fórmula, hiperlink, data…). */
function textoDaCelula(valor: CellValue, preferirLink: boolean): string {
  if (valor === null || valor === undefined) return '';
  if (typeof valor === 'string') return valor;
  if (typeof valor === 'number') return String(valor);
  if (typeof valor === 'boolean') return valor ? 'sim' : '';
  if (valor instanceof Date) return valor.toISOString().slice(0, 10);
  if ('richText' in valor)
    return valor.richText.map((trecho) => trecho.text).join('');
  if ('hyperlink' in valor) {
    const texto =
      typeof valor.text === 'string'
        ? valor.text
        : textoDaCelula(valor.text as CellValue, false);
    return preferirLink || !texto ? valor.hyperlink : texto;
  }
  if ('result' in valor)
    return textoDaCelula(valor.result as CellValue, preferirLink);
  return '';
}
