import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as webpush from 'web-push';
import { PrismaService } from '../prisma/prisma.service';
import {
  NotificacaoPush,
  PushService,
  endpointPermitido,
  urlDaNotificacao,
} from './push.service';

jest.mock('web-push', () => ({
  setVapidDetails: jest.fn(),
  sendNotification: jest.fn(),
}));

const sendNotification = webpush.sendNotification as jest.Mock;

const VAPID = {
  VAPID_PUBLIC_KEY: 'chave-publica',
  VAPID_PRIVATE_KEY: 'chave-privada',
  VAPID_SUBJECT: 'mailto:ministerio@exemplo.com',
};

const ENDPOINT_FCM = 'https://fcm.googleapis.com/fcm/send/abc123';
const INSCRICAO = {
  id: 3,
  endpoint: ENDPOINT_FCM,
  p256dh: 'p256',
  auth: 'auth',
};

const NOTIFICACAO: NotificacaoPush = {
  id: 10,
  usuarioId: 7,
  titulo: 'Você foi escalado!',
  mensagem: 'Você foi escalado para o repertório "Culto de domingo".',
  tipo: 'escalacao',
  referenciaId: 42,
};

function criarServico(env: Record<string, string> = VAPID) {
  const prisma = {
    inscricaoPush: {
      upsert: jest.fn().mockResolvedValue({}),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      findMany: jest.fn().mockResolvedValue([INSCRICAO]),
    },
  };
  const config = { get: jest.fn((chave: string) => env[chave]) };
  const service = new PushService(
    prisma as unknown as PrismaService,
    config as unknown as ConfigService,
  );
  service.onModuleInit();
  return { service, prisma };
}

/** O envio é disparado em segundo plano; aguarda as promessas pendentes terminarem. */
const aguardarEnvio = () => new Promise((resolve) => setImmediate(resolve));

describe('PushService', () => {
  beforeEach(() => jest.clearAllMocks());

  it('fica desativado e não envia nada quando as chaves VAPID não estão configuradas', async () => {
    const { service, prisma } = criarServico({});

    service.enviarNotificacao(NOTIFICACAO);
    await aguardarEnvio();

    expect(service.chavePublica).toBeNull();
    expect(prisma.inscricaoPush.findMany).not.toHaveBeenCalled();
    expect(sendNotification).not.toHaveBeenCalled();
  });

  it('envia no formato do service worker do Angular, abrindo o repertório ao tocar', async () => {
    const { service } = criarServico();

    service.enviarNotificacao(NOTIFICACAO);
    await aguardarEnvio();

    const [inscricao, payload] = sendNotification.mock.calls[0] as [
      unknown,
      string,
    ];
    expect(inscricao).toEqual({
      endpoint: ENDPOINT_FCM,
      keys: { p256dh: 'p256', auth: 'auth' },
    });
    expect(JSON.parse(payload)).toMatchObject({
      notification: {
        title: NOTIFICACAO.titulo,
        body: NOTIFICACAO.mensagem,
        data: {
          url: '/repertorios/42',
          onActionClick: {
            default: {
              operation: 'focusLastFocusedOrOpen',
              url: '/repertorios/42',
            },
          },
        },
      },
    });
  });

  it('remove a inscrição quando o serviço de push informa que ela expirou (410)', async () => {
    const { service, prisma } = criarServico();
    sendNotification.mockRejectedValueOnce({ statusCode: 410 });

    service.enviarNotificacao(NOTIFICACAO);
    await aguardarEnvio();

    expect(prisma.inscricaoPush.deleteMany).toHaveBeenCalledWith({
      where: { endpoint: ENDPOINT_FCM },
    });
  });

  it('não registra inscrição cujo endpoint não é de um serviço de push conhecido', async () => {
    const { service, prisma } = criarServico();
    const dto = {
      endpoint: 'https://servidor-interno.local/push',
      keys: { p256dh: 'p256', auth: 'auth' },
    };

    await expect(service.inscrever(7, dto)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(prisma.inscricaoPush.upsert).not.toHaveBeenCalled();
  });

  it.each([
    ['https://fcm.googleapis.com/fcm/send/abc', true],
    ['https://web.push.apple.com/QGx1', true],
    ['https://updates.push.services.mozilla.com/wpush/v2/abc', true],
    ['https://wns2-bn3p.notify.windows.com/w/?token=abc', true],
    ['http://fcm.googleapis.com/fcm/send/abc', false],
    ['https://fcm.googleapis.com.atacante.com/abc', false],
    ['https://localhost/abc', false],
    ['nao-e-uma-url', false],
  ])('endpointPermitido(%s) = %s', (endpoint, esperado) => {
    expect(endpointPermitido(endpoint)).toBe(esperado);
  });

  it.each([
    ['analise_acordes_concluida', 12, '/acordes/12'],
    ['analise_acordes_falhou', 12, '/acordes/12'],
    ['escalacao', 5, '/repertorios/5'],
    ['analise_acordes_concluida', null, '/notificacoes'],
  ] as const)('urlDaNotificacao(%s, %s) = %s', (tipo, referenciaId, url) => {
    expect(urlDaNotificacao(tipo, referenciaId)).toBe(url);
  });
});
