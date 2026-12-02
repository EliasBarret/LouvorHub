import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PerfilMembro } from '@prisma/client';
import request from 'supertest';
import { App } from 'supertest/types';
import { PrismaModule } from '../prisma/prisma.module';
import { PrismaService } from '../prisma/prisma.service';
import { IndisponibilidadesModule } from './indisponibilidades.module';

describe('GET /api/usuarios/:usuarioId/indisponibilidades', () => {
  const findMany = jest.fn();
  let app: INestApplication<App>;
  let perfil: PerfilMembro;

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({
      imports: [PrismaModule, IndisponibilidadesModule],
    })
      .overrideProvider(PrismaService)
      .useValue({ indisponibilidadeMusico: { findMany } })
      .compile();
    app = modulo.createNestApplication();
    app.useGlobalGuards({
      canActivate(contexto) {
        const requisicao = contexto.switchToHttp().getRequest<{
          user: { id: number; perfil: PerfilMembro };
        }>();
        requisicao.user = { id: 1, perfil };
        return true;
      },
    });
    await app.init();
  });

  afterAll(() => app.close());
  beforeEach(() => findMany.mockReset());

  it('entrega ao ADM o histórico do usuário selecionado, sem limite de data', async () => {
    perfil = PerfilMembro.ADM;
    const criadoEm = '2024-01-01T10:00:00.000Z';
    findMany.mockResolvedValue([
      {
        id: 8,
        dataInicio: new Date('2024-02-01T00:00:00Z'),
        dataFim: new Date('2024-02-03T00:00:00Z'),
        motivo: 'Viagem',
        criadoEm: new Date(criadoEm),
      },
    ]);

    await request(app.getHttpServer())
      .get('/api/usuarios/7/indisponibilidades')
      .expect(200, [
        {
          id: 8,
          dataInicio: '2024-02-01',
          dataFim: '2024-02-03',
          motivo: 'Viagem',
          criadoEm,
        },
      ]);
    expect(findMany).toHaveBeenCalledWith({
      where: { usuarioId: 7 },
      orderBy: { dataInicio: 'asc' },
    });
  });

  it('não permite a consulta por outro perfil, mesmo de liderança', async () => {
    perfil = PerfilMembro.Pastor;
    await request(app.getHttpServer())
      .get('/api/usuarios/7/indisponibilidades')
      .expect(403);
    expect(findMany).not.toHaveBeenCalled();
  });
});
