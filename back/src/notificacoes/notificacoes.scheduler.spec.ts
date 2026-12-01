import { PrismaService } from '../prisma/prisma.service';
import { NotificacoesScheduler } from './notificacoes.scheduler';
import { NotificacoesService } from './notificacoes.service';

describe('NotificacoesScheduler · presenças pendentes', () => {
  const prisma = { escalacaoMusico: { findMany: jest.fn() } };
  const notificacoes = {
    notificarLembretePresenca: jest.fn(),
    notificarPendenciasPresenca: jest.fn(),
  };
  const scheduler = new NotificacoesScheduler(
    prisma as unknown as PrismaService,
    notificacoes as unknown as NotificacoesService,
  );
  const dia = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
  const pendente = (
    usuarioId: number,
    id: number,
    dataCulto: string,
    horario: string | null = '10:00',
  ) => ({
    usuarioId,
    repertorio: {
      id,
      nome: `Culto ${id}`,
      dataCulto: dia(dataCulto),
      horario,
      criadorId: 9,
    },
  });

  beforeEach(() => {
    jest.resetAllMocks();
    // Terça-feira, 08h em Brasília
    jest.useFakeTimers().setSystemTime(new Date('2026-12-01T11:00:00.000Z'));
    notificacoes.notificarLembretePresenca.mockResolvedValue({ id: 1 });
  });

  afterEach(() => jest.useRealTimers());

  it('cobra cada pendente e resume para quem montou as escalas que acontecem em até 2 dias', async () => {
    prisma.escalacaoMusico.findMany.mockResolvedValue([
      pendente(1, 20, '2026-12-02'),
      pendente(2, 20, '2026-12-02'),
      pendente(3, 21, '2026-12-04'),
    ]);

    await scheduler.lembretePresencasPendentes();

    expect(notificacoes.notificarLembretePresenca).toHaveBeenCalledTimes(3);
    expect(notificacoes.notificarLembretePresenca).toHaveBeenCalledWith(
      1,
      20,
      'Culto 20',
      dia('2026-12-02'),
      20,
    );
    expect(notificacoes.notificarPendenciasPresenca).toHaveBeenCalledTimes(1);
    expect(notificacoes.notificarPendenciasPresenca).toHaveBeenCalledWith(
      9,
      20,
      'Culto 20',
      dia('2026-12-02'),
      2,
    );
  });

  it('pula cultos que já começaram hoje e só busca escalas que pedem confirmação', async () => {
    prisma.escalacaoMusico.findMany.mockResolvedValue([
      pendente(1, 22, '2026-12-01', '07:00'),
      pendente(2, 23, '2026-12-01', '19:30'),
    ]);

    await scheduler.lembretePresencasPendentes();

    expect(notificacoes.notificarLembretePresenca).toHaveBeenCalledTimes(1);
    expect(notificacoes.notificarLembretePresenca).toHaveBeenCalledWith(
      2,
      23,
      'Culto 23',
      dia('2026-12-01'),
      20,
    );
    expect(prisma.escalacaoMusico.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          statusPresenca: 'pendente',
          usuario: { perfil: { not: 'Sonoplasta' } },
          repertorio: expect.objectContaining({ pedirConfirmacao: true }),
        }),
      }),
    );
  });
});
