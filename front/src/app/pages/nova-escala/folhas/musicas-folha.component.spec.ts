import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { throwError } from 'rxjs';
import { UsoMusica } from '../../../models';
import { botao, musicaDe, prepararStore, resposta } from '../etapas/store-de-teste';
import { NovaEscalaStore } from '../nova-escala.store';
import { MusicasFolhaComponent } from './musicas-folha.component';

describe('MusicasFolhaComponent', () => {
  const catalogo = [
    musicaDe(1, { titulo: 'Gloria', artista: 'Ana', tipos: ['Adoracao'] }),
    musicaDe(2, { titulo: 'Bondade', artista: 'Bia' }),
    musicaDe(3, { titulo: 'Aleluia', artista: 'Caio', tipos: ['Abertura', 'Adoracao'] }),
  ];
  const uso: UsoMusica[] = [
    { musicaId: 1, ultimaVez: '2026-10-25', proximaVez: null, vezesNoPeriodo: 1 },
    { musicaId: 3, ultimaVez: '2026-11-29', proximaVez: null, vezesNoPeriodo: 4 },
  ];

  let store: NovaEscalaStore;
  let fixture: ComponentFixture<MusicasFolhaComponent>;
  let buscarMusicas: jasmine.Spy;

  const raiz = (): HTMLElement => fixture.nativeElement;
  const tocar = (texto: string): void => {
    botao(raiz(), texto).click();
    fixture.detectChanges();
  };
  const digitar = (texto: string): void => {
    const campo = raiz().querySelector<HTMLInputElement>('input[type="search"]') as HTMLInputElement;
    campo.value = texto;
    campo.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const titulos = (): string[] =>
    Array.from(raiz().querySelectorAll('.ne-lista .ne-linha b')).map((el) => el.textContent?.trim() ?? '');

  function montar(): void {
    localStorage.clear();
    const preparado = prepararStore({ musicas: catalogo, uso });
    store = preparado.store;
    buscarMusicas = preparado.musicaService.buscarMusicas;
    store.abrirFolha({ tipo: 'musicas' });
    fixture = TestBed.createComponent(MusicasFolhaComponent);
    fixture.detectChanges();
  }

  afterEach(() => localStorage.clear());

  it('abre nas sugestões e troca para as músicas recentes e para todas', () => {
    montar();
    expect(buscarMusicas).toHaveBeenCalledOnceWith('');
    expect(titulos()).toEqual(['Gloria', 'Bondade']);

    tocar('Recentes');
    expect(titulos()).toEqual(['Aleluia']);
    expect(raiz().textContent).toContain('tocada há 1 semana');
    expect(botao(raiz(), 'Recentes').getAttribute('aria-selected')).toBe('true');

    tocar('Todas');
    expect(titulos()).toEqual(['Aleluia', 'Bondade', 'Gloria']);
    expect(raiz().textContent).toContain('Adoração');
  });

  it('só busca depois de uma pausa na digitação e esconde as abas durante a busca', fakeAsync(() => {
    montar();
    buscarMusicas.and.returnValue(resposta([catalogo[0]]));

    digitar('glo');
    tick(299);
    expect(buscarMusicas).toHaveBeenCalledTimes(1);

    tick(1);
    fixture.detectChanges();
    expect(buscarMusicas).toHaveBeenCalledTimes(2);
    expect(buscarMusicas).toHaveBeenCalledWith('glo');
    expect(titulos()).toEqual(['Gloria']);
    expect(raiz().querySelector('[role="tablist"]')).toBeNull();

    buscarMusicas.and.returnValue(resposta([]));
    digitar('xyz');
    tick(300);
    fixture.detectChanges();
    expect(raiz().textContent).toContain('Nenhuma música encontrada para “xyz”.');

    buscarMusicas.and.returnValue(resposta(catalogo));
    digitar('');
    tick(300);
    fixture.detectChanges();
    expect(raiz().querySelector('[role="tablist"]')).not.toBeNull();
  }));

  it('tocar na música a adiciona ou remove e o rodapé conta as escolhidas', () => {
    montar();
    expect(raiz().textContent).toContain('Concluir (0)');

    tocar('Gloria');
    expect(store.rascunho().musicas.map((m) => m.musicaId)).toEqual([1]);
    expect(botao(raiz(), 'Gloria').getAttribute('aria-pressed')).toBe('true');
    expect(raiz().textContent).toContain('Concluir (1)');

    tocar('Gloria');
    expect(store.rascunho().musicas).toEqual([]);
    expect(raiz().textContent).toContain('Concluir (0)');

    tocar('Concluir');
    expect(store.folha()).toBeNull();
  });

  it('“Nova música” e a busca sem resultado pedem o cadastro na biblioteca, levando o que foi buscado', fakeAsync(() => {
    montar();
    const pedidos: string[] = [];
    fixture.componentInstance.cadastrarNova.subscribe((termo) => pedidos.push(termo));

    tocar('Nova música');
    buscarMusicas.and.returnValue(resposta([]));
    digitar('  Ousado amor ');
    tick(300);
    fixture.detectChanges();
    tocar('Cadastrar na biblioteca');

    expect(pedidos).toEqual(['', 'Ousado amor']);
  }));

  it('avisa quando a lista não carrega e tenta de novo', fakeAsync(() => {
    montar();
    buscarMusicas.and.returnValue(throwError(() => new Error('falhou')));
    digitar('x');
    tick(300);
    fixture.detectChanges();
    expect(raiz().textContent).toContain('Não foi possível carregar as músicas.');

    buscarMusicas.and.returnValue(resposta(catalogo));
    tocar('Tentar novamente');
    expect(raiz().textContent).not.toContain('Não foi possível carregar');
    expect(titulos()).toEqual(['Aleluia', 'Bondade', 'Gloria']);
  }));
});
