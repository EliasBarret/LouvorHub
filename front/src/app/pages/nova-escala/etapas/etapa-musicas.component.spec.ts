import { ComponentFixture, TestBed } from '@angular/core/testing';
import { UsoMusica } from '../../../models';
import { NovaEscalaStore } from '../nova-escala.store';
import { EtapaMusicasComponent } from './etapa-musicas.component';
import { botao, musicaDe, prepararStore } from './store-de-teste';

describe('EtapaMusicasComponent', () => {
  let store: NovaEscalaStore;
  let fixture: ComponentFixture<EtapaMusicasComponent>;

  const raiz = (): HTMLElement => fixture.nativeElement;
  const tocar = (texto: string): void => {
    botao(raiz(), texto).click();
    fixture.detectChanges();
  };
  const campo = <T extends HTMLElement>(seletor: string): T => raiz().querySelector<T>(seletor) as T;
  const titulos = (): string[] =>
    Array.from(raiz().querySelectorAll('.musica b')).map((el) => el.textContent?.trim() ?? '');

  function montar(uso: UsoMusica[] = []): void {
    localStorage.clear();
    ({ store } = prepararStore({ uso }));
    fixture = TestBed.createComponent(EtapaMusicasComponent);
    fixture.detectChanges();
  }

  afterEach(() => localStorage.clear());

  it('sem músicas, explica e o botão abre a folha de músicas', () => {
    montar();

    expect(raiz().textContent).toContain('Adicione as músicas na ordem do culto.');
    tocar('Adicionar músicas');
    expect(store.folha()).toEqual({ tipo: 'musicas' });
  });

  describe('com músicas', () => {
    beforeEach(() => {
      montar([
        { musicaId: 1, ultimaVez: '2026-11-29', proximaVez: null, vezesNoPeriodo: 3 },
        { musicaId: 2, ultimaVez: '2026-09-06', proximaVez: null, vezesNoPeriodo: 1 },
      ]);
      store.alternarMusica(musicaDe(1, { tipos: ['Abertura'] }));
      store.alternarMusica(musicaDe(2, { tipos: ['Adoracao'] }));
      store.alternarMusica(musicaDe(3, { tipos: ['Adoracao'], tom: 'D' }));
      fixture.detectChanges();
    });

    it('agrupa em blocos pelo momento e mostra quando cada música foi tocada', () => {
      const blocos = Array.from(raiz().querySelectorAll('.ne-bloco-titulo')).map((el) => el.textContent ?? '');
      expect(blocos).toHaveSize(2);
      expect(blocos[0]).toContain('Abertura');
      expect(blocos[1]).toContain('Adorações');

      const selos = Array.from(raiz().querySelectorAll('.ne-badge'));
      expect(selos.map((el) => el.textContent?.trim())).toEqual([
        'tocada há 1 semana',
        'há 13 semanas',
        'nunca tocada nesta igreja',
      ]);
      expect(selos.map((el) => el.classList.contains('aviso'))).toEqual([true, false, false]);
    });

    it('troca o momento e o tom de uma música', () => {
      const momento = campo<HTMLSelectElement>('select[data-musica="3"]');
      momento.value = 'Ofertório';
      momento.dispatchEvent(new Event('change'));
      fixture.detectChanges();

      expect(store.rascunho().musicas[2].momento).toBe('Ofertório');
      expect(raiz().querySelectorAll('.ne-bloco-titulo')).toHaveSize(3);

      const tom = campo<HTMLInputElement>('input[aria-label="Tom de Música 3"]');
      expect(tom.placeholder).toBe('D');
      tom.value = 'Bb';
      tom.dispatchEvent(new Event('input'));
      expect(store.rascunho().musicas[2].tom).toBe('Bb');
    });

    it('reordena e remove, com os botões das pontas desabilitados', () => {
      expect(botao(raiz(), 'Subir Música 1').disabled).toBeTrue();
      expect(botao(raiz(), 'Descer Música 3').disabled).toBeTrue();

      tocar('Descer Música 1');
      expect(titulos()).toEqual(['Música 2', 'Música 1', 'Música 3']);
      expect(botao(raiz(), 'Subir Música 2').disabled).toBeTrue();

      tocar('Remover Música 2');
      expect(titulos()).toEqual(['Música 1', 'Música 3']);
    });
  });
});
