import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Subject, throwError } from 'rxjs';
import { ApiResponse, Musica, UsoMusica } from '../../../models';
import { MusicaService } from '../../../services/musica.service';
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
  let criarMusica: jasmine.Spy<MusicaService['createMusica']>;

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
    criarMusica = preparado.musicaService.createMusica;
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

  it('cadastra a música não encontrada e acrescenta o id salvo ao fim da escala', fakeAsync(() => {
    montar();
    tocar('Gloria');
    buscarMusicas.and.returnValue(resposta([]));
    digitar('  Novo canto  ');
    tick(300);
    fixture.detectChanges();
    expect(raiz().textContent).toContain('Nenhuma música encontrada');
    tocar('Cadastrar música');

    expect(raiz().querySelector('dialog:modal')).not.toBeNull();
    const [titulo, artista] = raiz().querySelectorAll<HTMLInputElement>('dialog input');
    expect(titulo.value).toBe('Novo canto');
    titulo.value = 'Novo cântico';
    artista.value = '  Coral  ';
    const pedido = new Subject<ApiResponse<Musica>>();
    criarMusica.and.returnValue(pedido);
    tocar('Salvar e adicionar');
    expect(botao(raiz(), 'Salvando').disabled).toBeTrue();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(store.folha()?.tipo).toBe('musicas');
    expect(criarMusica).toHaveBeenCalledOnceWith({ titulo: 'Novo cântico', artista: 'Coral', observacoes: '' });
    expect(store.rascunho().musicas.map(m => m.musicaId)).toEqual([1]);

    const criada = musicaDe(42, { titulo: 'Novo cântico', artista: 'Coral' });
    pedido.next({ data: criada, sucesso: true, mensagem: '', timestamp: '' });
    pedido.complete();
    expect(store.rascunho().musicas.map(m => m.musicaId)).toEqual([1, 42]);
    expect(store.folha()).toBeNull();
  }));

  it('mantém os dados em caso de falha e permite cancelar sem alterar a seleção', () => {
    montar();
    tocar('Gloria');
    tocar('Cadastrar música');
    const [titulo, artista] = raiz().querySelectorAll<HTMLInputElement>('dialog input');
    titulo.value = 'Outro canto';
    artista.value = '   ';
    tocar('Salvar e adicionar');
    expect(criarMusica).not.toHaveBeenCalled();
    expect(raiz().textContent).toContain('Informe o título e o artista');

    artista.value = 'Coral';
    criarMusica.and.returnValue(throwError(() => new Error('falhou')));
    tocar('Salvar e adicionar');
    expect(raiz().textContent).toContain('Não foi possível cadastrar');
    expect(titulo.value).toBe('Outro canto');
    expect(artista.value).toBe('Coral');
    expect(botao(raiz(), 'Salvar e adicionar').disabled).toBeFalse();

    tocar('Cancelar');
    expect(raiz().querySelector('dialog')).toBeNull();
    expect(store.folha()?.tipo).toBe('musicas');
    expect(store.rascunho().musicas.map(m => m.musicaId)).toEqual([1]);
  });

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
