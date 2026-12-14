import {
  BadRequestException,
  HttpException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PrismaService } from '../prisma/prisma.service';
import { NotificacoesService } from '../notificacoes/notificacoes.service';
import { obterJson } from '../catalogo/http';
import {
  AcordesService,
  ArquivoAudio,
  ehAudio,
  hashDoArquivo,
  nomeDoArquivo,
} from './acordes.service';
import { AudioWorkerClient, WorkerOcupadoError } from './audio-worker.client';

jest.mock('../catalogo/http', () => ({ obterJson: jest.fn() }));

/** Matchers do Jest tipados como unknown (o lint proíbe `any` dentro dos objetos esperados). */
const contendo = (esperado: object): unknown =>
  expect.objectContaining(esperado) as unknown;
const qualquer = (tipo: unknown): unknown => expect.any(tipo) as unknown;

const VIDEO = 'dQw4w9WgXcQ';
const LINK = `https://youtu.be/${VIDEO}`;

const analise = (extra: Record<string, unknown> = {}) => ({
  id: 7,
  origem: 'youtube',
  youtubeId: VIDEO,
  hashArquivo: null,
  linkReferencia: null,
  titulo: 'Bondade de Deus',
  duracaoSeg: null,
  tomDetectado: null,
  bpm: null,
  status: 'processando',
  motivoFalha: null,
  mensagemErro: null,
  acordes: null,
  batidas: null,
  versaoAnalisador: null,
  solicitadoPorId: 3,
  iniciadoEm: new Date('2026-12-14T12:00:00Z'),
  criadoEm: new Date('2026-12-14T12:00:00Z'),
  atualizadoEm: new Date('2026-12-14T12:00:00Z'),
  ...extra,
});

/** Deixa as promessas disparadas em segundo plano terminarem. */
const aguardarSegundoPlano = () => new Promise((r) => setImmediate(r));

describe('AcordesService', () => {
  const prisma = {
    analiseAcordes: {
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      updateMany: jest.fn(),
      count: jest.fn(),
    },
    solicitacaoAnaliseAcordes: {
      upsert: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      deleteMany: jest.fn(),
    },
  };
  const worker = {
    garantirConfigurado: jest.fn(),
    enviarYoutube: jest.fn(),
    enviarArquivo: jest.fn(),
  };
  const notificacoes = { notificarAnaliseAcordes: jest.fn() };
  const config = { get: jest.fn() };
  const service = new AcordesService(
    prisma as unknown as PrismaService,
    worker as unknown as AudioWorkerClient,
    notificacoes as unknown as NotificacoesService,
    config as unknown as ConfigService,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.analiseAcordes.count.mockResolvedValue(0);
    prisma.analiseAcordes.create.mockImplementation(
      ({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve(analise({ ...data, id: 7 })),
    );
    prisma.solicitacaoAnaliseAcordes.upsert.mockResolvedValue({});
    worker.enviarYoutube.mockResolvedValue(undefined);
    worker.enviarArquivo.mockResolvedValue(undefined);
    notificacoes.notificarAnaliseAcordes.mockResolvedValue({});
    (obterJson as jest.Mock).mockResolvedValue({ title: 'Bondade de Deus' });
  });

  describe('analisarYoutube', () => {
    it('recusa o que não é link de vídeo do YouTube sem consultar o banco', async () => {
      await expect(
        service.analisarYoutube(3, 'https://vimeo.com/123'),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.analiseAcordes.findUnique).not.toHaveBeenCalled();
    });

    it('devolve na hora o vídeo já analisado, sem worker nem cota, e registra no histórico', async () => {
      prisma.analiseAcordes.findUnique.mockResolvedValue(
        analise({ status: 'concluida', solicitadoPorId: 99 }),
      );

      const resultado = await service.analisarYoutube(3, LINK);

      expect(resultado.nova).toBe(false);
      expect(resultado.analise.status).toBe('concluida');
      expect(resultado.analise).not.toHaveProperty('solicitadoPorId');
      expect(prisma.solicitacaoAnaliseAcordes.upsert).toHaveBeenCalledWith(
        contendo({
          where: { analiseId_usuarioId: { analiseId: 7, usuarioId: 3 } },
        }),
      );
      expect(prisma.analiseAcordes.count).not.toHaveBeenCalled();
      expect(worker.enviarYoutube).not.toHaveBeenCalled();
    });

    it('vídeo em análise por outra pessoa também é reaproveitado', async () => {
      prisma.analiseAcordes.findUnique.mockResolvedValue(analise());
      const resultado = await service.analisarYoutube(4, LINK);
      expect(resultado.nova).toBe(false);
      expect(worker.enviarYoutube).not.toHaveBeenCalled();
    });

    it('vídeo novo: cria em processamento com o título do oEmbed e envia ao worker', async () => {
      prisma.analiseAcordes.findUnique.mockResolvedValue(null);

      const resultado = await service.analisarYoutube(3, LINK);
      await aguardarSegundoPlano();

      expect(resultado.nova).toBe(true);
      expect(prisma.analiseAcordes.create).toHaveBeenCalledWith({
        data: contendo({
          origem: 'youtube',
          youtubeId: VIDEO,
          titulo: 'Bondade de Deus',
          status: 'processando',
          solicitadoPorId: 3,
          iniciadoEm: qualquer(Date),
          acordes: Prisma.DbNull,
        }),
      });
      expect(prisma.solicitacaoAnaliseAcordes.upsert).toHaveBeenCalled();
      expect(worker.enviarYoutube).toHaveBeenCalledWith(7, VIDEO);
    });

    it('sem título no oEmbed segue normalmente', async () => {
      prisma.analiseAcordes.findUnique.mockResolvedValue(null);
      (obterJson as jest.Mock).mockRejectedValue(new Error('timeout'));

      await service.analisarYoutube(3, LINK);

      expect(prisma.analiseAcordes.create).toHaveBeenCalledWith({
        data: contendo({ titulo: null }),
      });
    });

    it('recusa com 429 quando a cota do dia acabou', async () => {
      prisma.analiseAcordes.findUnique.mockResolvedValue(null);
      prisma.analiseAcordes.count.mockResolvedValue(10);

      const erro = await service
        .analisarYoutube(3, LINK)
        .catch((e: unknown) => e);

      expect(erro).toBeInstanceOf(HttpException);
      expect((erro as HttpException).getStatus()).toBe(429);
      expect(prisma.analiseAcordes.create).not.toHaveBeenCalled();
    });

    it('a cota pode ser configurada por variável de ambiente', async () => {
      config.get.mockReturnValue('3');
      prisma.analiseAcordes.findUnique.mockResolvedValue(null);
      prisma.analiseAcordes.count.mockResolvedValue(3);
      await expect(service.analisarYoutube(3, LINK)).rejects.toBeInstanceOf(
        HttpException,
      );
    });

    it('não conta na cota nem cria nada quando o worker não está configurado', async () => {
      prisma.analiseAcordes.findUnique.mockResolvedValue(null);
      worker.garantirConfigurado.mockImplementation(() => {
        throw new Error('indisponível');
      });
      await expect(service.analisarYoutube(3, LINK)).rejects.toThrow(
        'indisponível',
      );
      expect(prisma.analiseAcordes.create).not.toHaveBeenCalled();
    });

    it('se o worker não responder, marca como falha e avisa quem pediu', async () => {
      prisma.analiseAcordes.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValue({
          titulo: 'Bondade de Deus',
          status: 'falhou',
          solicitacoes: [{ usuarioId: 3 }],
        });
      prisma.analiseAcordes.updateMany.mockResolvedValue({ count: 1 });
      worker.enviarYoutube.mockRejectedValue(new Error('ECONNREFUSED'));

      await service.analisarYoutube(3, LINK);
      await aguardarSegundoPlano();
      await aguardarSegundoPlano();

      expect(prisma.analiseAcordes.updateMany).toHaveBeenCalledWith({
        where: { id: 7, status: { in: ['pendente', 'processando'] } },
        data: contendo({
          status: 'falhou',
          motivoFalha: 'worker_indisponivel',
        }),
      });
      expect(notificacoes.notificarAnaliseAcordes).toHaveBeenCalledWith(
        3,
        7,
        'Bondade de Deus',
        false,
      );
    });

    it('reinicia uma análise que falhou (só se ninguém reiniciou antes)', async () => {
      prisma.analiseAcordes.findUnique.mockResolvedValue(
        analise({ status: 'falhou', motivoFalha: 'download_bloqueado' }),
      );
      prisma.analiseAcordes.updateMany.mockResolvedValue({ count: 1 });
      prisma.analiseAcordes.findUniqueOrThrow.mockResolvedValue(analise());

      const resultado = await service.analisarYoutube(5, LINK);

      expect(resultado.nova).toBe(true);
      expect(prisma.analiseAcordes.updateMany).toHaveBeenCalledWith({
        where: { id: 7, status: 'falhou' },
        data: contendo({
          status: 'processando',
          motivoFalha: null,
          solicitadoPorId: 5,
        }),
      });
      expect(worker.enviarYoutube).toHaveBeenCalledWith(7, VIDEO);
    });

    it('corrida no índice único: reaproveita a análise criada pelo outro pedido', async () => {
      prisma.analiseAcordes.findUnique.mockResolvedValue(null);
      prisma.analiseAcordes.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('duplicado', {
          code: 'P2002',
          clientVersion: 'teste',
        }),
      );
      prisma.analiseAcordes.findUniqueOrThrow.mockResolvedValue(analise());

      const resultado = await service.analisarYoutube(3, LINK);

      expect(resultado.nova).toBe(false);
      expect(prisma.analiseAcordes.findUniqueOrThrow).toHaveBeenCalledWith({
        where: { youtubeId: VIDEO },
      });
      expect(worker.enviarYoutube).not.toHaveBeenCalled();
    });
  });

  describe('analisarUpload', () => {
    let caminho: string;
    const arquivo = (extra: Partial<ArquivoAudio> = {}): ArquivoAudio => ({
      originalname: 'ensaio-domingo.m4a',
      mimetype: 'audio/mp4',
      size: 5,
      path: caminho,
      ...extra,
    });

    beforeEach(async () => {
      caminho = join(tmpdir(), `acordes-teste-${Date.now()}-${Math.random()}`);
      await writeFile(caminho, 'audio');
    });

    it('envia o arquivo ao worker, guarda o hash e apaga o temporário', async () => {
      prisma.analiseAcordes.findUnique.mockResolvedValue(null);

      const resultado = await service.analisarUpload(
        3,
        arquivo(),
        'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10',
      );

      expect(resultado.nova).toBe(true);
      expect(prisma.analiseAcordes.create).toHaveBeenCalledWith({
        data: contendo({
          origem: 'upload',
          hashArquivo: await hashConhecido(),
          titulo: 'ensaio-domingo.m4a',
          linkReferencia: `https://www.youtube.com/watch?v=${VIDEO}`,
        }),
      });
      expect(worker.enviarArquivo).toHaveBeenCalledWith(
        7,
        caminho,
        'ensaio-domingo.m4a',
      );
      expect(existsSync(caminho)).toBe(false);
    });

    it('mesmo arquivo já analisado volta na hora e o temporário é apagado', async () => {
      prisma.analiseAcordes.findUnique.mockResolvedValue(
        analise({ origem: 'upload', status: 'concluida' }),
      );

      const resultado = await service.analisarUpload(3, arquivo());

      expect(resultado.nova).toBe(false);
      expect(worker.enviarArquivo).not.toHaveBeenCalled();
      expect(existsSync(caminho)).toBe(false);
    });

    it('recusa arquivo que não é áudio e apaga o temporário', async () => {
      await expect(
        service.analisarUpload(
          3,
          arquivo({
            originalname: 'planilha.xlsx',
            mimetype: 'application/zip',
          }),
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(existsSync(caminho)).toBe(false);
    });

    it('recusa link de referência que não é do YouTube', async () => {
      await expect(
        service.analisarUpload(3, arquivo(), 'https://vimeo.com/1'),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(existsSync(caminho)).toBe(false);
    });

    it('sem arquivo responde 400', async () => {
      await expect(service.analisarUpload(3, undefined)).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('worker ocupado: devolve a análise já como falha, sem notificar (a resposta já informa)', async () => {
      prisma.analiseAcordes.findUnique.mockResolvedValue(null);
      worker.enviarArquivo.mockRejectedValue(new WorkerOcupadoError());
      prisma.analiseAcordes.updateMany.mockResolvedValue({ count: 1 });
      prisma.analiseAcordes.findUniqueOrThrow.mockResolvedValue(
        analise({
          origem: 'upload',
          status: 'falhou',
          motivoFalha: 'servidor_ocupado',
        }),
      );

      const resultado = await service.analisarUpload(3, arquivo());

      expect(resultado.analise.status).toBe('falhou');
      expect(prisma.analiseAcordes.updateMany).toHaveBeenCalledWith(
        contendo({
          data: contendo({ motivoFalha: 'servidor_ocupado' }),
        }),
      );
      expect(notificacoes.notificarAnaliseAcordes).not.toHaveBeenCalled();
      expect(existsSync(caminho)).toBe(false);
    });

    async function hashConhecido() {
      const outro = `${caminho}-copia`;
      await writeFile(outro, 'audio');
      return hashDoArquivo(outro);
    }
  });

  describe('obter', () => {
    it('vídeo do YouTube é visível para qualquer perfil permitido', async () => {
      prisma.analiseAcordes.findUnique.mockResolvedValue(analise());
      await expect(service.obter(42, 7)).resolves.toMatchObject({ id: 7 });
      expect(
        prisma.solicitacaoAnaliseAcordes.findUnique,
      ).not.toHaveBeenCalled();
    });

    it('áudio enviado só aparece para quem enviou', async () => {
      prisma.analiseAcordes.findUnique.mockResolvedValue(
        analise({ origem: 'upload' }),
      );
      prisma.solicitacaoAnaliseAcordes.findUnique.mockResolvedValue(null);
      await expect(service.obter(42, 7)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('análise inexistente responde 404', async () => {
      prisma.analiseAcordes.findUnique.mockResolvedValue(null);
      await expect(service.obter(3, 99)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('listar', () => {
    it('devolve o histórico do usuário com a cota do dia', async () => {
      const solicitadoEm = new Date('2026-12-14T13:00:00Z');
      prisma.solicitacaoAnaliseAcordes.findMany.mockResolvedValue([
        {
          criadoEm: solicitadoEm,
          analise: { id: 7, titulo: 'Bondade de Deus' },
        },
      ]);
      prisma.solicitacaoAnaliseAcordes.count.mockResolvedValue(1);
      prisma.analiseAcordes.count.mockResolvedValue(2);

      const resultado = await service.listar(3, 0, 500);

      expect(prisma.solicitacaoAnaliseAcordes.findMany).toHaveBeenCalledWith(
        contendo({
          where: { usuarioId: 3 },
          take: 100,
          skip: 0,
        }),
      );
      expect(resultado).toEqual({
        conteudo: [{ id: 7, titulo: 'Bondade de Deus', solicitadoEm }],
        total: 1,
        pagina: 0,
        tamanhoPagina: 100,
        cota: { usadas: 2, limite: 10 },
      });
    });
  });

  describe('removerDoHistorico', () => {
    it('responde 404 quando a análise não está no histórico do usuário', async () => {
      prisma.solicitacaoAnaliseAcordes.deleteMany.mockResolvedValue({
        count: 0,
      });
      await expect(service.removerDoHistorico(3, 7)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('receberResultado', () => {
    beforeEach(() => {
      prisma.analiseAcordes.findUnique.mockResolvedValue({
        titulo: 'Bondade de Deus',
        status: 'concluida',
        solicitacoes: [{ usuarioId: 3 }, { usuarioId: 4 }],
      });
    });

    it('grava o resultado de uma análise em andamento e avisa todos que pediram', async () => {
      prisma.analiseAcordes.updateMany.mockResolvedValue({ count: 1 });

      const resposta = await service.receberResultado({
        analiseId: 7,
        status: 'concluida',
        titulo: '  Bondade de Deus (Ao Vivo) ',
        duracaoSeg: 230,
        tomDetectado: 'G',
        bpm: 68,
        acordes: [{ inicio: 0, fim: 3.2, acorde: 'G' }],
        batidas: [0.4, 1.3],
        versaoAnalisador: 'chordino-1.0',
      });

      expect(resposta).toEqual({ gravado: true });
      expect(prisma.analiseAcordes.updateMany).toHaveBeenCalledWith({
        where: { id: 7, status: { in: ['pendente', 'processando'] } },
        data: contendo({
          status: 'concluida',
          titulo: 'Bondade de Deus (Ao Vivo)',
          tomDetectado: 'G',
          acordes: [{ inicio: 0, fim: 3.2, acorde: 'G' }],
          batidas: [0.4, 1.3],
        }),
      });
      expect(notificacoes.notificarAnaliseAcordes).toHaveBeenCalledTimes(2);
      expect(notificacoes.notificarAnaliseAcordes).toHaveBeenCalledWith(
        4,
        7,
        'Bondade de Deus',
        true,
      );
    });

    it('falha do worker grava o motivo', async () => {
      prisma.analiseAcordes.updateMany.mockResolvedValue({ count: 1 });

      await service.receberResultado({
        analiseId: 7,
        status: 'falhou',
        motivoFalha: 'download_bloqueado',
        mensagemErro: 'Sign in to confirm you are not a bot',
      });

      expect(prisma.analiseAcordes.updateMany).toHaveBeenCalledWith(
        contendo({
          data: {
            status: 'falhou',
            motivoFalha: 'download_bloqueado',
            mensagemErro: 'Sign in to confirm you are not a bot',
          },
        }),
      );
    });

    it('é idempotente: resposta repetida não grava nem notifica de novo', async () => {
      prisma.analiseAcordes.updateMany.mockResolvedValue({ count: 0 });

      const resposta = await service.receberResultado({
        analiseId: 7,
        status: 'concluida',
        acordes: [],
      });

      expect(resposta).toEqual({ gravado: false });
      expect(notificacoes.notificarAnaliseAcordes).not.toHaveBeenCalled();
    });
  });

  describe('expirarTravadas', () => {
    it('marca como falha as análises sem resposta e avisa os solicitantes', async () => {
      prisma.analiseAcordes.findMany.mockResolvedValue([{ id: 7 }, { id: 8 }]);
      prisma.analiseAcordes.updateMany
        .mockResolvedValueOnce({ count: 1 })
        .mockResolvedValueOnce({ count: 0 });
      prisma.analiseAcordes.findUnique.mockResolvedValue({
        titulo: null,
        status: 'falhou',
        solicitacoes: [{ usuarioId: 3 }],
      });

      await expect(service.expirarTravadas()).resolves.toBe(1);

      expect(prisma.analiseAcordes.updateMany).toHaveBeenCalledWith({
        where: { id: 7, status: { in: ['pendente', 'processando'] } },
        data: contendo({ motivoFalha: 'tempo_esgotado' }),
      });
      expect(notificacoes.notificarAnaliseAcordes).toHaveBeenCalledTimes(1);
      expect(notificacoes.notificarAnaliseAcordes).toHaveBeenCalledWith(
        3,
        7,
        null,
        false,
      );
    });
  });
});

describe('utilitários de arquivo', () => {
  it('converte o nome que o multer entrega em latin1 para UTF-8', () => {
    const latin1 = Buffer.from('Ensaio louvor é.m4a', 'utf8').toString(
      'latin1',
    );
    expect(nomeDoArquivo(latin1)).toBe('Ensaio louvor é.m4a');
  });

  it('mantém nomes que já estão corretos e remove caminho e caracteres de controle', () => {
    expect(nomeDoArquivo('../../etc/passwd')).toBe('passwd');
    expect(nomeDoArquivo('musica\u0000.mp3')).toBe('musica.mp3');
    expect(nomeDoArquivo('')).toBe('Áudio enviado');
  });

  it.each([
    [{ originalname: 'a.mp3', mimetype: 'audio/mpeg' }, true],
    [
      { originalname: 'gravacao.m4a', mimetype: 'application/octet-stream' },
      true,
    ],
    [{ originalname: 'sem-extensao', mimetype: 'audio/x-m4a' }, true],
    [{ originalname: 'foto.jpg', mimetype: 'image/jpeg' }, false],
  ])('ehAudio(%o) = %s', (arquivo, esperado) => {
    expect(ehAudio(arquivo)).toBe(esperado);
  });
});
