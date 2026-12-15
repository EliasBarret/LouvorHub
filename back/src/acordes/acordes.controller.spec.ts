import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import { json, NextFunction, Request, Response } from 'express';
import { existsSync } from 'node:fs';
import type { Server } from 'node:http';
import request from 'supertest';
import { PerfisDeteccaoAcordesGuard } from '../common/guards/perfis-deteccao-acordes.guard';
import { AcordesController } from './acordes.controller';
import {
  AcordesWebhookController,
  SegredoWebhookGuard,
} from './acordes-webhook.controller';
import { AcordesService } from './acordes.service';

const SEGREDO = 'segredo-do-webhook';
const contendo = (esperado: object): unknown =>
  expect.objectContaining(esperado) as unknown;

describe('Rotas de detecção de acordes', () => {
  let app: INestApplication;
  const servidor = () => app.getHttpServer() as Server;
  const acordes = {
    analisarYoutube: jest.fn(),
    analisarUpload: jest.fn(),
    obter: jest.fn(),
    listar: jest.fn(),
    removerDoHistorico: jest.fn(),
    receberResultado: jest.fn(),
  };

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot([{ ttl: 60000, limit: 100 }])],
      controllers: [AcordesController, AcordesWebhookController],
      providers: [
        { provide: AcordesService, useValue: acordes },
        {
          provide: ConfigService,
          useValue: {
            get: (k: string) =>
              k === 'ACORDES_WEBHOOK_SECRET' ? SEGREDO : undefined,
          },
        },
        PerfisDeteccaoAcordesGuard,
        SegredoWebhookGuard,
      ],
    }).compile();

    app = modulo.createNestApplication({ bodyParser: false });
    // Mesma configuração do main.ts.
    app.use('/api/acordes/webhook', json({ limit: '1mb' }));
    app.use(json({ limit: '100kb' }));
    // O JwtAuthGuard global fica de fora: o usuário vem de um header de teste.
    app.use((req: Request, _res: Response, next: NextFunction) => {
      (req as Request & { user: unknown }).user = {
        id: 3,
        perfil: req.header('x-perfil') ?? 'Musico',
      };
      next();
    });
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();
  });

  afterAll(() => app.close());
  beforeEach(() => jest.resetAllMocks());

  describe('POST /api/acordes/youtube', () => {
    it('responde 202 enquanto processa e 200 quando veio do cache', async () => {
      acordes.analisarYoutube.mockResolvedValueOnce({
        analise: { id: 7, status: 'processando' },
        nova: true,
      });
      await request(servidor())
        .post('/api/acordes/youtube')
        .send({ link: 'https://youtu.be/dQw4w9WgXcQ' })
        .expect(202);

      acordes.analisarYoutube.mockResolvedValueOnce({
        analise: { id: 7, status: 'concluida' },
        nova: false,
      });
      const resposta = await request(servidor())
        .post('/api/acordes/youtube')
        .send({ link: 'https://youtu.be/dQw4w9WgXcQ' })
        .expect(200);
      expect(resposta.body).toEqual({ id: 7, status: 'concluida' });
      expect(acordes.analisarYoutube).toHaveBeenCalledWith(
        3,
        'https://youtu.be/dQw4w9WgXcQ',
      );
    });

    it('bloqueia o perfil Sonoplasta', async () => {
      await request(servidor())
        .post('/api/acordes/youtube')
        .set('x-perfil', 'Sonoplasta')
        .send({ link: 'https://youtu.be/dQw4w9WgXcQ' })
        .expect(403);
      expect(acordes.analisarYoutube).not.toHaveBeenCalled();
    });

    it('bloqueia o Sonoplasta também na leitura', async () => {
      await request(servidor())
        .get('/api/acordes')
        .set('x-perfil', 'Sonoplasta')
        .expect(403);
    });

    it('valida o corpo', async () => {
      await request(servidor())
        .post('/api/acordes/youtube')
        .send({})
        .expect(400);
    });
  });

  describe('POST /api/acordes/upload', () => {
    it('recebe o arquivo em disco e repassa o link de referência', async () => {
      let caminho = '';
      acordes.analisarUpload.mockImplementation(
        (_u, arquivo: { path: string }) => {
          caminho = arquivo.path;
          expect(existsSync(caminho)).toBe(true);
          return Promise.resolve({
            analise: { id: 8, status: 'processando' },
            nova: true,
          });
        },
      );

      await request(servidor())
        .post('/api/acordes/upload')
        .field('linkReferencia', 'https://youtu.be/dQw4w9WgXcQ')
        .attach('arquivo', Buffer.from('ID3 audio'), {
          filename: 'ensaio.mp3',
          contentType: 'audio/mpeg',
        })
        .expect(202);

      expect(acordes.analisarUpload).toHaveBeenCalledWith(
        3,
        contendo({
          originalname: 'ensaio.mp3',
          mimetype: 'audio/mpeg',
          size: 9,
        }),
        'https://youtu.be/dQw4w9WgXcQ',
      );
    });

    it('aceita arquivo de vários MB com o ?ngsw-bypass=true que o front envia', async () => {
      acordes.analisarUpload.mockResolvedValue({
        analise: { id: 9, status: 'processando' },
        nova: true,
      });
      const tamanho = 3 * 1024 * 1024;
      await request(servidor())
        .post('/api/acordes/upload?ngsw-bypass=true')
        .attach('arquivo', Buffer.alloc(tamanho, 7), {
          filename: 'ensaio.m4a',
          contentType: 'audio/mp4',
        })
        .expect(202);
      expect(acordes.analisarUpload).toHaveBeenCalledWith(
        3,
        contendo({ originalname: 'ensaio.m4a', size: tamanho }),
        undefined,
      );
    });

    it('campo extra no multipart não impede o upload', async () => {
      acordes.analisarUpload.mockResolvedValue({
        analise: { id: 8, status: 'concluida' },
        nova: false,
      });
      await request(servidor())
        .post('/api/acordes/upload')
        .field('outro', 'x')
        .attach('arquivo', Buffer.from('audio'), 'a.mp3')
        .expect(200);
    });
  });

  describe('POST /api/acordes/webhook', () => {
    const resultado = {
      analiseId: 7,
      status: 'concluida',
      titulo: 'Bondade de Deus',
      duracaoSeg: 230,
      tomDetectado: 'G',
      bpm: 68,
      versaoAnalisador: 'chordino-1.0',
      batidas: [0.42, 1.3],
      acordes: [
        { inicio: 0, fim: 3.2, acorde: 'N' },
        { inicio: 3.2, fim: 6.4, acorde: 'E/G#' },
        { inicio: 6.4, fim: 9.6, acorde: 'Bbmaj7' },
        { inicio: 9.6, fim: 12, acorde: 'C#m7b5' },
      ],
    };

    it('aceita o resultado com o segredo certo', async () => {
      acordes.receberResultado.mockResolvedValue({ gravado: true });
      await request(servidor())
        .post('/api/acordes/webhook')
        .set('X-Webhook-Secret', SEGREDO)
        .send(resultado)
        .expect(200);
      expect(acordes.receberResultado).toHaveBeenCalledWith(
        contendo({ analiseId: 7 }),
      );
    });

    it('recusa sem segredo ou com segredo errado, antes de validar o corpo', async () => {
      await request(servidor())
        .post('/api/acordes/webhook')
        .send({})
        .expect(401);
      await request(servidor())
        .post('/api/acordes/webhook')
        .set('X-Webhook-Secret', 'errado')
        .send(resultado)
        .expect(401);
      expect(acordes.receberResultado).not.toHaveBeenCalled();
    });

    it.each([
      [
        'acorde fora do formato',
        { acordes: [{ inicio: 0, fim: 1, acorde: '<script>' }] },
      ],
      ['concluída sem acordes', { acordes: undefined }],
      ['tom inválido', { tomDetectado: 'H' }],
      ['campo desconhecido', { extra: 1 }],
    ])('recusa %s', async (_caso, alteracao) => {
      await request(servidor())
        .post('/api/acordes/webhook')
        .set('X-Webhook-Secret', SEGREDO)
        .send({ ...resultado, ...alteracao })
        .expect(400);
    });

    it('falha não exige acordes', async () => {
      acordes.receberResultado.mockResolvedValue({ gravado: true });
      await request(servidor())
        .post('/api/acordes/webhook')
        .set('X-Webhook-Secret', SEGREDO)
        .send({
          analiseId: 7,
          status: 'falhou',
          motivoFalha: 'download_bloqueado',
        })
        .expect(200);
    });

    it('aceita resultados maiores que o limite global de 100kb', async () => {
      acordes.receberResultado.mockResolvedValue({ gravado: true });
      const acordesLongos = Array.from({ length: 2000 }, (_, i) => ({
        inicio: i * 0.36,
        fim: (i + 1) * 0.36,
        acorde: i % 2 ? 'C#m7b5' : 'Bbmaj7/D',
      }));
      const batidas = Array.from(
        { length: 3000 },
        (_, i) => Math.round(i * 0.2412 * 100) / 100,
      );
      const corpo = { ...resultado, acordes: acordesLongos, batidas };
      expect(JSON.stringify(corpo).length).toBeGreaterThan(100 * 1024);

      await request(servidor())
        .post('/api/acordes/webhook')
        .set('X-Webhook-Secret', SEGREDO)
        .send(corpo)
        .expect(200);
    });
  });
});
