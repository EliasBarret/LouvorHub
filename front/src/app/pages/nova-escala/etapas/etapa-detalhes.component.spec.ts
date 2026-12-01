import { ComponentFixture, TestBed } from '@angular/core/testing';
import { rotuloDataCurta } from '../nova-escala.dominio';
import {
  CULTO_DA_MANHA,
  CenarioDoAssistente,
  IGREJA_SEDE,
  escalaDeTeste,
  provedoresDoAssistente,
} from '../nova-escala.cenario-teste';
import { NovaEscalaStore } from '../nova-escala.store';
import { EtapaDetalhesComponent } from './etapa-detalhes.component';

describe('EtapaDetalhesComponent', () => {
  let store: NovaEscalaStore;
  let fixture: ComponentFixture<EtapaDetalhesComponent>;

  const abrir = (cenario: CenarioDoAssistente = {}) => {
    TestBed.configureTestingModule({
      imports: [EtapaDetalhesComponent],
      providers: provedoresDoAssistente(cenario),
    });
    store = TestBed.inject(NovaEscalaStore);
    store.iniciar(cenario.escala?.id);
    fixture = TestBed.createComponent(EtapaDetalhesComponent);
    fixture.detectChanges();
  };
  const tela = (): HTMLElement => fixture.nativeElement;
  const todos = <T extends HTMLElement>(seletor: string) => Array.from(tela().querySelectorAll<T>(seletor));
  const chip = (texto: string) => todos('.ne-chip').find((c) => c.textContent?.includes(texto));
  const clicar = (elemento: HTMLElement) => {
    elemento.click();
    fixture.detectChanges();
  };

  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('com uma igreja só mostra a pílula e os cultos com o horário; escolher o culto já marca a próxima data', () => {
    abrir();

    expect(tela().querySelector('.ne-igreja-pill')?.textContent).toContain('Sede');
    expect(chip('Culto da Manhã')?.textContent).toContain('10:00');
    expect(tela().textContent).toContain('Escolha o culto: as próximas datas dele aparecem aqui.');

    clicar(chip('Culto da Manhã')!);

    const [primeira, ...outras] = store.datasSugeridas();
    expect(store.rascunho().dataCulto).toBe(primeira);
    expect(chip(rotuloDataCurta(primeira))?.classList.contains('on')).toBeTrue();
    expect(outras.every((data) => !chip(rotuloDataCurta(data))?.classList.contains('on'))).toBeTrue();
    expect(todos<HTMLInputElement>('input[type="time"]').map((c) => c.value)).toEqual(['10:00', '12:00']);
  });

  it('com várias igrejas pede a escolha antes de mostrar os cultos', () => {
    abrir({ igrejas: [IGREJA_SEDE, { id: 6, nome: 'Filial' }] });

    expect(tela().querySelector('.ne-igreja-pill')).toBeNull();
    expect(tela().textContent).toContain('Escolha a igreja: os cultos dela aparecem aqui.');
    expect(chip('Culto da Manhã')).toBeUndefined();

    clicar(chip('Sede')!);

    expect(store.rascunho().igrejaId).toBe(5);
    expect(chip('Sede')?.getAttribute('aria-pressed')).toBe('true');
    expect(chip('Culto da Manhã')).toBeDefined();
  });

  it('mostra no chip "Outra data" a data escolhida fora das sugeridas', () => {
    abrir();
    store.escolherCulto(CULTO_DA_MANHA);
    fixture.detectChanges();
    expect(chip('Outra data')).toBeDefined();

    store.escolherData('2027-03-10');
    fixture.detectChanges();

    const chipDaData = chip(rotuloDataCurta('2027-03-10'))!;
    expect(chipDaData.classList.contains('on')).toBeTrue();
    expect(chipDaData.querySelector<HTMLInputElement>('input[type="date"]')?.value).toBe('2027-03-10');
  });

  it('culto sem dias da semana cadastrados mostra só o seletor de data e a dica de Tipos de Culto', () => {
    abrir({ tipos: [{ ...CULTO_DA_MANHA, diasSemana: [] }] });

    clicar(chip('Culto da Manhã')!);

    expect(chip('Escolher data')).toBeDefined();
    expect(tela().querySelector('[aria-labelledby="ne-data-titulo"]')?.querySelectorAll('.ne-chip')).toHaveSize(1);
    expect(tela().querySelector('a[href="/cultos"]')?.textContent).toContain('Tipos de Culto');
  });

  it('sem nenhum culto cadastrado explica e aponta para Tipos de Culto', () => {
    abrir({ tipos: [] });

    expect(tela().textContent).toContain('Nenhum culto cadastrado nesta igreja.');
    expect(tela().querySelector('a[href="/cultos"]')).not.toBeNull();
  });

  it('ao editar mostra o culto que não está mais cadastrado e abre nome e local já preenchidos', () => {
    abrir({
      escala: escalaDeTeste(30, {
        nome: 'Noite de Louvor',
        tipoCulto: 'Culto Antigo',
        dataCulto: '06/12/2026',
        localCulto: 'Templo',
        aviso: 'Trazer a Bíblia',
      }),
    });

    expect(chip('Culto Antigo')?.classList.contains('on')).toBeTrue();
    expect(todos<HTMLInputElement>('input[type="text"]').map((c) => c.value)).toEqual(['Noite de Louvor', 'Templo']);
    expect(tela().querySelector('textarea')?.value).toBe('Trazer a Bíblia');
    expect(tela().textContent).toContain('15/500');
  });
});
