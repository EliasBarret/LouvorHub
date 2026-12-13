import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PaletaCoresItem } from '../../../models';
import { CenarioDoAssistente, escalaDeTeste, provedoresDoAssistente } from '../nova-escala.cenario-teste';
import { NovaEscalaStore } from '../nova-escala.store';
import { LIMITE_CORES, LIMITE_VESTIMENTAS, PaletaFolhaComponent } from './paleta-folha.component';

describe('PaletaFolhaComponent', () => {
  let store: NovaEscalaStore;
  let fixture: ComponentFixture<PaletaFolhaComponent>;

  const abrir = (paleta: PaletaCoresItem[] = [], cenario: CenarioDoAssistente = {}) => {
    TestBed.configureTestingModule({
      imports: [PaletaFolhaComponent],
      providers: provedoresDoAssistente(cenario),
    });
    store = TestBed.inject(NovaEscalaStore);
    store.iniciar();
    store.definirPaleta(paleta);
    store.abrirFolha({ tipo: 'paleta' });
    fixture = TestBed.createComponent(PaletaFolhaComponent);
    fixture.detectChanges();
  };

  const tela = (): HTMLElement => fixture.nativeElement;
  const todos = <T extends HTMLElement>(seletor: string) => Array.from(tela().querySelectorAll<T>(seletor));
  const um = <T extends HTMLElement>(seletor: string) => tela().querySelector<T>(seletor)!;
  const botao = (texto: string) => todos<HTMLButtonElement>('button').find((b) => b.textContent?.includes(texto))!;
  const clicar = (elemento: HTMLElement) => {
    elemento.click();
    fixture.detectChanges();
  };
  const digitar = (campo: HTMLInputElement, valor: string) => {
    campo.value = valor;
    campo.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const escolherCorLivre = (hex: string) => {
    const campo = um<HTMLInputElement>('input[type="color"]');
    campo.value = hex;
    campo.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };

  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('grava ao concluir a descrição aparada e as cores em maiúsculas, sem repetir', () => {
    abrir();

    clicar(botao('Adicionar vestimenta'));
    digitar(um<HTMLInputElement>('input[type="text"]'), '  Camisa ');
    clicar(um('[aria-label="azul"]'));
    clicar(um('[aria-label="branco"]'));
    escolherCorLivre('#12ab34');
    escolherCorLivre('#12ab34');
    escolherCorLivre('#2196f3');

    expect(tela().textContent).toContain('azul, branco, #12AB34');
    clicar(botao('Concluir'));

    expect(store.rascunho().paleta).toEqual([{ descricao: 'Camisa', cores: ['#2196F3', '#FFFFFF', '#12AB34'] }]);
    expect(store.folha()).toBeNull();
  });

  it('permite dar nome a uma cor escolhida no seletor livre', () => {
    abrir();

    clicar(botao('Adicionar vestimenta'));
    clicar(um('[aria-label="off-white"]'));
    escolherCorLivre('#f5f0dc');
    digitar(um<HTMLInputElement>('[data-nome-cor="#F5F0DC"]'), ' Bege ');
    clicar(um('[aria-label="marrom"]'));

    expect(tela().textContent).toContain('off-white, Bege, marrom');
    expect(tela().querySelector('[data-nome-cor="#F5F0E1"]')).toBeNull();
    clicar(botao('Concluir'));

    expect(store.rascunho().paleta).toEqual([
      { descricao: '', cores: ['#F5F0E1', '#F5F0DC', '#4E342E'], nomes: { '#F5F0DC': 'Bege' } },
    ]);
  });

  it('tocar de novo na cor da grade ou no x a tira da vestimenta', () => {
    abrir([{ descricao: 'Calça', cores: ['#000000', '#4e342e'] }]);

    clicar(um('[aria-label="Remover a cor preto"]'));
    clicar(um('[aria-label="Adicionar cor"]'));
    clicar(um('[aria-label="marrom"]'));
    clicar(botao('Concluir'));

    expect(store.rascunho().paleta).toEqual([{ descricao: 'Calça', cores: [] }]);
  });

  it('aceita no máximo 8 cores por vestimenta', () => {
    abrir();
    clicar(botao('Adicionar vestimenta'));
    const amostras = todos<HTMLButtonElement>('.amostra');

    amostras.slice(0, LIMITE_CORES).forEach(clicar);

    expect(todos('.cor-x')).toHaveSize(LIMITE_CORES);
    expect(amostras[LIMITE_CORES].disabled).toBeTrue();
    expect(tela().querySelector('[aria-label="Adicionar cor"]')).toBeNull();
    expect(tela().querySelector('input[type="color"]')).toBeNull();
  });

  it('aceita no máximo 10 vestimentas', () => {
    abrir();

    for (let i = 0; i < LIMITE_VESTIMENTAS; i++) clicar(botao('Adicionar vestimenta'));

    expect(todos('.ne-card')).toHaveSize(LIMITE_VESTIMENTAS);
    expect(botao('Adicionar vestimenta').disabled).toBeTrue();
  });

  it('usa a paleta da última escala que tinha uma e limpa tudo', () => {
    abrir([], {
      anteriores: [
        escalaDeTeste(11, { dataCulto: '29/11/2020', paletaCores: [] }),
        escalaDeTeste(10, { dataCulto: '22/11/2020', paletaCores: [{ descricao: 'Vestido', cores: ['#d81b60'] }] }),
      ],
    });

    clicar(botao('Usar a paleta da última escala'));
    expect(um<HTMLInputElement>('input[type="text"]').value).toBe('Vestido');
    clicar(botao('Concluir'));
    expect(store.rascunho().paleta).toEqual([{ descricao: 'Vestido', cores: ['#D81B60'] }]);

    store.abrirFolha({ tipo: 'paleta' });
    clicar(botao('Limpar'));
    clicar(botao('Concluir'));
    expect(store.rascunho().paleta).toEqual([]);
  });

  it('fechar sem concluir não grava, e com alterações pede confirmação antes de descartar', () => {
    const paleta = [{ descricao: 'Camisa', cores: ['#2196F3'] }];
    abrir(paleta);

    clicar(botao('Adicionar vestimenta'));
    digitar(todos<HTMLInputElement>('input[type="text"]')[1], 'Calça');
    clicar(um('[aria-label="Fechar"]'));
    expect(tela().textContent).toContain('Descartar as alterações da paleta?');
    expect(store.folha()).not.toBeNull();

    clicar(botao('Continuar editando'));
    expect(tela().textContent).not.toContain('Descartar as alterações');

    clicar(um('[aria-label="Fechar"]'));
    clicar(botao('Descartar'));
    expect(store.folha()).toBeNull();
    expect(store.rascunho().paleta).toEqual(paleta);
  });

  it('fechar sem ter mexido em nada fecha direto', () => {
    abrir([{ descricao: 'Camisa', cores: ['#2196F3'] }]);

    clicar(um('[aria-label="Fechar"]'));

    expect(store.folha()).toBeNull();
  });
});
