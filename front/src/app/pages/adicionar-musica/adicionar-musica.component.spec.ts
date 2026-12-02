import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { FaixaExterna, ResultadoCatalogo } from '../../models';
import { AuthService } from '../../services/auth.service';
import { CatalogoService } from '../../services/catalogo.service';
import { musicaDe, resposta } from '../nova-escala/etapas/store-de-teste';
import { EscalaEmAndamento, EscalaEmAndamentoService } from '../nova-escala/escala-em-andamento.service';
import { rascunhoVazio } from '../nova-escala/nova-escala.dominio';
import { AdicionarMusicaComponent } from './adicionar-musica.component';

describe('AdicionarMusicaComponent aberto a partir de uma escala', () => {
  it('busca o que não foi achado e separa para a escala as músicas que já estão na biblioteca', fakeAsync(() => {
    const escala: EscalaEmAndamento = {
      rascunho: { ...rascunhoVazio(), repertorioId: 30 },
      rotulo: 'Culto da Manhã · Dom 06/12',
      returnUrl: '/repertorios/30',
      musicaIds: [],
      guardadaEm: 0,
    };
    const faixa: FaixaExterna = {
      externoId: 'dz-6',
      titulo: 'Ousado Amor',
      tituloCompleto: 'Ousado Amor',
      versaoSugerida: null,
      artista: 'Isaías Saad',
      artistaId: 'a-1',
      album: '',
      capaUrl: null,
      capaGrandeUrl: null,
      duracaoSeg: 0,
      previewUrl: null,
      link: '',
      jaNaBiblioteca: true,
      musicaId: 6,
    };
    const resultado: ResultadoCatalogo = {
      biblioteca: [musicaDe(5, { titulo: 'Glória' })],
      externas: [faixa],
      ocultas: 0,
      fonte: 'deezer',
      indisponivel: false,
    };
    const catalogo = jasmine.createSpyObj<CatalogoService>('CatalogoService', ['buscar', 'sugestoes']);
    catalogo.sugestoes.and.returnValue(resposta([]));
    catalogo.buscar.and.returnValue(resposta(resultado));
    const escalaEmAndamento = jasmine.createSpyObj<EscalaEmAndamentoService>('EscalaEmAndamentoService', [
      'ler',
      'incluirMusica',
      'voltar',
    ]);
    escalaEmAndamento.ler.and.returnValue(escala);
    let atual = escala;
    escalaEmAndamento.incluirMusica.and.callFake((id: number) => (atual = { ...atual, musicaIds: [...atual.musicaIds, id] }));

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ q: 'glória' }) } } },
        { provide: AuthService, useValue: { getUsuarioLogado: () => ({ id: 7, perfil: 'Ministro' }) } },
        { provide: CatalogoService, useValue: catalogo },
        { provide: EscalaEmAndamentoService, useValue: escalaEmAndamento },
      ],
    });
    const router = TestBed.inject(Router);
    spyOn(router, 'navigate');
    const fixture = TestBed.createComponent(AdicionarMusicaComponent);
    const raiz: HTMLElement = fixture.nativeElement;
    const tela = (): string => raiz.textContent?.replace(/\s+/g, ' ') ?? '';
    const tocarNaLinha = (titulo: string): void => {
      Array.from(raiz.querySelectorAll<HTMLButtonElement>('.ne-lista button'))
        .find((b) => b.textContent?.includes(titulo))!
        .click();
      fixture.detectChanges();
    };
    fixture.detectChanges();
    tick(400);
    fixture.detectChanges();

    expect(catalogo.buscar).toHaveBeenCalledOnceWith('glória');
    expect(tela()).toContain('As músicas que você salvar aqui entram na escala.');

    tocarNaLinha('Glória');
    tocarNaLinha('Ousado Amor');

    expect(escalaEmAndamento.incluirMusica.calls.allArgs()).toEqual([[5], [6]]);
    expect(router.navigate).not.toHaveBeenCalled();
    expect(tela()).toContain('2 músicas vão entrar na escala.');
    expect(raiz.querySelectorAll('.ne-lista .ne-badge.ok').length).toBe(2);
    expect(tela()).not.toContain('Na biblioteca');

    (raiz.querySelector('button[aria-label="Voltar à escala"]') as HTMLButtonElement).click();
    expect(escalaEmAndamento.voltar).toHaveBeenCalledOnceWith(jasmine.objectContaining({ musicaIds: [5, 6] }));
  }));
});
