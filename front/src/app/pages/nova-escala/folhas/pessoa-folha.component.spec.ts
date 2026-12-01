import { ComponentFixture, TestBed } from '@angular/core/testing';
import { botao, musicaDe, prepararStore } from '../etapas/store-de-teste';
import { NovaEscalaStore } from '../nova-escala.store';
import { PessoaFolhaComponent } from './pessoa-folha.component';

describe('PessoaFolhaComponent', () => {
  let store: NovaEscalaStore;
  let fixture: ComponentFixture<PessoaFolhaComponent>;

  const raiz = (): HTMLElement => fixture.nativeElement;
  const tocar = (texto: string): void => {
    botao(raiz(), texto).click();
    fixture.detectChanges();
  };
  const buscar = (termo: string): void => {
    const campo = raiz().querySelector<HTMLInputElement>('input[type="search"]') as HTMLInputElement;
    campo.value = termo;
    campo.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const nomes = (): string[] => Array.from(raiz().querySelectorAll('.item b')).map((el) => el.textContent?.trim() ?? '');
  const funcoes = (): string[] =>
    Array.from(raiz().querySelectorAll('.funcoes .ne-chip')).map((el) => el.textContent?.trim() ?? '');

  function montar(): void {
    localStorage.clear();
    ({ store } = prepararStore());
    store.abrirFolha({ tipo: 'pessoa' });
    fixture = TestBed.createComponent(PessoaFolhaComponent);
    fixture.detectChanges();
  }

  afterEach(() => localStorage.clear());

  it('busca por nome, sem acento nem maiúsculas, em todos os membros menos sonoplastas', () => {
    montar();
    expect(nomes()).toEqual(['Ana Souza', 'Bruno Lima', 'Carla Dias', 'Elisa Prado']);

    buscar('ÉLI');
    expect(nomes()).toEqual(['Elisa Prado']);
    expect(raiz().textContent).toContain('sem instrumento cadastrado');

    buscar('zzz');
    expect(raiz().textContent).toContain('Nenhuma pessoa encontrada.');
  });

  it('quem não tem instrumento escolhe entre o vocal e os instrumentos da igreja', () => {
    montar();
    buscar('elisa');

    tocar('Elisa Prado');
    expect(funcoes()).toEqual(['Vocal', 'Violão', 'Teclado']);

    tocar('Teclado');
    expect(store.equipe()).toEqual([{ usuarioId: 5, funcao: 'Teclado' }]);
    expect(funcoes()).toEqual([]);
    expect(raiz().textContent).toContain('escalado em Teclado');
  });

  it('quem já tem função vê as suas primeiro e pode escolher outra', () => {
    montar();
    buscar('ana');

    tocar('Ana Souza');
    expect(funcoes()).toEqual(['Vocal', 'Violão', 'Outra função…']);

    tocar('Outra função…');
    expect(funcoes()).toEqual(['Vocal', 'Violão', 'Teclado']);

    tocar('Teclado');
    expect(store.equipe()).toEqual([{ usuarioId: 1, funcao: 'Teclado' }]);

    tocar('Ana Souza');
    tocar('Tirar da escala');
    expect(store.equipe()).toEqual([]);
  });

  it('confirma antes de escalar quem está indisponível', () => {
    montar();
    buscar('bruno');

    tocar('Bruno Lima');
    tocar('Violão');
    expect(raiz().textContent).toContain('Bruno Lima está indisponível nesta data (05/12 a 08/12 · Viagem)');
    expect(store.equipe()).toEqual([]);

    tocar('Escalar mesmo assim');
    expect(store.equipe()).toEqual([{ usuarioId: 2, funcao: 'Violão' }]);
  });

  it('aberta pela equipe de uma música, escala só nela e volta para ela ao concluir', () => {
    localStorage.clear();
    ({ store } = prepararStore());
    [1, 2].forEach((id) => store.alternarMusica(musicaDe(id)));
    store.alternarModo();
    store.abrirFolha({ tipo: 'pessoa', musicaId: 2 });
    fixture = TestBed.createComponent(PessoaFolhaComponent);
    fixture.detectChanges();
    expect(raiz().textContent).toContain('toca só em “Música 2”');

    buscar('elisa');
    tocar('Elisa Prado');
    tocar('Vocal');
    expect(store.equipeDaMusica(2)).toEqual([{ usuarioId: 5, funcao: 'Vocal' }]);
    expect(store.equipeDaMusica(1)).toEqual([]);

    tocar('Concluir');
    expect(store.folha()).toEqual({ tipo: 'equipeMusica', musicaId: 2 });
  });
});
