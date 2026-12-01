import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ConfigGeracao, ParametrosGeracaoInfo, SugestaoDoMes, SugestaoEscala, TipoCulto } from '../../models';
import { AuthService } from '../../services/auth.service';
import { EscalaGeracaoService } from '../../services/escala-geracao.service';
import { IgrejaService } from '../../services/igreja.service';
import { RepertorioService } from '../../services/repertorio.service';
import { TiposCultoService } from '../../services/tipos-culto.service';
import { CULTO_DA_MANHA, IGREJA_SEDE } from '../nova-escala/nova-escala.cenario-teste';
import { GerarMesComponent } from './gerar-mes.component';

const CULTO_SEM_DIAS: TipoCulto = { id: 2, nome: 'Culto Especial', horario: '19:00', horarioFim: '21:00', igrejaId: 5 };

const info: ParametrosGeracaoInfo = {
  funcoesDisponiveis: [{ funcao: 'Vocal', membros: 3 }],
  vagasPadrao: { Vocal: 2 },
  momentosPadrao: { Abertura: 1, 'Adorações': 2 },
  baseadoEm: null,
  preferencia: null,
  escalasDoCulto: 8,
  poucoHistorico: false,
};

const config: ConfigGeracao = {
  estrategiaEquipe: 'equilibrada',
  estrategiaMusicas: 'rodizio',
  vagas: { Vocal: 2 },
  momentos: { Abertura: 1, 'Adorações': 2 },
  evitarSemanas: 3,
  periodoMeses: 3,
};

const sugestao = (data: string, titulo: string): SugestaoEscala => ({
  musicas: [{ musicaId: 1, titulo, artista: 'DT', tom: 'G', momento: 'Abertura', motivos: [], alternativas: [] }],
  equipe: [
    { usuarioId: 1, nome: 'Ana Souza', funcao: 'Vocal', motivos: [], alternativas: [] },
    { usuarioId: 2, nome: 'Bia Lima', funcao: 'Vocal', motivos: [], alternativas: [] },
  ],
  avisos: [],
  poucoHistorico: false,
  parametros: { ...config, data },
});

const mes: SugestaoDoMes = {
  escalas: [
    { data: '2030-12-01', sugestao: sugestao('2030-12-01', 'Aclame ao Senhor') },
    { data: '2030-12-08', jaExiste: { id: 50, nome: 'Culto da Manhã' } },
    { data: '2020-12-15', passada: true },
    { data: '2030-12-22', sugestao: sugestao('2030-12-22', 'Rendido Estou') },
  ],
};

describe('GerarMesComponent', () => {
  let fixture: ComponentFixture<GerarMesComponent>;
  let geracao: jasmine.SpyObj<EscalaGeracaoService>;
  let repertorios: jasmine.SpyObj<RepertorioService>;

  const montar = () => {
    fixture = TestBed.createComponent(GerarMesComponent);
    fixture.detectChanges();
  };

  const abrir = () => {
    geracao = jasmine.createSpyObj('EscalaGeracaoService', ['getParametros', 'sugerirMes', 'salvarPreferencia']);
    geracao.getParametros.and.returnValue(of({ data: info } as any));
    geracao.sugerirMes.and.returnValue(of({ data: mes } as any));
    geracao.salvarPreferencia.and.returnValue(of({ data: config } as any));
    repertorios = jasmine.createSpyObj('RepertorioService', ['createRepertorio', 'getRepertorios']);
    repertorios.getRepertorios.and.returnValue(of({ data: { conteudo: [] } } as any));
    let proximoId = 100;
    repertorios.createRepertorio.and.callFake(() => of({ data: { id: proximoId++ } } as any));

    TestBed.configureTestingModule({
      imports: [GerarMesComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { getUsuarioLogado: () => ({ id: 7, perfil: 'Ministro' }) } },
        { provide: IgrejaService, useValue: { getIgrejasByUsuarioId: () => of({ data: [IGREJA_SEDE] }) } },
        { provide: TiposCultoService, useValue: { getAll: () => of({ data: [CULTO_DA_MANHA, CULTO_SEM_DIAS] }) } },
        { provide: EscalaGeracaoService, useValue: geracao },
        { provide: RepertorioService, useValue: repertorios },
      ],
    });
    montar();
  };

  const tela = (): HTMLElement => fixture.nativeElement;
  const todos = <T extends HTMLElement>(seletor: string) => Array.from(tela().querySelectorAll<T>(seletor));
  const chip = (texto: string) => todos('.ne-chip').find((c) => c.textContent?.includes(texto))!;
  const botaoPrincipal = () => tela().querySelector<HTMLButtonElement>('.ne-barra .ne-btn.pri')!;
  const clicar = (elemento: HTMLElement) => {
    elemento.click();
    fixture.detectChanges();
  };
  const gerarMes = () => {
    clicar(chip('Culto da Manhã'));
    clicar(botaoPrincipal());
  };

  beforeEach(() => sessionStorage.clear());
  afterEach(() => sessionStorage.clear());

  it('oferece só os cultos com dias da semana e avisa dos que ficaram de fora', () => {
    abrir();

    expect(todos('.ne-chip').some((c) => c.textContent?.includes('Culto da Manhã'))).toBeTrue();
    expect(todos('.ne-chip').some((c) => c.textContent?.includes('Culto Especial'))).toBeFalse();
    expect(tela().textContent).toContain('Sem dias da semana cadastrados');
    expect(botaoPrincipal().disabled).toBeTrue();
  });

  it('gera o mês do culto escolhido e mostra cada data com o seu estado', () => {
    abrir();

    gerarMes();

    expect(geracao.getParametros).toHaveBeenCalledOnceWith(5, 1);
    expect(geracao.sugerirMes).toHaveBeenCalledOnceWith(jasmine.objectContaining({ igrejaId: 5, tipoCultoId: 1, ...config }));
    const itens = todos('article.gm-item');
    expect(itens).toHaveSize(4);
    expect(itens[0].textContent).toContain('Aclame ao Senhor');
    expect(itens[0].textContent).toContain('Ana Souza, Bia Lima');
    expect(itens[1].textContent).toContain('Já existe');
    expect(itens[2].textContent).toContain('Data passada');
    expect(todos<HTMLInputElement>('article input[type="checkbox"]').map((c) => c.checked)).toEqual([true, true]);
    expect(botaoPrincipal().textContent).toContain('Enviar 2 escalas para aprovação');
  });

  it('desmarcar uma data tira ela do envio', () => {
    abrir();
    gerarMes();

    clicar(todos<HTMLInputElement>('article input[type="checkbox"]')[1]);

    expect(botaoPrincipal().textContent).toContain('Enviar 1 escala para aprovação');
  });

  it('envia as escalas marcadas uma a uma e mostra o resultado', () => {
    abrir();
    gerarMes();

    clicar(botaoPrincipal());

    expect(repertorios.createRepertorio).toHaveBeenCalledTimes(2);
    const form = repertorios.createRepertorio.calls.first().args[0];
    expect(form).toEqual(
      jasmine.objectContaining({ igrejaId: 5, tipoCulto: 'Culto da Manhã', dataCulto: '2030-12-01', pedirConfirmacao: true }),
    );
    expect(form.blocos?.[0].musicas[0].cantores).toEqual([1, 2]);
    const itens = todos('article.gm-item');
    expect(itens[0].textContent).toContain('Enviada');
    expect(itens[3].textContent).toContain('Enviada');
    expect(tela().textContent).toContain('2 escalas enviadas para a aprovação do pastor.');
    expect(botaoPrincipal().textContent).toContain('Nenhuma escala marcada');
  });

  it('uma falha não interrompe as demais e fica marcada na data', () => {
    abrir();
    repertorios.createRepertorio.and.returnValues(
      throwError(() => ({ error: { mensagem: 'Data inválida.' } })),
      of({ data: { id: 101 } } as any),
    );
    gerarMes();

    clicar(botaoPrincipal());

    const itens = todos('article.gm-item');
    expect(itens[0].textContent).toContain('Não enviada');
    expect(itens[0].textContent).toContain('Data inválida.');
    expect(itens[3].textContent).toContain('Enviada');
    expect(tela().textContent).toContain('1 escala enviada para a aprovação do pastor; 1 não pôde ser enviada.');
    expect(botaoPrincipal().textContent).toContain('Enviar 1 escala');
  });

  it('a lista volta ao reabrir a tela e marca como enviada a escala criada pelo assistente', () => {
    abrir();
    gerarMes();
    fixture.destroy();
    TestBed.resetTestingModule();
    repertorios.getRepertorios.and.returnValue(
      of({ data: { conteudo: [{ id: 77, igrejaId: 5, tipoCulto: 'Culto da Manhã', dataCulto: '22/12/2030' }] } } as any),
    );
    TestBed.configureTestingModule({
      imports: [GerarMesComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { getUsuarioLogado: () => ({ id: 7, perfil: 'Ministro' }) } },
        { provide: IgrejaService, useValue: { getIgrejasByUsuarioId: () => of({ data: [IGREJA_SEDE] }) } },
        { provide: TiposCultoService, useValue: { getAll: () => of({ data: [CULTO_DA_MANHA] }) } },
        { provide: EscalaGeracaoService, useValue: geracao },
        { provide: RepertorioService, useValue: repertorios },
      ],
    });
    montar();

    const itens = todos('article.gm-item');
    expect(itens).toHaveSize(4);
    expect(itens[3].textContent).toContain('Enviada');
    expect(botaoPrincipal().textContent).toContain('Enviar 1 escala');

    clicar(botaoPrincipal());

    expect(repertorios.createRepertorio).toHaveBeenCalledTimes(1);
    expect(tela().textContent).toContain('1 escala enviada para a aprovação do pastor.');
  });
});
