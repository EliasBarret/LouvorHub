import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { throwError } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { IgrejaService } from '../../services/igreja.service';
import { IndisponibilidadeService } from '../../services/indisponibilidade.service';
import { MusicaService } from '../../services/musica.service';
import { RepertorioService } from '../../services/repertorio.service';
import { TiposCultoService } from '../../services/tipos-culto.service';
import { CULTO, DATA_DA_ESCALA, botao, musicaDe, resposta } from './etapas/store-de-teste';
import { EscalaEmAndamentoService } from './escala-em-andamento.service';
import { NovaEscalaComponent } from './nova-escala.component';
import { novaMusicaDoRascunho, rascunhoVazio } from './nova-escala.dominio';

describe('NovaEscalaComponent: ida e volta da biblioteca', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { getUsuarioLogado: () => ({ id: 7, perfil: 'Ministro' }) } },
        {
          provide: IgrejaService,
          useValue: { getIgrejasByUsuarioId: () => resposta([{ id: 5, nome: 'Sede' }]), getMembros: () => resposta([]) },
        },
        { provide: TiposCultoService, useValue: { getAll: () => resposta([CULTO]) } },
        { provide: RepertorioService, useValue: { getRepertorios: () => resposta({ conteudo: [] }) } },
        { provide: IndisponibilidadeService, useValue: { getDisponibilidade: () => resposta([]) } },
        {
          provide: MusicaService,
          useValue: {
            getInstrumentos: () => resposta([]),
            getUso: () => resposta([]),
            buscarMusicas: () => resposta([]),
            getMusicaById: (id: number) => resposta(musicaDe(id, { titulo: 'Ousado Amor' })),
          },
        },
      ],
    });
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  /** A escala do Culto da Manhã, com "Glória", guardada ao sair para a biblioteca; lá a música 2 foi separada. */
  const guardarEscala = (): EscalaEmAndamentoService => {
    const escalaEmAndamento = TestBed.inject(EscalaEmAndamentoService);
    const rascunho = {
      ...rascunhoVazio(),
      igrejaId: 5,
      tipoCultoId: CULTO.id,
      tipoCultoNome: CULTO.nome,
      dataCulto: DATA_DA_ESCALA,
      musicas: [novaMusicaDoRascunho(musicaDe(1, { titulo: 'Glória' }), [])],
    };
    escalaEmAndamento.guardar(rascunho, 'Culto da Manhã · Dom 06/12', '/repertorios/gerar-mes');
    escalaEmAndamento.incluirMusica(2);
    return escalaEmAndamento;
  };

  it('volta para a etapa Músicas com a música nova e guarda tudo de novo na próxima ida', () => {
    const escalaEmAndamento = guardarEscala();

    const fixture = TestBed.createComponent(NovaEscalaComponent);
    fixture.detectChanges();
    const tela = (): string => (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';

    expect(escalaEmAndamento.ler()).toBeNull();
    expect(tela()).toContain('Ousado Amor entrou na escala.');
    expect(tela()).not.toContain('Rascunho recuperado');
    expect(Array.from(fixture.nativeElement.querySelectorAll('.musica b')).map((b) => (b as HTMLElement).textContent)).toEqual([
      'Glória',
      'Ousado Amor',
    ]);

    const router = TestBed.inject(Router);
    spyOn(router, 'navigate');
    botao(fixture.nativeElement, 'Adicionar músicas').click();
    fixture.detectChanges();
    botao(fixture.nativeElement, 'Nova música').click();

    expect(router.navigate).toHaveBeenCalledOnceWith(['/musicas/adicionar'], {});
    const guardada = escalaEmAndamento.ler();
    expect(guardada?.rascunho.musicas.map((m) => m.musicaId)).toEqual([1, 2]);
    expect(guardada?.returnUrl).toBe('/repertorios/gerar-mes');
    expect(guardada?.rotulo).toBe('Culto da Manhã · Dom 06/12');
  });

  it('se a escala não carregar na volta, continua guardada para tentar de novo', () => {
    TestBed.overrideProvider(IgrejaService, {
      useValue: { getIgrejasByUsuarioId: () => throwError(() => new Error('sem rede')), getMembros: () => resposta([]) },
    });
    const escalaEmAndamento = guardarEscala();

    const fixture = TestBed.createComponent(NovaEscalaComponent);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Não foi possível carregar os dados.');
    expect(escalaEmAndamento.ler()?.musicaIds).toEqual([2]);
  });
});
