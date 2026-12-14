import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AnaliseAcordes,
  OrigemAnaliseAcordes,
  Prisma,
  StatusAnaliseAcordes,
} from '@prisma/client';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { rm } from 'node:fs/promises';
import { basename, extname } from 'node:path';
import { PrismaService } from '../prisma/prisma.service';
import { NotificacoesService } from '../notificacoes/notificacoes.service';
import { getHojeDataCulto } from '../common/utils/data-culto';
import { obterJson } from '../catalogo/http';
import { AudioWorkerClient, WorkerOcupadoError } from './audio-worker.client';
import { WebhookAnaliseDto } from './dto/webhook-analise.dto';
import { extrairYoutubeId, linkYoutube } from './youtube';

export const MAX_BYTES_AUDIO = 20 * 1024 * 1024;
export const COTA_DIARIA_PADRAO = 10;
/** Análise em processamento há mais tempo que isso é dada como perdida (worker reiniciou, callback não chegou…). */
export const MINUTOS_MAXIMOS_PROCESSANDO = 15;

const EXTENSOES_AUDIO = new Set([
  '.mp3',
  '.m4a',
  '.aac',
  '.wav',
  '.ogg',
  '.oga',
  '.opus',
  '.flac',
  '.webm',
  '.mp4',
]);
const EM_ANDAMENTO: StatusAnaliseAcordes[] = [
  StatusAnaliseAcordes.pendente,
  StatusAnaliseAcordes.processando,
];

/** O que o multer entrega com `dest` (arquivo em disco) — evita depender de @types/multer. */
export interface ArquivoAudio {
  originalname: string;
  mimetype: string;
  size: number;
  path: string;
}

export type AnalisePublica = Omit<AnaliseAcordes, 'solicitadoPorId'>;

export interface ResultadoPedido {
  analise: AnalisePublica;
  /** true quando este pedido disparou um processamento novo (conta na cota). */
  nova: boolean;
}

const CAMPOS_RESUMO = {
  id: true,
  origem: true,
  youtubeId: true,
  linkReferencia: true,
  titulo: true,
  duracaoSeg: true,
  tomDetectado: true,
  bpm: true,
  status: true,
  motivoFalha: true,
  criadoEm: true,
  atualizadoEm: true,
} satisfies Prisma.AnaliseAcordesSelect;

/** Campos zerados ao (re)iniciar o processamento. */
const RESULTADO_VAZIO = {
  status: StatusAnaliseAcordes.processando,
  motivoFalha: null,
  mensagemErro: null,
  acordes: Prisma.DbNull,
  batidas: Prisma.DbNull,
  tomDetectado: null,
  bpm: null,
  duracaoSeg: null,
  versaoAnalisador: null,
};

@Injectable()
export class AcordesService {
  private readonly logger = new Logger(AcordesService.name);

  constructor(
    private prisma: PrismaService,
    private worker: AudioWorkerClient,
    private notificacoes: NotificacoesService,
    private config: ConfigService,
  ) {}

  get cotaDiaria(): number {
    const valor = Number(this.config.get('ACORDES_COTA_DIARIA'));
    return Number.isInteger(valor) && valor > 0 ? valor : COTA_DIARIA_PADRAO;
  }

  // ─── Pedidos ───────────────────────────────────────────────────────────────

  /** Vídeo já analisado (ou em análise) por qualquer pessoa: devolve na hora, sem contar na cota. */
  async analisarYoutube(
    usuarioId: number,
    link: string,
  ): Promise<ResultadoPedido> {
    const youtubeId = extrairYoutubeId(link);
    if (!youtubeId) {
      throw new BadRequestException(
        'Cole o link de um vídeo do YouTube (youtube.com ou youtu.be).',
      );
    }

    const existente = await this.prisma.analiseAcordes.findUnique({
      where: { youtubeId },
    });
    if (existente && existente.status !== StatusAnaliseAcordes.falhou) {
      return this.reaproveitar(existente, usuarioId);
    }

    this.worker.garantirConfigurado();
    await this.verificarCota(usuarioId);
    const titulo = existente?.titulo ?? (await this.tituloDoVideo(youtubeId));
    const analise = await this.iniciar(
      existente?.id,
      { origem: OrigemAnaliseAcordes.youtube, youtubeId, titulo },
      usuarioId,
    );
    if (!analise) return this.reaproveitarPor({ youtubeId }, usuarioId);

    // Em segundo plano: o worker pode estar acordando. A tela acompanha pelo polling.
    void this.worker
      .enviarYoutube(analise.id, youtubeId)
      .catch((erro: unknown) => this.falharEnvio(analise.id, erro, true));
    return { analise: this.publica(analise), nova: true };
  }

  /** O arquivo temporário do multer é sempre apagado ao final, com sucesso ou erro. */
  async analisarUpload(
    usuarioId: number,
    arquivo: ArquivoAudio | undefined,
    linkReferencia?: string,
  ): Promise<ResultadoPedido> {
    try {
      if (!arquivo) throw new BadRequestException('Envie um arquivo de áudio.');
      if (!ehAudio(arquivo)) {
        throw new BadRequestException(
          'Formato não suportado. Envie um arquivo de áudio (MP3, M4A, WAV, OGG, AAC, FLAC ou WEBM).',
        );
      }
      const link = this.linkDeReferencia(linkReferencia);
      const hashArquivo = await hashDoArquivo(arquivo.path);

      const existente = await this.prisma.analiseAcordes.findUnique({
        where: { hashArquivo },
      });
      if (existente && existente.status !== StatusAnaliseAcordes.falhou) {
        return this.reaproveitar(existente, usuarioId);
      }

      this.worker.garantirConfigurado();
      await this.verificarCota(usuarioId);
      const analise = await this.iniciar(
        existente?.id,
        {
          origem: OrigemAnaliseAcordes.upload,
          hashArquivo,
          titulo: nomeDoArquivo(arquivo.originalname),
          linkReferencia: link,
        },
        usuarioId,
      );
      if (!analise) return this.reaproveitarPor({ hashArquivo }, usuarioId);

      // O worker precisa receber o arquivo antes de ele ser apagado daqui.
      try {
        await this.worker.enviarArquivo(
          analise.id,
          arquivo.path,
          nomeDoArquivo(arquivo.originalname),
        );
      } catch (erro) {
        await this.falharEnvio(analise.id, erro, false);
        const falha = await this.prisma.analiseAcordes.findUniqueOrThrow({
          where: { id: analise.id },
        });
        return { analise: this.publica(falha), nova: true };
      }
      return { analise: this.publica(analise), nova: true };
    } finally {
      if (arquivo?.path)
        await rm(arquivo.path, { force: true }).catch(() => undefined);
    }
  }

  // ─── Consultas ─────────────────────────────────────────────────────────────

  /** Vídeos do YouTube são cache global; áudio enviado só para quem o enviou. */
  async obter(usuarioId: number, id: number): Promise<AnalisePublica> {
    const analise = await this.prisma.analiseAcordes.findUnique({
      where: { id },
    });
    if (!analise) throw new NotFoundException('Análise não encontrada.');
    if (analise.origem === OrigemAnaliseAcordes.upload) {
      const solicitacao =
        await this.prisma.solicitacaoAnaliseAcordes.findUnique({
          where: { analiseId_usuarioId: { analiseId: id, usuarioId } },
          select: { id: true },
        });
      if (!solicitacao) throw new NotFoundException('Análise não encontrada.');
    }
    return this.publica(analise);
  }

  /** "Minhas análises": as que o usuário pediu, da mais recente para a mais antiga, sem os acordes. */
  async listar(usuarioId: number, pagina = 0, tamanho = 50) {
    const take = Math.min(Math.max(tamanho, 1), 100);
    const skip = Math.max(pagina, 0) * take;
    const [solicitacoes, total, usadas] = await Promise.all([
      this.prisma.solicitacaoAnaliseAcordes.findMany({
        where: { usuarioId },
        orderBy: { criadoEm: 'desc' },
        skip,
        take,
        select: { criadoEm: true, analise: { select: CAMPOS_RESUMO } },
      }),
      this.prisma.solicitacaoAnaliseAcordes.count({ where: { usuarioId } }),
      this.usadasHoje(usuarioId),
    ]);
    return {
      conteudo: solicitacoes.map((s) => ({
        ...s.analise,
        solicitadoEm: s.criadoEm,
      })),
      total,
      pagina: Math.max(pagina, 0),
      tamanhoPagina: take,
      cota: { usadas, limite: this.cotaDiaria },
    };
  }

  /** Tira do histórico do usuário; a análise continua no cache para os outros. */
  async removerDoHistorico(usuarioId: number, id: number): Promise<void> {
    const { count } = await this.prisma.solicitacaoAnaliseAcordes.deleteMany({
      where: { analiseId: id, usuarioId },
    });
    if (count === 0) throw new NotFoundException('Análise não encontrada.');
  }

  // ─── Retorno do worker ─────────────────────────────────────────────────────

  /** Idempotente: só a primeira resposta para uma análise em andamento é gravada. */
  async receberResultado(
    dto: WebhookAnaliseDto,
  ): Promise<{ gravado: boolean }> {
    const concluida = dto.status === 'concluida';
    const data: Prisma.AnaliseAcordesUpdateManyMutationInput = concluida
      ? {
          status: StatusAnaliseAcordes.concluida,
          ...(dto.titulo?.trim()
            ? { titulo: dto.titulo.trim().slice(0, 200) }
            : {}),
          duracaoSeg: dto.duracaoSeg ?? null,
          tomDetectado: dto.tomDetectado ?? null,
          bpm: dto.bpm ?? null,
          acordes: (dto.acordes ?? []).map((t) => ({
            inicio: t.inicio,
            fim: t.fim,
            acorde: t.acorde,
          })),
          batidas: dto.batidas ?? Prisma.DbNull,
          versaoAnalisador: dto.versaoAnalisador ?? null,
          motivoFalha: null,
          mensagemErro: null,
        }
      : {
          status: StatusAnaliseAcordes.falhou,
          motivoFalha: dto.motivoFalha ?? 'erro_analise',
          mensagemErro: dto.mensagemErro?.slice(0, 500) ?? null,
        };

    const { count } = await this.prisma.analiseAcordes.updateMany({
      where: { id: dto.analiseId, status: { in: EM_ANDAMENTO } },
      data,
    });
    if (count === 0) {
      this.logger.warn(
        `Resultado ignorado: a análise ${dto.analiseId} não está em andamento.`,
      );
      return { gravado: false };
    }
    if (!concluida) {
      this.logger.warn(
        `Análise ${dto.analiseId} falhou no worker: ${dto.motivoFalha ?? 'erro_analise'}`,
      );
    }
    await this.notificarSolicitantes(dto.analiseId);
    return { gravado: true };
  }

  /** Chamado pelo agendador: análises presas em andamento viram falha e o usuário é avisado. */
  async expirarTravadas(): Promise<number> {
    const limite = new Date(Date.now() - MINUTOS_MAXIMOS_PROCESSANDO * 60_000);
    const travadas = await this.prisma.analiseAcordes.findMany({
      where: {
        status: { in: EM_ANDAMENTO },
        OR: [
          { iniciadoEm: { lt: limite } },
          { iniciadoEm: null, criadoEm: { lt: limite } },
        ],
      },
      select: { id: true },
    });
    let expiradas = 0;
    for (const { id } of travadas) {
      const { count } = await this.prisma.analiseAcordes.updateMany({
        where: { id, status: { in: EM_ANDAMENTO } },
        data: {
          status: StatusAnaliseAcordes.falhou,
          motivoFalha: 'tempo_esgotado',
          mensagemErro: 'A análise demorou mais que o esperado.',
        },
      });
      if (count > 0) {
        expiradas++;
        await this.notificarSolicitantes(id);
      }
    }
    return expiradas;
  }

  // ─── Internos ──────────────────────────────────────────────────────────────

  private async reaproveitar(
    analise: AnaliseAcordes,
    usuarioId: number,
  ): Promise<ResultadoPedido> {
    await this.registrarSolicitacao(analise.id, usuarioId);
    return { analise: this.publica(analise), nova: false };
  }

  /** Outra pessoa criou ou reiniciou a mesma análise entre a checagem e a gravação. */
  private async reaproveitarPor(
    chave: { youtubeId: string } | { hashArquivo: string },
    usuarioId: number,
  ): Promise<ResultadoPedido> {
    const analise = await this.prisma.analiseAcordes.findUniqueOrThrow({
      where: chave,
    });
    return this.reaproveitar(analise, usuarioId);
  }

  /**
   * Cria a análise (ou reinicia uma que falhou) já em processamento e registra quem pediu.
   * Devolve null se outro pedido chegou antes (índice único ou a falha já foi reiniciada).
   */
  private async iniciar(
    existenteId: number | undefined,
    dados: {
      origem: OrigemAnaliseAcordes;
      youtubeId?: string;
      hashArquivo?: string;
      titulo?: string | null;
      linkReferencia?: string | null;
    },
    usuarioId: number,
  ): Promise<AnaliseAcordes | null> {
    const inicio = {
      ...RESULTADO_VAZIO,
      iniciadoEm: new Date(),
      solicitadoPorId: usuarioId,
    };
    let analise: AnaliseAcordes;
    if (existenteId) {
      const { count } = await this.prisma.analiseAcordes.updateMany({
        where: { id: existenteId, status: StatusAnaliseAcordes.falhou },
        data: {
          ...inicio,
          ...(dados.titulo ? { titulo: dados.titulo } : {}),
          ...(dados.linkReferencia !== undefined
            ? { linkReferencia: dados.linkReferencia }
            : {}),
        },
      });
      if (count === 0) return null;
      analise = await this.prisma.analiseAcordes.findUniqueOrThrow({
        where: { id: existenteId },
      });
    } else {
      try {
        analise = await this.prisma.analiseAcordes.create({
          data: { ...dados, ...inicio },
        });
      } catch (erro) {
        if (
          erro instanceof Prisma.PrismaClientKnownRequestError &&
          erro.code === 'P2002'
        )
          return null;
        throw erro;
      }
    }
    await this.registrarSolicitacao(analise.id, usuarioId);
    return analise;
  }

  /** Pedir de novo traz a análise para o topo do histórico. */
  private async registrarSolicitacao(
    analiseId: number,
    usuarioId: number,
  ): Promise<void> {
    await this.prisma.solicitacaoAnaliseAcordes.upsert({
      where: { analiseId_usuarioId: { analiseId, usuarioId } },
      create: { analiseId, usuarioId },
      update: { criadoEm: new Date() },
    });
  }

  private async verificarCota(usuarioId: number): Promise<void> {
    const limite = this.cotaDiaria;
    if ((await this.usadasHoje(usuarioId)) >= limite) {
      throw new HttpException(
        `Você atingiu o limite de ${limite} novas análises por dia. Músicas já analisadas continuam abrindo normalmente.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  /** Processamentos disparados pelo usuário desde a meia-noite de Brasília (UTC-3). */
  private usadasHoje(usuarioId: number): Promise<number> {
    const inicioDoDia = new Date(getHojeDataCulto().getTime() + 3 * 3_600_000);
    return this.prisma.analiseAcordes.count({
      where: { solicitadoPorId: usuarioId, iniciadoEm: { gte: inicioDoDia } },
    });
  }

  private linkDeReferencia(link?: string): string | null {
    if (!link?.trim()) return null;
    const youtubeId = extrairYoutubeId(link);
    if (!youtubeId) {
      throw new BadRequestException(
        'O link de referência precisa ser um vídeo do YouTube.',
      );
    }
    return linkYoutube(youtubeId);
  }

  /** Título pelo oEmbed público do YouTube, só para a lista mostrar algo enquanto processa. */
  private async tituloDoVideo(youtubeId: string): Promise<string | null> {
    try {
      const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(linkYoutube(youtubeId))}`;
      const { title } = await obterJson<{ title?: string }>(url, 3000);
      return title?.trim().slice(0, 200) || null;
    } catch {
      return null;
    }
  }

  private async falharEnvio(
    analiseId: number,
    erro: unknown,
    notificar: boolean,
  ): Promise<void> {
    const ocupado = erro instanceof WorkerOcupadoError;
    this.logger.warn(
      `Falha ao enviar a análise ${analiseId} ao audio-worker: ${(erro as Error)?.message ?? erro}`,
    );
    try {
      const { count } = await this.prisma.analiseAcordes.updateMany({
        where: { id: analiseId, status: { in: EM_ANDAMENTO } },
        data: {
          status: StatusAnaliseAcordes.falhou,
          motivoFalha: ocupado ? 'servidor_ocupado' : 'worker_indisponivel',
          mensagemErro: ocupado
            ? 'O servidor de análise está ocupado. Tente novamente em instantes.'
            : 'O serviço de análise não respondeu. Tente novamente em instantes.',
        },
      });
      if (count > 0 && notificar) await this.notificarSolicitantes(analiseId);
    } catch (erroGravacao) {
      this.logger.error(
        `Não foi possível marcar a análise ${analiseId} como falha: ${(erroGravacao as Error).message}`,
      );
    }
  }

  private async notificarSolicitantes(analiseId: number): Promise<void> {
    const analise = await this.prisma.analiseAcordes.findUnique({
      where: { id: analiseId },
      select: {
        titulo: true,
        status: true,
        solicitacoes: { select: { usuarioId: true } },
      },
    });
    if (!analise) return;
    const concluida = analise.status === StatusAnaliseAcordes.concluida;
    await Promise.all(
      analise.solicitacoes.map(({ usuarioId }) =>
        this.notificacoes
          .notificarAnaliseAcordes(
            usuarioId,
            analiseId,
            analise.titulo,
            concluida,
          )
          .catch((erro: Error) =>
            this.logger.warn(
              `Falha ao notificar o usuário ${usuarioId}: ${erro.message}`,
            ),
          ),
      ),
    );
  }

  private publica(analise: AnaliseAcordes): AnalisePublica {
    const publica: Partial<AnaliseAcordes> = { ...analise };
    delete publica.solicitadoPorId;
    return publica as AnalisePublica;
  }
}

// ─── Utilitários de arquivo ──────────────────────────────────────────────────

export function ehAudio(
  arquivo: Pick<ArquivoAudio, 'mimetype' | 'originalname'>,
): boolean {
  return (
    arquivo.mimetype?.startsWith('audio/') ||
    EXTENSOES_AUDIO.has(extname(arquivo.originalname ?? '').toLowerCase())
  );
}

/**
 * O multer entrega o nome em latin1; nomes com acento chegam corrompidos ("louvor-Ã©.mp3").
 * Converte para UTF-8 quando a conversão é válida e remove caminho e caracteres de controle.
 */
export function nomeDoArquivo(original: string): string {
  const convertido = Buffer.from(original ?? '', 'latin1').toString('utf8');
  const nome = basename(
    convertido.includes('�') ? (original ?? '') : convertido,
  )
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, 200);
  return nome || 'Áudio enviado';
}

export function hashDoArquivo(caminho: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    createReadStream(caminho)
      .on('error', reject)
      .on('data', (parte) => hash.update(parte))
      .on('end', () => resolve(hash.digest('hex')));
  });
}
