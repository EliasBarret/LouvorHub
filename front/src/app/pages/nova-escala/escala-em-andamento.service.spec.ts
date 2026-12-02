import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { EscalaEmAndamentoService } from './escala-em-andamento.service';
import { rascunhoVazio } from './nova-escala.dominio';
import { MusicaDoRascunho, RascunhoEscala } from './nova-escala.models';

describe('EscalaEmAndamentoService', () => {
  let usuario = { id: 7 };
  let servico: EscalaEmAndamentoService;

  const escala = (extra: Partial<RascunhoEscala> = {}): RascunhoEscala => ({
    ...rascunhoVazio(),
    igrejaId: 5,
    tipoCultoNome: 'Culto da Manhã',
    dataCulto: '2026-12-06',
    ...extra,
  });
  const gloria: MusicaDoRascunho = { musicaId: 1, titulo: 'Glória', artista: 'Ana', momento: 'Adorações', tom: 'G', tomPadrao: 'G' };

  beforeEach(() => {
    sessionStorage.clear();
    usuario = { id: 7 };
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: { getUsuarioLogado: () => usuario } }],
    });
    servico = TestBed.inject(EscalaEmAndamentoService);
  });

  afterEach(() => {
    jasmine.clock().uninstall();
    sessionStorage.clear();
  });

  it('separa cada música uma vez e só entrega a escala ao assistente dela', () => {
    servico.guardar(escala({ repertorioId: 30, musicas: [gloria] }), 'Culto da Manhã · Dom 06/12', '/repertorios/30');

    expect(servico.incluirMusica(1)?.musicaIds).toEqual([]);
    servico.incluirMusica(2);
    expect(servico.incluirMusica(2)?.musicaIds).toEqual([2]);

    expect(servico.retomar(null)).toBeNull();
    const retomada = servico.retomar(30);
    expect(retomada).toEqual(jasmine.objectContaining({ returnUrl: '/repertorios/30', musicaIds: [2] }));
    expect(retomada?.rascunho.musicas).toEqual([gloria]);

    const router = TestBed.inject(Router);
    spyOn(router, 'navigate');
    servico.voltar(retomada!);
    expect(router.navigate).toHaveBeenCalledWith(['/repertorios', 30, 'editar']);
  });

  it('não vale para outro usuário da mesma aba nem depois de 3 horas', () => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date(2026, 11, 2, 18, 0));
    servico.guardar(escala(), 'Culto da Manhã · Dom 06/12', '/repertorios');

    usuario = { id: 8 };
    expect(servico.ler()).toBeNull();

    usuario = { id: 7 };
    jasmine.clock().tick(3 * 60 * 60 * 1000 - 1);
    expect(servico.ler()?.rotulo).toBe('Culto da Manhã · Dom 06/12');
    jasmine.clock().tick(1);
    expect(servico.ler()).toBeNull();
    expect(sessionStorage.length).toBe(0);
  });
});
