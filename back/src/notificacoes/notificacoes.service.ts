import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TipoNotificacao } from '@prisma/client';
import { PushService } from './push.service';
import { formatarDataCulto } from '../common/utils/data-culto';

@Injectable()
export class NotificacoesService {
  constructor(
    private prisma: PrismaService,
    private push: PushService,
  ) {}

  async getAll(userId: number, page = 0, size = 50) {
    const [notificacoes, total] = await this.prisma.$transaction([
      this.prisma.notificacao.findMany({
        where: { usuarioId: userId },
        skip: page * size,
        take: size,
        orderBy: { criadoEm: 'desc' },
      }),
      this.prisma.notificacao.count({ where: { usuarioId: userId } }),
    ]);
    return { conteudo: notificacoes, total, pagina: page, tamanhoPagina: size };
  }

  async marcarComoLida(id: number, userId: number) {
    const notif = await this.prisma.notificacao.findFirst({
      where: { id, usuarioId: userId },
    });
    if (!notif) throw new NotFoundException('Notificação não encontrada.');
    return this.prisma.notificacao.update({ where: { id }, data: { lida: true } });
  }

  async marcarTodasLidas(userId: number) {
    await this.prisma.notificacao.updateMany({
      where: { usuarioId: userId, lida: false },
      data: { lida: true },
    });
  }

  async getNaoLidasCount(userId: number) {
    return this.prisma.notificacao.count({
      where: { usuarioId: userId, lida: false },
    });
  }

  async criar(
    usuarioId: number,
    titulo: string,
    mensagem: string,
    tipo: TipoNotificacao,
    referenciaId?: number,
    referenciaTipo?: string,
  ) {
    const notificacao = await this.prisma.notificacao.create({
      data: { usuarioId, titulo, mensagem, tipo, referenciaId, referenciaTipo },
    });
    this.push.enviarNotificacao(notificacao);
    return notificacao;
  }

  /** Cria notificação apenas se ainda não existe uma do mesmo tipo+repertório para o usuário (evita duplicatas). */
  private async criarDeduplicado(
    usuarioId: number,
    titulo: string,
    mensagem: string,
    tipo: TipoNotificacao,
    referenciaId: number,
    referenciaTipo = 'repertorio',
  ) {
    const existe = await this.prisma.notificacao.findFirst({
      where: { usuarioId, tipo, referenciaId, referenciaTipo },
    });
    if (existe) return null;
    return this.criar(usuarioId, titulo, mensagem, tipo, referenciaId, referenciaTipo);
  }

  /** Como `criarDeduplicado`, mas só bloqueia se a última igual foi criada há menos de `horas`. */
  private async criarSemRecente(
    usuarioId: number,
    titulo: string,
    mensagem: string,
    tipo: TipoNotificacao,
    referenciaId: number,
    referenciaTipo: string,
    horas: number,
  ) {
    const recente = await this.prisma.notificacao.findFirst({
      where: {
        usuarioId,
        tipo,
        referenciaId,
        referenciaTipo,
        criadoEm: { gte: new Date(Date.now() - horas * 3_600_000) },
      },
      select: { id: true },
    });
    if (recente) return null;
    return this.criar(usuarioId, titulo, mensagem, tipo, referenciaId, referenciaTipo);
  }

  // ─── Helpers de domínio ──────────────────────────────────────────────────────

  /** Detecção de acordes terminou (ou falhou): abre /acordes/{analiseId}. */
  async notificarAnaliseAcordes(
    usuarioId: number,
    analiseId: number,
    titulo: string | null,
    concluida: boolean,
  ) {
    const musica = titulo ? `"${titulo}"` : 'a música';
    return concluida
      ? this.criar(
          usuarioId,
          'Acordes prontos!',
          `Os acordes de ${musica} estão prontos para você estudar.`,
          TipoNotificacao.analise_acordes_concluida,
          analiseId,
          'analise_acordes',
        )
      : this.criar(
          usuarioId,
          'Não foi possível detectar os acordes',
          `A análise de ${musica} não deu certo. Abra para tentar de novo ou enviar o arquivo de áudio.`,
          TipoNotificacao.analise_acordes_falhou,
          analiseId,
          'analise_acordes',
        );
  }

  /** Músico/cantor escalado para um repertório. */
  async notificarEscalacao(
    usuarioId: number,
    repertorioId: number,
    repertorioNome: string,
    dataCulto: Date,
    opcoes: { pedirConfirmacao?: boolean; sonoplasta?: boolean; forcar?: boolean } = {},
  ) {
    const data = formatarDataCulto(dataCulto);
    let mensagem: string;
    if (opcoes.sonoplasta) {
      mensagem = `Você foi escalado(a) na sonoplastia de "${repertorioNome}" em ${data}.`;
    } else if (opcoes.pedirConfirmacao) {
      mensagem = `Você foi escalado(a) para "${repertorioNome}" em ${data}. Confirme se poderá participar e se conhece as músicas.`;
    } else {
      mensagem = `Você foi escalado para o repertório "${repertorioNome}" em ${data}. Confirme se conhece as músicas.`;
    }
    // Quem sai e volta para a escala precisa receber o aviso de novo.
    if (opcoes.forcar) {
      return this.criar(usuarioId, 'Você foi escalado!', mensagem, TipoNotificacao.escalacao, repertorioId, 'repertorio');
    }
    return this.criarDeduplicado(usuarioId, 'Você foi escalado!', mensagem, TipoNotificacao.escalacao, repertorioId);
  }

  /** Quem deixou de fazer parte de uma escala. */
  async notificarRemocaoEscalacao(usuarioId: number, repertorioId: number, repertorioNome: string, dataCulto: Date) {
    return this.criar(
      usuarioId,
      'Escala atualizada',
      `Você não está mais escalado(a) em "${repertorioNome}" (${formatarDataCulto(dataCulto)}).`,
      TipoNotificacao.repertorio_alterado,
      repertorioId,
      'repertorio',
    );
  }

  /** Notifica múltiplos usuários que o repertório foi alterado. */
  async notificarAlteracaoRepertorio(
    usuarioIds: number[],
    repertorioId: number,
    repertorioNome: string,
    detalhe = 'Verifique se as músicas e escalações ainda estão corretas.',
  ) {
    await Promise.all(
      usuarioIds.map((uid) =>
        this.criar(
          uid,
          'Repertório atualizado',
          `O repertório "${repertorioNome}" foi alterado. ${detalhe}`,
          TipoNotificacao.repertorio_alterado,
          repertorioId,
          'repertorio',
        ),
      ),
    );
  }

  /** Data, horário ou local do culto mudaram: avisa todos os escalados. */
  async notificarAlteracaoAgenda(
    usuarioIds: number[],
    repertorioId: number,
    repertorioNome: string,
    dataCulto: Date,
    horario?: string | null,
    pedirNovaConfirmacao = false,
  ) {
    const quando = `${formatarDataCulto(dataCulto)}${horario ? ` às ${horario}` : ''}`;
    const complemento = pedirNovaConfirmacao ? ' Confirme novamente se poderá participar.' : '';
    await Promise.all(
      usuarioIds.map((uid) =>
        this.criar(
          uid,
          'Data ou horário alterado',
          `O culto "${repertorioNome}" agora é em ${quando}.${complemento}`,
          TipoNotificacao.repertorio_alterado,
          repertorioId,
          'repertorio',
        ),
      ),
    );
  }

  /** Notifica pastores/ADMs que há um repertório aguardando aprovação. */
  async notificarRepertorioPendenteAprovacao(usuarioIds: number[], repertorioId: number, repertorioNome: string) {
    await Promise.all(
      usuarioIds.map((uid) =>
        this.criarDeduplicado(
          uid,
          'Repertório aguardando aprovação',
          `O repertório "${repertorioNome}" está aguardando sua aprovação.`,
          TipoNotificacao.repertorio_pendente_aprovacao,
          repertorioId,
        ),
      ),
    );
  }

  /** Notifica músicos/ministro que o pastor aprovou o repertório. */
  async notificarRepertorioAprovado(usuarioIds: number[], repertorioId: number, repertorioNome: string) {
    await Promise.all(
      usuarioIds.map((uid) =>
        this.criar(
          uid,
          'Repertório aprovado ✓',
          `O repertório "${repertorioNome}" foi aprovado pelo pastor.`,
          TipoNotificacao.repertorio_aprovado,
          repertorioId,
          'repertorio',
        ),
      ),
    );
  }

  /** Notifica músicos/ministro que o pastor reprovou o repertório. */
  async notificarRepertorioReprovado(usuarioIds: number[], repertorioId: number, repertorioNome: string, motivo?: string | null) {
    const detalhe = motivo ? ` Motivo: ${motivo}` : '';
    await Promise.all(
      usuarioIds.map((uid) =>
        this.criar(
          uid,
          'Repertório reprovado',
          `O repertório "${repertorioNome}" foi reprovado pelo pastor.${detalhe}`,
          TipoNotificacao.repertorio_reprovado,
          repertorioId,
          'repertorio',
        ),
      ),
    );
  }

  /** Lembrete ao músico de confirmações pendentes em um repertório. */
  async notificarConfirmacaoPendente(usuarioId: number, repertorioId: number, repertorioNome: string) {
    return this.criarDeduplicado(
      usuarioId,
      'Confirmação pendente',
      `Você tem confirmações pendentes no repertório "${repertorioNome}". Informe se conhece as músicas.`,
      TipoNotificacao.confirmacao_pendente,
      repertorioId,
    );
  }

  /** Avisa quem monta a escala que um músico não poderá participar ou voltou atrás. */
  async notificarPresencaRespondida(
    destinatarioId: number,
    nomeMusico: string,
    status: 'recusado' | 'confirmado',
    motivo: string | null,
    repertorioId: number,
    repertorioNome: string,
    dataCulto: Date,
  ) {
    const data = formatarDataCulto(dataCulto);
    if (status === 'recusado') {
      const detalhe = motivo ? ` Motivo: ${motivo}` : '';
      return this.criar(
        destinatarioId,
        'Presença recusada',
        `${nomeMusico} não poderá participar de "${repertorioNome}" (${data}).${detalhe}`,
        TipoNotificacao.presenca_recusada,
        repertorioId,
        'repertorio',
      );
    }
    return this.criar(
      destinatarioId,
      'Presença confirmada',
      `${nomeMusico} voltou atrás e poderá participar de "${repertorioNome}" (${data}).`,
      TipoNotificacao.musico_confirmou,
      repertorioId,
      'repertorio',
    );
  }

  /** Pede de novo a confirmação de presença. Por padrão não repete antes de uma hora. */
  async notificarLembretePresenca(
    usuarioId: number,
    repertorioId: number,
    repertorioNome: string,
    dataCulto: Date,
    horasEntreLembretes = 1,
  ) {
    return this.criarSemRecente(
      usuarioId,
      'Confirme sua presença',
      `Você ainda não respondeu se poderá participar de "${repertorioNome}" em ${formatarDataCulto(dataCulto)}.`,
      TipoNotificacao.lembrete_presenca,
      repertorioId,
      'repertorio',
      horasEntreLembretes,
    );
  }

  /** Resumo para quem montou a escala: faltam respostas de presença perto da data. */
  async notificarPendenciasPresenca(
    usuarioId: number,
    repertorioId: number,
    repertorioNome: string,
    dataCulto: Date,
    pendentes: number,
    horasEntreAvisos = 20,
  ) {
    const quando = formatarDataCulto(dataCulto);
    const quem = pendentes === 1 ? '1 pessoa ainda não confirmou' : `${pendentes} pessoas ainda não confirmaram`;
    return this.criarSemRecente(
      usuarioId,
      'Presenças pendentes',
      `${quem} presença em "${repertorioNome}" (${quando}).`,
      TipoNotificacao.lembrete_presenca,
      repertorioId,
      'repertorio_pendencias',
      horasEntreAvisos,
    );
  }

  /** Notifica o ministro que um músico informou se conhece ou não uma música. */
  async notificarMusicoConfirmou(
    ministroId: number,
    nomeMusico: string,
    nomeMusica: string,
    status: string,
    repertorioId: number,
    repertorioNome: string,
  ) {
    const acao = status === 'conhece' ? 'conhece' : 'NÃO conhece';
    return this.criar(
      ministroId,
      'Confirmação recebida',
      `${nomeMusico} informou que ${acao} a música "${nomeMusica}" (${repertorioNome}).`,
      TipoNotificacao.musico_confirmou,
      repertorioId,
      'repertorio',
    );
  }

  /** Lembrete de culto 1 dia antes — para todos os escalados. */
  async notificarLembreteCulto(usuarioId: number, repertorioId: number, repertorioNome: string, dataCulto: Date) {
    const data = dataCulto.toLocaleDateString('pt-BR');
    return this.criarDeduplicado(
      usuarioId,
      'Culto amanhã!',
      `O culto "${repertorioNome}" acontece amanhã (${data}). Não se esqueça de se preparar.`,
      TipoNotificacao.lembrete_culto,
      repertorioId,
    );
  }

  /** Lembrete de culto 1 hora antes — para todos os escalados. */
  async notificarLembreteCultoHora(usuarioId: number, repertorioId: number, repertorioNome: string, horario: string) {
    return this.criarDeduplicado(
      usuarioId,
      'Culto em 1 hora!',
      `O culto "${repertorioNome}" começa em aproximadamente 1 hora (${horario}). Esteja pronto!`,
      TipoNotificacao.lembrete_culto_hora,
      repertorioId,
    );
  }

  // ─── Busca auxiliar ──────────────────────────────────────────────────────────

  /** Retorna IDs dos pastores e ADMs de uma igreja. */
  async getPastoresAdmsPorIgreja(igrejaId: number): Promise<number[]> {
    const membros = await this.prisma.membroIgreja.findMany({
      where: {
        igrejaId,
        perfil: { in: ['Pastor', 'ADM'] },
      },
      select: { usuarioId: true },
    });
    return membros.map((m) => m.usuarioId);
  }

  /** Retorna IDs de todos os usuários escalados em um repertório. */
  async getEscaladosPorRepertorio(repertorioId: number): Promise<number[]> {
    const escalacoes = await this.prisma.escalacaoMusico.findMany({
      where: { repertorioId },
      select: { usuarioId: true },
    });
    return escalacoes.map((e) => e.usuarioId);
  }

  /** Escalados de um repertório com o perfil, para separar sonoplastas de quem toca. */
  async getEscaladosComPerfil(repertorioId: number): Promise<{ usuarioId: number; sonoplasta: boolean }[]> {
    const escalacoes = await this.prisma.escalacaoMusico.findMany({
      where: { repertorioId },
      select: { usuarioId: true, usuario: { select: { perfil: true } } },
    });
    return escalacoes.map((e) => ({
      usuarioId: e.usuarioId,
      sonoplasta: e.usuario.perfil === 'Sonoplasta',
    }));
  }
}
