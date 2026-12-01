import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NovaEscalaStore } from '../nova-escala.store';
import { EtapaEquipeComponent } from './etapa-equipe.component';
import { botao, musicaDe, prepararStore } from './store-de-teste';

describe('EtapaEquipeComponent', () => {
  let store: NovaEscalaStore;
  let fixture: ComponentFixture<EtapaEquipeComponent>;

  const raiz = (): HTMLElement => fixture.nativeElement;
  const tocar = (texto: string): void => {
    botao(raiz(), texto).click();
    fixture.detectChanges();
  };
  const dialogo = (): HTMLElement | null => raiz().querySelector('[role="alertdialog"]');

  beforeEach(() => {
    localStorage.clear();
    ({ store } = prepararStore());
    fixture = TestBed.createComponent(EtapaEquipeComponent);
    fixture.detectChanges();
  });

  afterEach(() => localStorage.clear());

  it('um toque escala a pessoa e tocar em outra função dela troca a função', () => {
    tocar('Ana Souza, Vocal');
    expect(store.equipe()).toEqual([{ usuarioId: 1, funcao: 'Vocal' }]);
    expect(raiz().textContent).toContain('Escalados 1');

    tocar('Ana Souza, Violão');
    expect(store.equipe()).toEqual([{ usuarioId: 1, funcao: 'Violão' }]);
    expect(botao(raiz(), 'Ana Souza, Vocal').textContent).toContain('escalado em Violão');

    tocar('Ana Souza, Violão');
    expect(store.equipe()).toEqual([]);
  });

  it('pede confirmação antes de escalar quem está indisponível, mas não bloqueia', () => {
    expect(botao(raiz(), 'Bruno Lima, Violão').textContent).toContain('Indisponível · 05/12 a 08/12 · Viagem');

    tocar('Bruno Lima, Violão');
    expect(dialogo()?.textContent).toContain(
      'Bruno Lima está indisponível nesta data (05/12 a 08/12 · Viagem). Escalar mesmo assim?',
    );
    expect(store.equipe()).toEqual([]);

    tocar('Cancelar');
    expect(dialogo()).toBeNull();
    expect(store.equipe()).toEqual([]);

    tocar('Bruno Lima, Violão');
    tocar('Escalar mesmo assim');
    expect(dialogo()).toBeNull();
    expect(store.equipe()).toEqual([{ usuarioId: 2, funcao: 'Violão' }]);

    tocar('Bruno Lima, Guitarra');
    expect(dialogo()).toBeNull();
    expect(store.equipe()).toEqual([{ usuarioId: 2, funcao: 'Guitarra' }]);
  });

  it('ESC cancela a confirmação sem escalar', () => {
    tocar('Bruno Lima, Violão');
    dialogo()?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();

    expect(dialogo()).toBeNull();
    expect(store.equipe()).toEqual([]);
  });

  it('lista a sonoplastia e os membros sem instrumento, que entram por "Adicionar outra pessoa"', () => {
    expect(raiz().textContent).toContain('Davi Rocha · escalado automaticamente');
    expect(raiz().textContent).toContain('1 membro sem instrumento cadastrado');

    tocar('Adicionar outra pessoa');
    expect(store.folha()?.tipo).toBe('pessoa');
  });

  describe('por música', () => {
    beforeEach(() => {
      [1, 2, 3].forEach((id) => store.alternarMusica(musicaDe(id)));
      store.alternarMembro(1, 'Vocal');
      store.alternarMembro(3, 'Vocal');
      store.alternarModo();
      store.alternarMembro(3, 'Vocal', 2);
      store.limparEquipe(3);
      fixture.detectChanges();
    });

    it('mostra o que muda de uma música para a outra e quem ficou sem equipe', () => {
      const cartoes = Array.from(raiz().querySelectorAll('.cartao'));

      expect(cartoes).toHaveSize(3);
      expect(cartoes[0].textContent).not.toMatch(/= anterior|muda/);
      expect(cartoes[1].textContent).toContain('muda');
      expect(cartoes[1].textContent).toContain('Ana');
      expect(cartoes[2].textContent).toContain('Sem equipe');
    });

    it('abre a equipe da música tocada', () => {
      tocar('Editar a equipe de Música 2');
      expect(store.folha()).toEqual({ tipo: 'equipeMusica', musicaId: 2 });
    });

    it('avisa só quando unificar equipes que eram diferentes', () => {
      tocar('Mesma equipe em todas as músicas');
      expect(store.rascunho().modo).toBe('mesma');
      expect(raiz().textContent).toContain('Equipes unificadas: todos passam a tocar todas as músicas.');

      tocar('Mesma equipe em todas as músicas');
      tocar('Mesma equipe em todas as músicas');
      expect(raiz().textContent).not.toContain('Equipes unificadas');
    });
  });
});
