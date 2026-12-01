import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ConfigGeracao, ParametrosGeracaoInfo, SugestaoEscala } from '../../../models';
import { EscalaGeracaoService } from '../../../services/escala-geracao.service';
import { CULTO_DA_MANHA, provedoresDoAssistente } from '../nova-escala.cenario-teste';
import { hojeIso, proximasDatas, rotuloDataCurta } from '../nova-escala.dominio';
import { NovaEscalaStore } from '../nova-escala.store';
import { GerarFolhaComponent } from './gerar-folha.component';

const info: ParametrosGeracaoInfo = {
  funcoesDisponiveis: [
    { funcao: 'Vocal', membros: 3 },
    { funcao: 'Violão', membros: 2 },
  ],
  vagasPadrao: { Vocal: 2, 'Violão': 1 },
  momentosPadrao: { Abertura: 1, 'Adorações': 2 },
  baseadoEm: null,
  preferencia: null,
  escalasDoCulto: 8,
  poucoHistorico: false,
};

const configPadrao: ConfigGeracao = {
  estrategiaEquipe: 'equilibrada',
  estrategiaMusicas: 'rodizio',
  vagas: { Vocal: 2, 'Violão': 1 },
  momentos: { Abertura: 1, 'Adorações': 2 },
  evitarSemanas: 3,
  periodoMeses: 3,
};

const sugestao = (data: string, config: ConfigGeracao): SugestaoEscala => ({
  musicas: [{ musicaId: 1, titulo: 'Aclame ao Senhor', artista: 'DT', tom: 'G', momento: 'Abertura', motivos: [], alternativas: [] }],
  equipe: [{ usuarioId: 1, nome: 'Ana Souza', funcao: 'Vocal', motivos: [], alternativas: [] }],
  avisos: [],
  poucoHistorico: false,
  parametros: { ...config, data },
});

describe('GerarFolhaComponent', () => {
  let store: NovaEscalaStore;
  let fixture: ComponentFixture<GerarFolhaComponent>;
  let api: jasmine.SpyObj<EscalaGeracaoService>;

  const primeiraData = proximasDatas(CULTO_DA_MANHA.diasSemana ?? [], hojeIso(), 1)[0];

  const abrir = (antes?: () => void) => {
    api = jasmine.createSpyObj('EscalaGeracaoService', ['getParametros', 'sugerir', 'salvarPreferencia']);
    api.getParametros.and.returnValue(of({ data: info } as any));
    api.sugerir.and.returnValue(of({ data: sugestao('2026-12-13', configPadrao) } as any));
    api.salvarPreferencia.and.returnValue(of({ data: configPadrao } as any));
    TestBed.configureTestingModule({
      imports: [GerarFolhaComponent],
      providers: [...provedoresDoAssistente(), { provide: EscalaGeracaoService, useValue: api }],
    });
    store = TestBed.inject(NovaEscalaStore);
    store.iniciar();
    antes?.();
    store.abrirFolha({ tipo: 'gerar' });
    fixture = TestBed.createComponent(GerarFolhaComponent);
    fixture.detectChanges();
  };

  const tela = (): HTMLElement => fixture.nativeElement;
  const chip = (texto: string) =>
    Array.from(tela().querySelectorAll<HTMLElement>('.ne-chip')).find((c) => c.textContent?.includes(texto))!;
  const botaoGerar = () => tela().querySelector<HTMLButtonElement>('[rodape] button.pri')!;
  const clicar = (elemento: HTMLElement) => {
    elemento.click();
    fixture.detectChanges();
  };

  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('mostra os cultos da igreja e só libera "Gerar escala" depois de escolher um', () => {
    abrir();

    expect(chip('Culto da Manhã')).toBeDefined();
    expect(botaoGerar().disabled).toBeTrue();
    expect(api.getParametros).not.toHaveBeenCalled();
  });

  it('ao escolher o culto sugere a próxima data e carrega os parâmetros do culto', () => {
    abrir();

    clicar(chip('Culto da Manhã'));

    expect(api.getParametros).toHaveBeenCalledOnceWith(5, 1);
    expect(chip(rotuloDataCurta(primeiraData)).classList.contains('on')).toBeTrue();
    expect(tela().querySelector('app-ne-parametros-geracao')).not.toBeNull();
    expect(botaoGerar().disabled).toBeFalse();
  });

  it('gera com o culto, a data e os parâmetros escolhidos e fecha a folha', () => {
    abrir();
    const gerar = spyOn(store, 'gerar').and.returnValue(of(true));

    clicar(chip('Culto da Manhã'));
    clicar(botaoGerar());

    expect(gerar).toHaveBeenCalledOnceWith(CULTO_DA_MANHA, primeiraData, configPadrao, false);
    expect(store.folha()).toBeNull();
  });

  it('mantém a folha aberta e mostra o motivo quando a geração falha', () => {
    abrir();
    api.sugerir.and.returnValue(throwError(() => ({ error: { mensagem: 'Sem músicas suficientes.' } })));

    clicar(chip('Culto da Manhã'));
    clicar(botaoGerar());

    expect(store.folha()).not.toBeNull();
    expect(tela().querySelector('[role="alert"]')?.textContent).toContain('Sem músicas suficientes.');
    expect(store.rascunho().origem).toBe('zero');
  });

  it('ao ajustar uma escala gerada, volta com o culto, a data e os parâmetros da geração anterior', () => {
    const usados: ConfigGeracao = { ...configPadrao, vagas: { Vocal: 1 }, evitarSemanas: 5 };
    abrir(() => {
      api.sugerir.and.returnValue(of({ data: sugestao('2026-12-13', usados) } as any));
      store.gerar(CULTO_DA_MANHA, '2026-12-13', usados, false).subscribe();
    });
    const gerar = spyOn(store, 'gerar').and.returnValue(of(true));

    expect(chip('Culto da Manhã').classList.contains('on')).toBeTrue();
    expect(botaoGerar().textContent).toContain('Gerar de novo');
    clicar(botaoGerar());

    expect(gerar).toHaveBeenCalledOnceWith(CULTO_DA_MANHA, '2026-12-13', usados, false);
  });
});
