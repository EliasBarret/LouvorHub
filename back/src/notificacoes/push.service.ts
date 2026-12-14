import {
  BadRequestException,
  Injectable,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Notificacao, TipoNotificacao } from '@prisma/client';
import * as webpush from 'web-push';
import { PrismaService } from '../prisma/prisma.service';
import { InscricaoPushDto } from './dto/inscricao-push.dto';

export type NotificacaoPush = Pick<
  Notificacao,
  'id' | 'usuarioId' | 'titulo' | 'mensagem' | 'tipo' | 'referenciaId'
>;

/**
 * Serviços de push dos navegadores aceitos como destino. Como o back faz requisições ao
 * endpoint informado pelo cliente, aceitar qualquer URL permitiria SSRF.
 */
const HOSTS_PUSH_PERMITIDOS: RegExp[] = [
  /^fcm\.googleapis\.com$/, // Chrome, Edge (Android), Samsung Internet, Opera
  /^(?:[\w-]+\.)*push\.apple\.com$/, // Safari (iOS/iPadOS 16.4+ e macOS)
  /^(?:[\w-]+\.)*push\.services\.mozilla\.com$/, // Firefox
  /^(?:[\w-]+\.)*notify\.windows\.com$/, // Edge (Windows)
];

/** Mesma regra de navegação do front (post-notification-toast). */
const TIPOS_REPERTORIO: TipoNotificacao[] = [
  TipoNotificacao.escalacao,
  TipoNotificacao.lembrete_culto,
  TipoNotificacao.lembrete_culto_hora,
  TipoNotificacao.repertorio_alterado,
  TipoNotificacao.repertorio_aprovado,
  TipoNotificacao.repertorio_reprovado,
  TipoNotificacao.repertorio_pendente_aprovacao,
  TipoNotificacao.confirmacao_pendente,
  TipoNotificacao.musico_confirmou,
];

const TTL_PADRAO_S = 24 * 60 * 60;
// "Culto em 1 hora" perde o sentido se for entregue depois do início do culto.
const TTL_LEMBRETE_HORA_S = 60 * 60;

export function endpointPermitido(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    return (
      url.protocol === 'https:' &&
      HOSTS_PUSH_PERMITIDOS.some((host) => host.test(url.hostname))
    );
  } catch {
    return false;
  }
}

export function urlDaNotificacao(
  tipo: TipoNotificacao,
  referenciaId: number | null,
): string {
  if (!referenciaId) return '/notificacoes';
  if (
    tipo === TipoNotificacao.analise_acordes_concluida ||
    tipo === TipoNotificacao.analise_acordes_falhou
  ) {
    return `/acordes/${referenciaId}`;
  }
  if (tipo === TipoNotificacao.musico_confirmou) {
    return `/repertorios/${referenciaId}/confirmacoes`;
  }
  if (TIPOS_REPERTORIO.includes(tipo)) return `/repertorios/${referenciaId}`;
  return '/notificacoes';
}

/** Payload no formato exibido pelo service worker do Angular (`ngsw-worker.js`). */
function montarPayload(notificacao: NotificacaoPush): string {
  const url = urlDaNotificacao(notificacao.tipo, notificacao.referenciaId);
  return JSON.stringify({
    notification: {
      title: notificacao.titulo,
      body: notificacao.mensagem,
      icon: '/icons/icon-192x192.png',
      badge: '/icons/badge-96x96.png',
      tag: `notificacao-${notificacao.id}`,
      data: {
        url,
        onActionClick: {
          default: { operation: 'focusLastFocusedOrOpen', url },
        },
      },
    },
  });
}

@Injectable()
export class PushService implements OnModuleInit {
  private readonly logger = new Logger(PushService.name);
  private publicKey: string | null = null;

  constructor(
    private prisma: PrismaService,
    private config: ConfigService,
  ) {}

  onModuleInit() {
    const publicKey = this.config.get<string>('VAPID_PUBLIC_KEY');
    const privateKey = this.config.get<string>('VAPID_PRIVATE_KEY');
    const subject = this.config.get<string>('VAPID_SUBJECT');

    if (!publicKey || !privateKey || !subject) {
      this.logger.warn(
        'VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY ou VAPID_SUBJECT não configuradas. ' +
          'As notificações push estão desativadas (o restante do sistema segue normal).',
      );
      return;
    }

    try {
      webpush.setVapidDetails(subject, publicKey, privateKey);
      this.publicKey = publicKey;
      this.logger.log('🔔 Web Push configurado');
    } catch (error) {
      this.logger.error(
        `Chaves VAPID inválidas, notificações push desativadas: ${(error as Error).message}`,
      );
    }
  }

  /** `null` quando o push está desativado no servidor. */
  get chavePublica(): string | null {
    return this.publicKey;
  }

  async inscrever(
    usuarioId: number,
    dto: InscricaoPushDto,
    userAgent?: string,
  ) {
    if (!endpointPermitido(dto.endpoint)) {
      throw new BadRequestException('Endpoint de push não reconhecido.');
    }

    // O endpoint identifica o aparelho: se outro usuário entrar nele, a inscrição passa a ser dele.
    const dados = {
      usuarioId,
      p256dh: dto.keys.p256dh,
      auth: dto.keys.auth,
      userAgent: userAgent?.slice(0, 255) ?? null,
    };
    await this.prisma.inscricaoPush.upsert({
      where: { endpoint: dto.endpoint },
      create: { endpoint: dto.endpoint, ...dados },
      update: dados,
    });
  }

  async cancelar(usuarioId: number, endpoint: string) {
    await this.prisma.inscricaoPush.deleteMany({
      where: { usuarioId, endpoint },
    });
  }

  /** Dispara o push em segundo plano: falhas são registradas e nunca afetam quem criou a notificação. */
  enviarNotificacao(notificacao: NotificacaoPush): void {
    if (!this.publicKey) return;

    this.enviarParaUsuario(notificacao).catch((error) =>
      this.logger.warn(
        `Falha ao enviar push da notificação ${notificacao.id}: ${(error as Error).message}`,
      ),
    );
  }

  private async enviarParaUsuario(notificacao: NotificacaoPush) {
    const inscricoes = await this.prisma.inscricaoPush.findMany({
      where: { usuarioId: notificacao.usuarioId },
    });
    if (inscricoes.length === 0) return;

    const payload = montarPayload(notificacao);
    const lembreteHora =
      notificacao.tipo === TipoNotificacao.lembrete_culto_hora;
    const opcoes: webpush.RequestOptions = {
      TTL: lembreteHora ? TTL_LEMBRETE_HORA_S : TTL_PADRAO_S,
      urgency: lembreteHora ? 'high' : 'normal',
    };

    await Promise.all(
      inscricoes.map(async (inscricao) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: inscricao.endpoint,
              keys: { p256dh: inscricao.p256dh, auth: inscricao.auth },
            },
            payload,
            opcoes,
          );
        } catch (error) {
          const status = (error as webpush.WebPushError).statusCode;
          if (status === 404 || status === 410) {
            // Inscrição expirada ou cancelada no aparelho (ex.: logout ou permissão revogada).
            await this.prisma.inscricaoPush.deleteMany({
              where: { endpoint: inscricao.endpoint },
            });
            return;
          }
          this.logger.warn(
            `Push recusado (status ${status ?? 'desconhecido'}) para a inscrição ${inscricao.id}`,
          );
        }
      }),
    );
  }
}
