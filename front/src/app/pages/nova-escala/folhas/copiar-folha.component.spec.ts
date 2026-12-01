import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CenarioDoAssistente, escalaDeTeste, provedoresDoAssistente } from '../nova-escala.cenario-teste';
import { NovaEscalaStore } from '../nova-escala.store';
import { CopiarFolhaComponent } from './copiar-folha.component';

describe('CopiarFolhaComponent', () => {
  let store: NovaEscalaStore;
  let fixture: ComponentFixture<CopiarFolhaComponent>;

  const recente = escalaDeTeste(11, { nome: 'Culto da Manhã', dataCulto: '29/11/2020', status: 'aprovado' });
  const antiga = escalaDeTeste(10, { nome: 'Culto Jovem', dataCulto: '22/11/2020', status: 'aguardando_aprovacao' });

  const abrir = (cenario: CenarioDoAssistente = { anteriores: [antiga, recente] }) => {
    TestBed.configureTestingModule({
      imports: [CopiarFolhaComponent],
      providers: provedoresDoAssistente(cenario),
    });
    store = TestBed.inject(NovaEscalaStore);
    store.iniciar();
    store.abrirFolha({ tipo: 'copiar' });
    fixture = TestBed.createComponent(CopiarFolhaComponent);
    fixture.detectChanges();
  };

  const tela = (): HTMLElement => fixture.nativeElement;
  const todos = <T extends HTMLElement>(seletor: string) => Array.from(tela().querySelectorAll<T>(seletor));
  const caixa = (rotulo: string) =>
    todos<HTMLLabelElement>('label.ne-linha')
      .find((l) => l.textContent?.includes(rotulo))!
      .querySelector<HTMLInputElement>('input')!;
  const botaoCopiar = () => tela().querySelector<HTMLButtonElement>('[rodape] button')!;
  const clicar = (elemento: HTMLElement) => {
    elemento.click();
    fixture.detectChanges();
  };

  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('lista as escalas anteriores com data, músicas e situação, e já escolhe a mais recente', () => {
    abrir();

    const opcoes = todos('label.opcao');
    expect(opcoes).toHaveSize(2);
    expect(opcoes[0].textContent).toContain('Culto da Manhã');
    expect(opcoes[0].textContent).toContain('Dom 29/11 · 2 músicas');
    expect(opcoes[0].textContent).toContain('Aprovado');
    expect(opcoes[1].textContent).toContain('Aguardando aprovação');
    expect(opcoes[0].classList.contains('on')).toBeTrue();
    expect(opcoes[1].classList.contains('on')).toBeFalse();
  });

  it('repassa ao store equipe, paleta e detalhes (sem as músicas) e fecha a folha', () => {
    abrir();
    const copiarDe = spyOn(store, 'copiarDe');

    clicar(botaoCopiar());

    expect(copiarDe).toHaveBeenCalledOnceWith(recente, { detalhes: true, paleta: true, equipe: true, musicas: false });
    expect(store.folha()).toBeNull();
  });

  it('copia a escala escolhida com o que a pessoa marcou', () => {
    abrir();
    const copiarDe = spyOn(store, 'copiarDe');

    clicar(todos<HTMLInputElement>('input[type="radio"]')[1]);
    clicar(caixa('Músicas'));
    clicar(caixa('Paleta de cores'));
    clicar(botaoCopiar());

    expect(copiarDe).toHaveBeenCalledOnceWith(antiga, { detalhes: true, paleta: false, equipe: true, musicas: true });
  });

  it('não deixa copiar com tudo desmarcado', () => {
    abrir();
    const copiarDe = spyOn(store, 'copiarDe');

    for (const rotulo of ['Equipe', 'Paleta de cores', 'Culto, horários e observações']) clicar(caixa(rotulo));

    expect(botaoCopiar().disabled).toBeTrue();
    expect(tela().textContent).toContain('Marque ao menos uma opção para copiar.');
    clicar(botaoCopiar());
    expect(copiarDe).not.toHaveBeenCalled();
  });

  it('sem escalas anteriores explica e deixa seguir do zero', () => {
    abrir({ anteriores: [] });

    expect(tela().textContent).toContain('Nenhuma escala anterior');
    expect(tela().querySelector('label.opcao')).toBeNull();

    clicar(botaoCopiar());
    expect(store.folha()).toBeNull();
  });
});
