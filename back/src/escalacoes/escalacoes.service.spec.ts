import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificacoesService } from '../notificacoes/notificacoes.service';
import { DisponibilidadeService } from '../indisponibilidades/disponibilidade.service';
import { EscalacoesService } from './escalacoes.service';

describe('EscalacoesService', () => {
  const prisma = {
    usuario: { findUnique: jest.fn() },
    membroIgreja: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
    repertorio: { findUnique: jest.fn() },
    escalacaoMusico: {
      findUnique: jest.fn(),
      create: jest.fn(),
      delete: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
    },
    musicaEscalada: { create: jest.fn() },
    $transaction: jest.fn(),
  };
  const notificacoes = {
    getPastoresAdmsPorIgreja: jest.fn(),
    notificarPresencaRespondida: jest.fn(),
    notificarEscalacao: jest.fn(),
    notificarRemocaoEscalacao: jest.fn(),
    notificarLembretePresenca: jest.fn(),
  };
  const disponibilidade = { getDisponibilidade: jest.fn() };
  const service = new EscalacoesService(
    prisma as unknown as PrismaService,
    notificacoes as unknown as NotificacoesService,
    disponibilidade as unknown as DisponibilidadeService,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    jest.useRealTimers();
    prisma.$transaction.mockImplementation((arg: unknown) =>
      typeof arg === 'function'
        ? (arg as (tx: unknown) => unknown)(prisma)
        : Promise.all(arg as Promise<unknown>[]),
    );
  });

  describe('sonoplastas', () => {
    it('rejeita escalação manual de sonoplasta', async () => {
      prisma.usuario.findUnique.mockResolvedValue({ perfil: 'Sonoplasta' });

      await expect(
        service.escalar({
          repertorioId: 20,
          usuarioId: 4,
          musicasEscaladas: [],
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(prisma.escalacaoMusico.create).not.toHaveBeenCalled();
    });

    it('impede remover a escalação automática de sonoplasta', async () => {
      prisma.escalacaoMusico.findUnique.mockResolvedValue({
        id: 7,
        usuario: { perfil: 'Sonoplasta' },
      });

      await expect(service.remover(7)).rejects.toBeInstanceOf(
        BadRequestException,
      );

      expect(prisma.escalacaoMusico.delete).not.toHaveBeenCalled();
    });

    it('limita as escalações do sonoplasta às igrejas vinculadas', async () => {
      prisma.membroIgreja.findMany.mockResolvedValue([{ igrejaId: 5 }]);
      prisma.escalacaoMusico.findMany.mockResolvedValue([]);

      await service.getMinhasEscalacoes(4, 'Sonoplasta');

      expect(prisma.escalacaoMusico.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            usuarioId: 4,
            repertorio: expect.objectContaining({
              igrejaId: { in: [5] },
            }),
          }),
        }),
      );
    });

    it('bloqueia detalhes de escalações de outras igrejas', async () => {
      prisma.repertorio.findUnique.mockResolvedValue({ igrejaId: 6 });
      prisma.membroIgreja.findUnique.mockResolvedValue(null);

      await expect(service.getDetalhe(20, 4, 'Sonoplasta')).rejects.toThrow(
        'Repertório não encontrado.',
      );
      expect(prisma.escalacaoMusico.findUnique).not.toHaveBeenCalled();
    });

    it('omite sonoplastas da visão de confirmações musicais', async () => {
      prisma.escalacaoMusico.findMany.mockResolvedValue([
        {
          usuario: { id: 4, nome: 'Técnico', perfil: 'Sonoplasta' },
          musicasEscaladas: [],
        },
        {
          usuario: { id: 8, nome: 'Músico', perfil: 'Musico' },
          statusPresenca: 'pendente',
          musicasEscaladas: [],
        },
      ]);

      await expect(service.getConfirmacoesRepertorio(20)).resolves.toMatchObject({
        totalMusicos: 1,
        porMusico: [{ usuario: { id: 8, nome: 'Músico' } }],
      });
    });
  });

  describe('visão de confirmações com presença', () => {
    const musicaEscalada = (status: string) => ({
      musica: { id: 1, titulo: 'Rendido Estou', tags: [] },
      instrumento: 'Violão',
      confirmacao: { status },
    });

    it('conta a presença e não pesa as músicas de quem não poderá participar', async () => {
      prisma.repertorio.findUnique.mockResolvedValue({ pedirConfirmacao: true });
      prisma.escalacaoMusico.findMany.mockResolvedValue([
        {
          usuario: { id: 1, nome: 'Ana', perfil: 'Cantor' },
          statusPresenca: 'confirmado',
          motivoRecusa: null,
          respondidoEm: new Date('2026-12-01T10:00:00Z'),
          musicasEscaladas: [musicaEscalada('conhece')],
        },
        {
          usuario: { id: 2, nome: 'Bruno', perfil: 'Musico' },
          statusPresenca: 'recusado',
          motivoRecusa: 'Viagem',
          respondidoEm: new Date('2026-12-01T11:00:00Z'),
          musicasEscaladas: [musicaEscalada('pendente'), musicaEscalada('pendente')],
        },
        {
          usuario: { id: 3, nome: 'Carla', perfil: 'Musico' },
          statusPresenca: 'pendente',
          motivoRecusa: null,
          respondidoEm: null,
          musicasEscaladas: [musicaEscalada('pendente')],
        },
        {
          usuario: { id: 4, nome: 'Davi', perfil: 'Sonoplasta' },
          statusPresenca: 'pendente',
          musicasEscaladas: [],
        },
      ]);

      const visao = await service.getConfirmacoesRepertorio(20);

      expect(visao).toMatchObject({
        pedirConfirmacao: true,
        totalMusicos: 3,
        totalConhecem: 1,
        totalPendentes: 1,
        presenca: { total: 3, confirmados: 1, pendentes: 1, recusados: 1 },
      });
      expect(visao.porMusico[1]).toMatchObject({
        statusPresenca: 'recusado',
        motivoRecusa: 'Viagem',
      });
    });

    it('esconde o motivo da recusa de quem não monta a escala, menos o da própria pessoa', async () => {
      prisma.repertorio.findUnique.mockResolvedValue({ pedirConfirmacao: true });
      prisma.escalacaoMusico.findMany.mockResolvedValue([
        {
          usuario: { id: 2, nome: 'Bruno', perfil: 'Musico' },
          statusPresenca: 'recusado',
          motivoRecusa: 'Viagem',
          respondidoEm: new Date('2026-12-01T11:00:00Z'),
          musicasEscaladas: [],
        },
        {
          usuario: { id: 3, nome: 'Carla', perfil: 'Musico' },
          statusPresenca: 'recusado',
          motivoRecusa: 'Saúde',
          respondidoEm: new Date('2026-12-01T12:00:00Z'),
          musicasEscaladas: [],
        },
      ]);
      const motivos = (visao: Awaited<ReturnType<typeof service.getConfirmacoesRepertorio>>) =>
        visao.porMusico.map((m) => m.motivoRecusa);

      expect(motivos(await service.getConfirmacoesRepertorio(20, 7, 'Musico'))).toEqual([null, null]);
      expect(motivos(await service.getConfirmacoesRepertorio(20, 3, 'Musico'))).toEqual([null, 'Saúde']);
      expect(motivos(await service.getConfirmacoesRepertorio(20, 9, 'Ministro'))).toEqual(['Viagem', 'Saúde']);
      expect(motivos(await service.getConfirmacoesRepertorio(20, 10, 'Pastor'))).toEqual(['Viagem', 'Saúde']);
    });

    it('não conta presença quando a escala não pede confirmação', async () => {
      prisma.repertorio.findUnique.mockResolvedValue({ pedirConfirmacao: false });
      prisma.escalacaoMusico.findMany.mockResolvedValue([
        {
          usuario: { id: 1, nome: 'Ana', perfil: 'Cantor' },
          statusPresenca: 'recusado',
          musicasEscaladas: [musicaEscalada('pendente')],
        },
      ]);

      const visao = await service.getConfirmacoesRepertorio(20);

      expect(visao.presenca).toEqual({ total: 0, confirmados: 0, pendentes: 0, recusados: 0 });
      expect(visao.totalPendentes).toBe(1);
    });
  });

  describe('responderPresenca', () => {
    const escalacao = (extra: object = {}, repertorio: object = {}) => ({
      id: 31,
      statusPresenca: 'pendente',
      usuario: { nome: 'Bruno' },
      repertorio: {
        id: 20,
        nome: 'Culto da manhã',
        dataCulto: new Date('2026-12-06T00:00:00.000Z'),
        horario: '10:00',
        criadorId: 9,
        igrejaId: 5,
        pedirConfirmacao: true,
        ...repertorio,
      },
      ...extra,
    });

    beforeEach(() => {
      jest.useFakeTimers().setSystemTime(new Date('2026-12-03T12:00:00.000Z'));
      prisma.escalacaoMusico.update.mockResolvedValue({
        statusPresenca: 'recusado',
        motivoRecusa: 'Viagem',
        respondidoEm: new Date('2026-12-03T12:00:00.000Z'),
      });
      notificacoes.getPastoresAdmsPorIgreja.mockResolvedValue([9, 10, 2]);
    });

    afterEach(() => jest.useRealTimers());

    it('não aceita resposta de quem não está escalado', async () => {
      prisma.escalacaoMusico.findUnique.mockResolvedValue(null);

      await expect(
        service.responderPresenca(2, 20, { status: 'confirmado' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('não aceita resposta quando a escala não pede confirmação', async () => {
      prisma.escalacaoMusico.findUnique.mockResolvedValue(
        escalacao({}, { pedirConfirmacao: false }),
      );

      await expect(
        service.responderPresenca(2, 20, { status: 'confirmado' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.escalacaoMusico.update).not.toHaveBeenCalled();
    });

    it('não aceita mudança depois do início do culto', async () => {
      jest.setSystemTime(new Date('2026-12-06T13:30:00.000Z'));
      prisma.escalacaoMusico.findUnique.mockResolvedValue(escalacao());

      await expect(
        service.responderPresenca(2, 20, { status: 'recusado' }),
      ).rejects.toThrow('O culto já começou');
    });

    it('registra a recusa com motivo e avisa criador e pastores, menos quem recusou', async () => {
      prisma.escalacaoMusico.findUnique.mockResolvedValue(escalacao());

      const resposta = await service.responderPresenca(2, 20, {
        status: 'recusado',
        motivo: '  Viagem  ',
      });

      expect(prisma.escalacaoMusico.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 31 },
          data: expect.objectContaining({
            statusPresenca: 'recusado',
            motivoRecusa: 'Viagem',
          }),
        }),
      );
      expect(resposta).toMatchObject({ repertorioId: 20, statusPresenca: 'recusado' });
      const destinatarios = notificacoes.notificarPresencaRespondida.mock.calls.map(
        (chamada) => chamada[0],
      );
      expect(destinatarios.sort((a, b) => a - b)).toEqual([9, 10]);
      expect(notificacoes.notificarPresencaRespondida).toHaveBeenCalledWith(
        9,
        'Bruno',
        'recusado',
        'Viagem',
        20,
        'Culto da manhã',
        expect.any(Date),
      );
    });

    it('confirmar não incomoda ninguém, e o motivo anterior é apagado', async () => {
      prisma.escalacaoMusico.findUnique.mockResolvedValue(escalacao());
      prisma.escalacaoMusico.update.mockResolvedValue({
        statusPresenca: 'confirmado',
        motivoRecusa: null,
        respondidoEm: new Date(),
      });

      await service.responderPresenca(2, 20, { status: 'confirmado', motivo: 'ignorado' });

      expect(prisma.escalacaoMusico.update.mock.calls[0][0].data).toMatchObject({
        statusPresenca: 'confirmado',
        motivoRecusa: null,
      });
      expect(notificacoes.notificarPresencaRespondida).not.toHaveBeenCalled();
    });

    it('avisa quando quem tinha recusado volta atrás', async () => {
      prisma.escalacaoMusico.findUnique.mockResolvedValue(
        escalacao({ statusPresenca: 'recusado' }),
      );
      prisma.escalacaoMusico.update.mockResolvedValue({
        statusPresenca: 'confirmado',
        motivoRecusa: null,
        respondidoEm: new Date(),
      });

      await service.responderPresenca(2, 20, { status: 'confirmado' });

      expect(notificacoes.notificarPresencaRespondida).toHaveBeenCalledWith(
        9,
        'Bruno',
        'confirmado',
        null,
        20,
        'Culto da manhã',
        expect.any(Date),
      );
    });
  });

  describe('gestão da equipe', () => {
    const gestor = { id: 9, perfil: 'Ministro' as const };
    const repertorio = {
      id: 20,
      nome: 'Culto da manhã',
      dataCulto: new Date('2026-12-06T00:00:00.000Z'),
      igrejaId: 5,
      pedirConfirmacao: true,
    };

    beforeEach(() => {
      prisma.repertorio.findUnique.mockResolvedValue(repertorio);
      prisma.membroIgreja.findUnique.mockResolvedValue({ id: 1 });
    });

    it('exige vínculo com a igreja da escala (exceto ADM)', async () => {
      prisma.membroIgreja.findUnique.mockResolvedValue(null);
      prisma.escalacaoMusico.findMany.mockResolvedValue([]);

      await expect(
        service.lembrar(gestor, 20),
      ).rejects.toBeInstanceOf(ForbiddenException);
      await expect(
        service.lembrar({ id: 1, perfil: 'ADM' }, 20),
      ).resolves.toBeDefined();
    });

    describe('substituir', () => {
      const saindo = {
        id: 31,
        usuario: { perfil: 'Musico' },
        musicasEscaladas: [
          { musicaId: 10, instrumento: 'Violão' },
          { musicaId: 11, instrumento: 'Violão' },
        ],
      };

      beforeEach(() => {
        prisma.escalacaoMusico.findUnique
          .mockResolvedValueOnce(saindo)
          .mockResolvedValueOnce(null);
        prisma.usuario.findUnique.mockResolvedValue({
          perfil: 'Musico',
          membros: [{ igrejaId: 5, perfil: 'Musico' }],
        });
        prisma.escalacaoMusico.create.mockResolvedValue({ id: 32 });
      });

      it('passa as músicas e os instrumentos para quem entra, e avisa os dois', async () => {
        const resposta = await service.substituir(gestor, 20, {
          deUsuarioId: 2,
          paraUsuarioId: 3,
        });

        expect(resposta).toEqual({ substituido: true, paraUsuarioId: 3 });
        expect(prisma.escalacaoMusico.create).toHaveBeenCalledWith({
          data: { repertorioId: 20, usuarioId: 3 },
          select: { id: true },
        });
        expect(prisma.musicaEscalada.create).toHaveBeenCalledTimes(2);
        expect(prisma.musicaEscalada.create).toHaveBeenCalledWith({
          data: {
            escalacaoId: 32,
            musicaId: 11,
            instrumento: 'Violão',
            confirmacao: { create: { musicaId: 11, status: 'pendente' } },
          },
        });
        expect(prisma.escalacaoMusico.delete).toHaveBeenCalledWith({ where: { id: 31 } });
        expect(notificacoes.notificarEscalacao).toHaveBeenCalledWith(
          3,
          20,
          'Culto da manhã',
          repertorio.dataCulto,
          { pedirConfirmacao: true, forcar: true },
        );
        expect(notificacoes.notificarRemocaoEscalacao).toHaveBeenCalledWith(
          2,
          20,
          'Culto da manhã',
          repertorio.dataCulto,
        );
      });

      it('recusa trocar a pessoa por ela mesma', async () => {
        await expect(
          service.substituir(gestor, 20, { deUsuarioId: 2, paraUsuarioId: 2 }),
        ).rejects.toBeInstanceOf(BadRequestException);
      });

      it('recusa quem não faz parte da igreja ou é sonoplasta', async () => {
        prisma.usuario.findUnique.mockResolvedValueOnce({
          perfil: 'Musico',
          membros: [{ igrejaId: 6, perfil: 'Musico' }],
        });
        await expect(
          service.substituir(gestor, 20, { deUsuarioId: 2, paraUsuarioId: 3 }),
        ).rejects.toThrow('não faz parte da igreja');

        prisma.escalacaoMusico.findUnique
          .mockReset()
          .mockResolvedValueOnce(saindo)
          .mockResolvedValueOnce(null);
        prisma.usuario.findUnique.mockResolvedValueOnce({
          perfil: 'Sonoplasta',
          membros: [{ igrejaId: 5, perfil: 'Sonoplasta' }],
        });
        await expect(
          service.substituir(gestor, 20, { deUsuarioId: 2, paraUsuarioId: 3 }),
        ).rejects.toThrow('Sonoplastas');
        expect(prisma.escalacaoMusico.create).not.toHaveBeenCalled();
      });

      it('recusa quem já está na escala', async () => {
        prisma.escalacaoMusico.findUnique
          .mockReset()
          .mockResolvedValueOnce(saindo)
          .mockResolvedValueOnce({ id: 40 });

        await expect(
          service.substituir(gestor, 20, { deUsuarioId: 2, paraUsuarioId: 3 }),
        ).rejects.toBeInstanceOf(ConflictException);
      });
    });

    describe('getSubstitutos', () => {
      const membro = (
        id: number,
        nome: string,
        instrumentos: string[],
        perfil = 'Musico',
      ) => ({
        usuarioId: id,
        perfil,
        usuario: { id, nome, avatar: null, funcao: '', instrumentos, perfil },
      });

      it('sugere quem toca o mesmo instrumento, disponíveis e menos escalados primeiro', async () => {
        prisma.escalacaoMusico.findUnique.mockResolvedValue({
          musicasEscaladas: [{ instrumento: 'Violão' }],
        });
        prisma.escalacaoMusico.findMany.mockResolvedValue([{ usuarioId: 2 }]);
        prisma.membroIgreja.findMany.mockResolvedValue([
          membro(2, 'Bruno', ['Violão']),
          membro(3, 'Carla', ['Violão']),
          membro(4, 'Davi', ['Violão']),
          membro(5, 'Elisa', ['Violão']),
          membro(6, 'Fábio', ['Bateria']),
          membro(7, 'Gil', ['Violão'], 'Sonoplasta'),
        ]);
        disponibilidade.getDisponibilidade.mockResolvedValue([
          { usuarioId: 3, status: 'disponivel', motivo: null, detalhe: null, escalasNoPeriodo: 4, ultimaEscala: '2026-11-29' },
          { usuarioId: 4, status: 'indisponivel', motivo: 'Viagem', detalhe: '05/12 a 08/12', escalasNoPeriodo: 0, ultimaEscala: null },
          { usuarioId: 5, status: 'disponivel', motivo: null, detalhe: null, escalasNoPeriodo: 1, ultimaEscala: '2026-10-04' },
        ]);

        const candidatos = await service.getSubstitutos(gestor, 20, 2);

        expect(candidatos.map((c) => c.usuarioId)).toEqual([5, 3, 4]);
        expect(candidatos[2]).toMatchObject({ status: 'indisponivel', motivo: 'Viagem' });
        expect(disponibilidade.getDisponibilidade).toHaveBeenCalledWith(5, '2026-12-06', {
          excluirRepertorioId: 20,
        });
      });

      it('casa o vocal com Voz, Vocais e Cantor', async () => {
        prisma.escalacaoMusico.findUnique.mockResolvedValue({
          musicasEscaladas: [{ instrumento: 'Cantor' }],
        });
        prisma.escalacaoMusico.findMany.mockResolvedValue([]);
        prisma.membroIgreja.findMany.mockResolvedValue([
          membro(3, 'Carla', ['Voz']),
          membro(4, 'Davi', ['Violão'], 'Cantor'),
          membro(5, 'Elisa', ['Teclado']),
        ]);
        disponibilidade.getDisponibilidade.mockResolvedValue([]);

        const candidatos = await service.getSubstitutos(gestor, 20, 2);

        expect(candidatos.map((c) => c.usuarioId).sort()).toEqual([3, 4]);
      });
    });

    describe('lembrar', () => {
      it('reenvia o pedido a todos os pendentes e conta só os que foram avisados', async () => {
        prisma.escalacaoMusico.findMany.mockResolvedValue([
          { usuarioId: 2 },
          { usuarioId: 3 },
        ]);
        notificacoes.notificarLembretePresenca
          .mockResolvedValueOnce({ id: 1 })
          .mockResolvedValueOnce(null);

        await expect(service.lembrar(gestor, 20)).resolves.toEqual({
          enviados: 1,
          pendentes: 2,
        });
      });

      it('recusa lembrar quem já respondeu ou escalas sem pedido de presença', async () => {
        prisma.escalacaoMusico.findMany.mockResolvedValue([]);
        await expect(service.lembrar(gestor, 20, 2)).rejects.toBeInstanceOf(
          BadRequestException,
        );

        prisma.repertorio.findUnique.mockResolvedValue({
          ...repertorio,
          pedirConfirmacao: false,
        });
        await expect(service.lembrar(gestor, 20)).rejects.toBeInstanceOf(
          BadRequestException,
        );
      });
    });
  });
});
