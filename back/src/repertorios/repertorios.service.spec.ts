import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PerfilMembro, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificacoesService } from '../notificacoes/notificacoes.service';
import { RepertoriosService } from './repertorios.service';

describe('RepertoriosService', () => {
  const prisma = {
    repertorio: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      deleteMany: jest.fn(),
    },
    $transaction: jest.fn(),
    usuario: { findMany: jest.fn() },
    membroIgreja: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
    escalacaoMusico: {
      createMany: jest.fn(),
      deleteMany: jest.fn(),
      updateMany: jest.fn(),
      upsert: jest.fn(),
    },
    musicaEscalada: {
      findFirst: jest.fn(),
      upsert: jest.fn(),
      deleteMany: jest.fn(),
      updateMany: jest.fn(),
    },
    confirmacaoMusica: { upsert: jest.fn() },
    aprovacaoRepertorio: { deleteMany: jest.fn() },
    repertorioMusica: {
      deleteMany: jest.fn(),
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    blocoRepertorio: { deleteMany: jest.fn(), create: jest.fn() },
  };
  const notificacoes = {
    getEscaladosPorRepertorio: jest.fn(),
    getEscaladosComPerfil: jest.fn(),
    notificarEscalacao: jest.fn(),
    notificarRemocaoEscalacao: jest.fn(),
    notificarAlteracaoRepertorio: jest.fn(),
    notificarAlteracaoAgenda: jest.fn(),
    notificarLembretePresenca: jest.fn(),
    getPastoresAdmsPorIgreja: jest.fn(),
    notificarRepertorioPendenteAprovacao: jest.fn(),
  };
  const service = new RepertoriosService(
    prisma as unknown as PrismaService,
    notificacoes as unknown as NotificacoesService,
  );

  const dataCulto = new Date('2026-12-06T00:00:00.000Z');
  // Antes: Ana (1) canta e Bruno (2) toca violão nas músicas 10 e 11; Davi (4) é sonoplasta.
  const escalacoesAntes = [
    {
      usuarioId: 1,
      usuario: { perfil: 'Cantor' },
      musicasEscaladas: [
        { musicaId: 10, instrumento: 'Cantor' },
        { musicaId: 11, instrumento: 'Cantor' },
      ],
    },
    {
      usuarioId: 2,
      usuario: { perfil: 'Musico' },
      musicasEscaladas: [
        { musicaId: 10, instrumento: 'Violão' },
        { musicaId: 11, instrumento: 'Violão' },
      ],
    },
    { usuarioId: 4, usuario: { perfil: 'Sonoplasta' }, musicasEscaladas: [] },
  ];
  const repertorioAntes = {
    id: 20,
    dataCulto,
    horario: '10:00',
    horarioFim: '12:00',
    localCulto: 'Templo',
    igrejaId: 5,
    pedirConfirmacao: true,
    musicas: [
      { musicaId: 10, tomOverride: null },
      { musicaId: 11, tomOverride: null },
    ],
    blocos: [],
    escalacoes: escalacoesAntes,
  };
  const equipe = (musicaId: number, extra: object = {}) => ({
    musicaId,
    cantores: [1],
    musicos: [{ usuarioId: 2, instrumento: 'Violão' }],
    ...extra,
  });
  const dtoBase = {
    nome: 'Culto da manhã',
    dataCulto: '2026-12-06',
    horario: '10:00',
    horarioFim: '12:00',
    localCulto: 'Templo',
    tipoCulto: 'Culto',
    igrejaId: 5,
    blocos: [{ nome: 'Adorações', musicas: [equipe(10), equipe(11)] }],
  };

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.$transaction.mockImplementation((arg: unknown) =>
      typeof arg === 'function'
        ? (arg as (tx: unknown) => unknown)(prisma)
        : Promise.all(arg as Promise<unknown>[]),
    );
    prisma.repertorio.create.mockResolvedValue({ id: 20 });
    prisma.repertorio.update.mockResolvedValue({ id: 20 });
    prisma.repertorio.findUnique.mockResolvedValue(repertorioAntes);
    prisma.repertorio.findMany.mockResolvedValue([]);
    prisma.repertorio.count.mockResolvedValue(0);
    prisma.usuario.findMany.mockResolvedValue([]);
    prisma.membroIgreja.findMany.mockResolvedValue([]);
    prisma.escalacaoMusico.createMany.mockResolvedValue({ count: 0 });
    prisma.escalacaoMusico.upsert.mockImplementation(
      ({ where }: { where: { repertorioId_usuarioId: { usuarioId: number } } }) =>
        Promise.resolve({ id: 100 + where.repertorioId_usuarioId.usuarioId }),
    );
    prisma.musicaEscalada.upsert.mockResolvedValue({ id: 500 });
    prisma.blocoRepertorio.create.mockResolvedValue({ id: 70 });
    notificacoes.getEscaladosComPerfil.mockResolvedValue([
      { usuarioId: 1, sonoplasta: false },
      { usuarioId: 2, sonoplasta: false },
      { usuarioId: 4, sonoplasta: true },
    ]);
    notificacoes.getEscaladosPorRepertorio.mockResolvedValue([]);
    notificacoes.getPastoresAdmsPorIgreja.mockResolvedValue([9]);
  });

  describe('exclusão de escala', () => {
    it.each([PerfilMembro.Musico, PerfilMembro.Cantor, PerfilMembro.Sonoplasta])(
      'nega a exclusão por %s antes de alterar o banco',
      async perfil => {
        await expect(service.remove(20, { id: 1, perfil })).rejects.toThrow(ForbiddenException);
        expect(prisma.repertorio.deleteMany).not.toHaveBeenCalled();
      },
    );

    it('permite ao administrador excluir a escala indicada independentemente de igreja', async () => {
      prisma.repertorio.deleteMany.mockResolvedValue({ count: 1 });
      await service.remove(20, { id: 1, perfil: 'ADM' });
      expect(prisma.repertorio.deleteMany).toHaveBeenCalledWith({ where: { id: 20 } });
    });

    it.each([PerfilMembro.Pastor, PerfilMembro.Ministro])(
      'limita a exclusão por %s às escalas acessíveis no momento da remoção',
      async perfil => {
        prisma.repertorio.deleteMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
        await service.remove(20, { id: 3, perfil });
        expect(prisma.repertorio.deleteMany).toHaveBeenCalledWith({
          where: { id: 20, OR: [{ igrejaId: null }, { igreja: { membros: { some: { usuarioId: 3 } } } }] },
        });
        await expect(service.remove(21, { id: 3, perfil })).rejects.toThrow(NotFoundException);
      },
    );
  });

  describe('sonoplastas', () => {
    it('inclui todos os sonoplastas ao criar um repertório', async () => {
      prisma.usuario.findMany.mockResolvedValue([{ id: 4 }, { id: 9 }]);

      await service.create(
        {
          nome: 'Culto de domingo',
          dataCulto: '2026-12-06',
          tipoCulto: 'Culto',
          igrejaId: 5,
        },
        1,
      );

      expect(prisma.escalacaoMusico.createMany).toHaveBeenCalledWith({
        data: [
          { repertorioId: 20, usuarioId: 4 },
          { repertorioId: 20, usuarioId: 9 },
        ],
        skipDuplicates: true,
      });
    });

    it('impede vincular sonoplasta manualmente a uma música', async () => {
      prisma.usuario.findMany.mockResolvedValue([{ id: 4 }]);

      await expect(
        service.create(
          {
            nome: 'Culto de domingo',
            dataCulto: '2026-12-06',
            tipoCulto: 'Culto',
            igrejaId: 5,
            musicas: [{ musicaId: 30, cantores: [4] }],
          },
          1,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(prisma.repertorio.create).not.toHaveBeenCalled();
    });

    it('reaplica a escalação automática ao editar um repertório', async () => {
      prisma.usuario.findMany.mockResolvedValue([{ id: 4 }]);

      await service.update(20, { ...dtoBase, blocos: [] });

      expect(prisma.escalacaoMusico.createMany).toHaveBeenCalledWith({
        data: [{ repertorioId: 20, usuarioId: 4 }],
        skipDuplicates: true,
      });
    });

    it('limita a listagem às igrejas vinculadas ao sonoplasta', async () => {
      prisma.membroIgreja.findMany.mockResolvedValue([{ igrejaId: 5 }]);

      await service.getAll(0, 50, { id: 4, perfil: 'Sonoplasta' });

      expect(prisma.repertorio.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { igrejaId: { in: [5] } },
        }),
      );
    });

    it('nunca devolve o motivo da recusa de presença nas listagens e no detalhe', async () => {
      prisma.repertorio.findUnique.mockResolvedValue({ id: 20, musicas: [], blocos: [], escalacoes: [] });

      await service.getAll(0, 50);
      await service.getById(20);

      const incluiSemMotivo = expect.objectContaining({
        include: expect.objectContaining({
          escalacoes: expect.objectContaining({ omit: { motivoRecusa: true } }),
        }),
      });
      expect(prisma.repertorio.findMany).toHaveBeenCalledWith(incluiSemMotivo);
      expect(prisma.repertorio.findUnique).toHaveBeenCalledWith(incluiSemMotivo);
    });

    it('não permite ao sonoplasta abrir repertórios de igrejas sem vínculo', async () => {
      prisma.membroIgreja.findMany.mockResolvedValue([{ igrejaId: 5 }]);
      prisma.repertorio.findFirst.mockResolvedValue(null);

      await expect(
        service.getByIdForUsuario(20, { id: 4, perfil: 'Sonoplasta' }),
      ).rejects.toThrow('Repertório não encontrado.');
      expect(prisma.repertorio.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { AND: [{ id: 20 }, { igrejaId: { in: [5] } }] } }),
      );
    });
  });

  describe('visibilidade de músicos, cantores e ministros', () => {
    const escalado = (usuarioId: number) => ({ escalacoes: { some: { usuarioId } } });

    it.each([PerfilMembro.Musico, PerfilMembro.Cantor])(
      '%s só lista os repertórios em que está escalado',
      async (perfil) => {
        await service.getAll(0, 50, { id: 12, perfil });

        expect(prisma.repertorio.findMany).toHaveBeenCalledWith(
          expect.objectContaining({ where: escalado(12) }),
        );
        expect(prisma.repertorio.count).toHaveBeenCalledWith({ where: escalado(12) });
      },
    );

    it('músico não abre um repertório em que não está escalado', async () => {
      prisma.repertorio.findFirst.mockResolvedValue(null);

      await expect(
        service.getByIdForUsuario(30, { id: 12, perfil: PerfilMembro.Musico }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.repertorio.findUnique).not.toHaveBeenCalled();
    });

    it('ministro vê os das suas igrejas, os que criou e aqueles em que foi escalado', async () => {
      prisma.membroIgreja.findMany.mockResolvedValue([{ igrejaId: 3 }]);

      await service.getAll(0, 50, { id: 8, perfil: PerfilMembro.Ministro });

      expect(prisma.repertorio.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { OR: [{ igrejaId: { in: [3] } }, { criadorId: 8 }, escalado(8)] },
        }),
      );
    });
  });

  describe('pastor', () => {
    const pastor = { id: 9, perfil: PerfilMembro.Pastor };

    it('vê todos os repertórios pendentes de aprovação, mesmo sem estar escalado ou vinculado', async () => {
      prisma.repertorio.findMany.mockResolvedValue([]);

      await service.getPendentes(pastor);

      expect(prisma.membroIgreja.findMany).not.toHaveBeenCalled();
      expect(prisma.repertorio.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { status: 'aguardando_aprovacao' } }),
      );
    });

    it('lista e abre qualquer repertório', async () => {
      prisma.repertorio.findUnique.mockResolvedValue({ id: 30, igrejaId: 7, musicas: [], blocos: [], escalacoes: [] });

      await service.getAll(0, 50, pastor);
      await service.getByIdForUsuario(30, pastor);

      expect(prisma.repertorio.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: {} }));
      expect(prisma.membroIgreja.findUnique).not.toHaveBeenCalled();
    });
  });

  describe('paleta e confirmação de presença', () => {
    it('grava a paleta normalizada e pede confirmação por padrão ao criar', async () => {
      await service.create(
        {
          nome: 'Culto',
          dataCulto: '2026-12-06',
          tipoCulto: 'Culto',
          paletaCores: [
            { descricao: ' Camisa ', cores: ['#ffffff', '#FFFFFF', '#1f3a5f'] },
            { descricao: '', cores: [] },
          ],
        },
        1,
      );

      expect(prisma.repertorio.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            paletaCores: [{ descricao: 'Camisa', cores: ['#FFFFFF', '#1F3A5F'] }],
            pedirConfirmacao: true,
          }),
        }),
      );
    });

    it('grava o nome das cores personalizadas só para cores da vestimenta', async () => {
      await service.create(
        {
          nome: 'Culto',
          dataCulto: '2026-12-06',
          tipoCulto: 'Culto',
          paletaCores: [
            {
              descricao: 'Camisa',
              cores: ['#f5f0dc'],
              nomes: { '#f5f0dc': ' Bege ', '#000000': 'preto', '#ABCDEF': '' },
            },
          ],
        },
        1,
      );

      expect(prisma.repertorio.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            paletaCores: [{ descricao: 'Camisa', cores: ['#F5F0DC'], nomes: { '#F5F0DC': 'Bege' } }],
          }),
        }),
      );
    });

    it('ao editar, omitir a paleta preserva a atual e [] remove', async () => {
      await service.update(20, dtoBase);
      const semPaleta = prisma.repertorio.update.mock.calls[0][0].data;
      expect(semPaleta).not.toHaveProperty('paletaCores');
      expect(semPaleta).not.toHaveProperty('pedirConfirmacao');

      prisma.repertorio.update.mockClear();
      await service.update(20, { ...dtoBase, paletaCores: [], pedirConfirmacao: false });
      expect(prisma.repertorio.update.mock.calls[0][0].data).toMatchObject({
        paletaCores: Prisma.DbNull,
        pedirConfirmacao: false,
      });
    });
  });

  describe('edição incremental', () => {
    it('não apaga a equipe: nada muda, nada é recriado e ninguém é avisado', async () => {
      await service.update(20, dtoBase);

      expect(prisma.escalacaoMusico.deleteMany).not.toHaveBeenCalledWith({
        where: { repertorioId: 20 },
      });
      expect(prisma.musicaEscalada.deleteMany).not.toHaveBeenCalled();
      expect(prisma.musicaEscalada.upsert).not.toHaveBeenCalled();
      expect(prisma.musicaEscalada.updateMany).not.toHaveBeenCalled();
      expect(notificacoes.notificarEscalacao).not.toHaveBeenCalled();
      expect(notificacoes.notificarRemocaoEscalacao).not.toHaveBeenCalled();
      expect(notificacoes.notificarAlteracaoAgenda).not.toHaveBeenCalled();
      expect(notificacoes.notificarAlteracaoRepertorio).not.toHaveBeenCalled();
    });

    it('volta para aguardando aprovação e avisa os pastores', async () => {
      await service.update(20, dtoBase);

      expect(prisma.aprovacaoRepertorio.deleteMany).toHaveBeenCalledWith({
        where: { repertorioId: 20 },
      });
      expect(prisma.repertorio.update.mock.calls[0][0].data.status).toBe(
        'aguardando_aprovacao',
      );
      expect(notificacoes.notificarRepertorioPendenteAprovacao).toHaveBeenCalledWith(
        [9],
        20,
        'Culto da manhã',
      );
    });

    it('cria só o que é novo e avisa apenas quem foi afetado', async () => {
      await service.update(20, {
        ...dtoBase,
        blocos: [
          {
            nome: 'Adorações',
            musicas: [
              equipe(10),
              equipe(11),
              { musicaId: 12, cantores: [1] },
            ],
          },
        ],
      });

      expect(prisma.musicaEscalada.upsert).toHaveBeenCalledTimes(1);
      expect(prisma.musicaEscalada.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: { escalacaoId: 101, musicaId: 12, instrumento: 'Cantor' },
        }),
      );
      expect(notificacoes.notificarAlteracaoRepertorio).toHaveBeenCalledWith(
        [1],
        20,
        'Culto da manhã',
        expect.any(String),
      );
      expect(notificacoes.notificarEscalacao).not.toHaveBeenCalled();
    });

    it('troca o instrumento sem perder a confirmação da música', async () => {
      await service.update(20, {
        ...dtoBase,
        blocos: [
          {
            nome: 'Adorações',
            musicas: [
              equipe(10),
              equipe(11, { musicos: [{ usuarioId: 2, instrumento: 'Guitarra' }] }),
            ],
          },
        ],
      });

      expect(prisma.musicaEscalada.updateMany).toHaveBeenCalledWith({
        where: { musicaId: 11, escalacao: { repertorioId: 20, usuarioId: 2 } },
        data: { instrumento: 'Guitarra' },
      });
      expect(prisma.musicaEscalada.upsert).not.toHaveBeenCalled();
      expect(notificacoes.notificarAlteracaoRepertorio).toHaveBeenCalledWith(
        [2],
        20,
        'Culto da manhã',
        expect.any(String),
      );
    });

    it('remove quem saiu da equipe e avisa só essa pessoa', async () => {
      await service.update(20, {
        ...dtoBase,
        blocos: [
          {
            nome: 'Adorações',
            musicas: [
              { musicaId: 10, cantores: [1] },
              { musicaId: 11, cantores: [1] },
            ],
          },
        ],
      });

      expect(prisma.musicaEscalada.deleteMany).toHaveBeenCalledWith({
        where: {
          escalacao: { repertorioId: 20 },
          OR: [
            { musicaId: 10, escalacao: { usuarioId: 2 } },
            { musicaId: 11, escalacao: { usuarioId: 2 } },
          ],
        },
      });
      expect(prisma.escalacaoMusico.deleteMany).toHaveBeenCalledWith({
        where: { repertorioId: 20, usuarioId: { in: [2] } },
      });
      expect(notificacoes.notificarRemocaoEscalacao).toHaveBeenCalledTimes(1);
      expect(notificacoes.notificarRemocaoEscalacao).toHaveBeenCalledWith(
        2,
        20,
        'Culto da manhã',
        dataCulto,
      );
    });

    it('escala e notifica quem entrou, mesmo que já tenha sido avisado antes', async () => {
      notificacoes.getEscaladosComPerfil.mockResolvedValue([
        { usuarioId: 1, sonoplasta: false },
        { usuarioId: 2, sonoplasta: false },
        { usuarioId: 3, sonoplasta: false },
        { usuarioId: 4, sonoplasta: true },
      ]);

      await service.update(20, {
        ...dtoBase,
        blocos: [
          {
            nome: 'Adorações',
            musicas: [
              equipe(10, {
                musicos: [
                  { usuarioId: 2, instrumento: 'Violão' },
                  { usuarioId: 3, instrumento: 'Teclado' },
                ],
              }),
              equipe(11),
            ],
          },
        ],
      });

      expect(notificacoes.notificarEscalacao).toHaveBeenCalledTimes(1);
      expect(notificacoes.notificarEscalacao).toHaveBeenCalledWith(
        3,
        20,
        'Culto da manhã',
        dataCulto,
        { pedirConfirmacao: true, sonoplasta: false, forcar: true },
      );
    });

    it('avisa todos quando data ou horário mudam, pedindo nova confirmação', async () => {
      await service.update(20, { ...dtoBase, horario: '18:00' });

      expect(notificacoes.notificarAlteracaoAgenda).toHaveBeenCalledWith(
        [1, 2, 4],
        20,
        'Culto da manhã',
        dataCulto,
        '18:00',
        true,
      );
      expect(notificacoes.notificarAlteracaoRepertorio).not.toHaveBeenCalled();
      expect(prisma.escalacaoMusico.updateMany).toHaveBeenCalledWith({
        where: { repertorioId: 20, usuario: { perfil: { not: 'Sonoplasta' } } },
        data: { statusPresenca: 'pendente', motivoRecusa: null, respondidoEm: null },
      });
    });

    it('mudar só o local avisa todos, mas mantém as presenças já respondidas', async () => {
      await service.update(20, { ...dtoBase, localCulto: 'Salão' });

      expect(notificacoes.notificarAlteracaoAgenda).toHaveBeenCalledWith(
        [1, 2, 4],
        20,
        'Culto da manhã',
        dataCulto,
        '10:00',
        false,
      );
      expect(prisma.escalacaoMusico.updateMany).not.toHaveBeenCalled();
    });

    it('não mexe nas presenças quando a escala não pede confirmação', async () => {
      prisma.repertorio.findUnique.mockResolvedValue({
        ...repertorioAntes,
        pedirConfirmacao: false,
      });

      await service.update(20, { ...dtoBase, horario: '18:00' });

      expect(prisma.escalacaoMusico.updateMany).not.toHaveBeenCalled();
      expect(notificacoes.notificarAlteracaoAgenda).toHaveBeenCalledWith(
        [1, 2, 4],
        20,
        'Culto da manhã',
        dataCulto,
        '18:00',
        false,
      );
    });

    it('ao ligar a confirmação numa escala antiga, zera as respostas e cobra a presença', async () => {
      prisma.repertorio.findUnique.mockResolvedValue({
        ...repertorioAntes,
        pedirConfirmacao: false,
      });

      await service.update(20, { ...dtoBase, pedirConfirmacao: true });

      expect(prisma.escalacaoMusico.updateMany).toHaveBeenCalledTimes(1);
      const cobrados = notificacoes.notificarLembretePresenca.mock.calls.map(
        (chamada) => chamada[0],
      );
      expect(cobrados).toEqual([1, 2]);
    });

    it('mudar o tom avisa quem toca a música e os sonoplastas', async () => {
      await service.update(20, {
        ...dtoBase,
        blocos: [
          {
            nome: 'Adorações',
            musicas: [equipe(10, { tomOverride: 'G' }), equipe(11)],
          },
        ],
      });

      expect(notificacoes.notificarAlteracaoRepertorio).toHaveBeenCalledWith(
        [1, 2],
        20,
        'Culto da manhã',
        expect.any(String),
      );
      expect(notificacoes.notificarAlteracaoRepertorio).toHaveBeenCalledWith(
        [4],
        20,
        'Culto da manhã',
        expect.any(String),
      );
    });

    it('falha sem alterar nada quando o repertório não existe', async () => {
      prisma.repertorio.findUnique.mockResolvedValue(null);

      await expect(service.update(99, dtoBase)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
  });

  describe('condução', () => {
    const conducaoGravada = () =>
      prisma.repertorioMusica.create.mock.calls.map(([arg]) => [arg.data.musicaId, arg.data.conducaoId]);

    it('grava quem conduz cada música ao criar', async () => {
      await service.create(
        { ...dtoBase, blocos: [{ nome: 'Adorações', musicas: [equipe(10, { conducaoId: 1 }), equipe(11)] }] },
        3,
      );

      expect(conducaoGravada()).toEqual([
        [10, 1],
        [11, null],
      ]);
    });

    it('recusa conduzir uma música em que a pessoa não está escalada', async () => {
      await expect(
        service.create({ ...dtoBase, blocos: [{ nome: 'Adorações', musicas: [equipe(10, { conducaoId: 7 })] }] }, 3),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.repertorio.create).not.toHaveBeenCalled();
    });

    it('ao editar, omitir mantém a condução e avisa só quem passou a conduzir', async () => {
      prisma.repertorio.findUnique.mockResolvedValue({
        ...repertorioAntes,
        musicas: [
          { musicaId: 10, tomOverride: null, conducaoId: 1 },
          { musicaId: 11, tomOverride: null, conducaoId: null },
        ],
      });

      await service.update(20, {
        ...dtoBase,
        blocos: [{ nome: 'Adorações', musicas: [equipe(10), equipe(11, { conducaoId: 2 })] }],
      });

      expect(conducaoGravada()).toEqual([
        [10, 1],
        [11, 2],
      ]);
      expect(notificacoes.notificarAlteracaoRepertorio).toHaveBeenCalledWith(
        [2],
        20,
        'Culto da manhã',
        expect.any(String),
      );
    });

    it('ajuste rápido grava a condução sem voltar a escala para aprovação', async () => {
      prisma.repertorioMusica.findUnique.mockResolvedValue({
        conducaoId: null,
        musica: { titulo: 'Acende Outra Vez' },
        repertorio: { nome: 'Culto da manhã' },
      });
      prisma.musicaEscalada.findFirst.mockResolvedValue({ id: 500 });

      await service.definirConducao(20, 10, 1);

      expect(prisma.repertorioMusica.update).toHaveBeenCalledWith({
        where: { repertorioId_musicaId: { repertorioId: 20, musicaId: 10 } },
        data: { conducaoId: 1 },
      });
      expect(prisma.aprovacaoRepertorio.deleteMany).not.toHaveBeenCalled();
      expect(notificacoes.notificarAlteracaoRepertorio).toHaveBeenCalledWith(
        [1],
        20,
        'Culto da manhã',
        'Você vai conduzir “Acende Outra Vez”.',
      );
    });

    it('ajuste rápido recusa quem não está escalado na música', async () => {
      prisma.repertorioMusica.findUnique.mockResolvedValue({
        conducaoId: null,
        musica: { titulo: 'X' },
        repertorio: { nome: 'Y' },
      });
      prisma.musicaEscalada.findFirst.mockResolvedValue(null);

      await expect(service.definirConducao(20, 10, 7)).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.repertorioMusica.update).not.toHaveBeenCalled();
    });

    it('ajuste rápido sem pessoa tira a condução sem avisar ninguém', async () => {
      prisma.repertorioMusica.findUnique.mockResolvedValue({
        conducaoId: 1,
        musica: { titulo: 'X' },
        repertorio: { nome: 'Y' },
      });

      await service.definirConducao(20, 10, null);

      expect(prisma.musicaEscalada.findFirst).not.toHaveBeenCalled();
      expect(prisma.repertorioMusica.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { conducaoId: null } }),
      );
      expect(notificacoes.notificarAlteracaoRepertorio).not.toHaveBeenCalled();
    });
  });
});
