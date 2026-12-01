import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  CULTO_DA_MANHA,
  CenarioDoAssistente,
  escalaDeTeste,
  membroDeTeste,
  musicaDeTeste,
  provedoresDoAssistente,
} from '../nova-escala.cenario-teste';
import { NovaEscalaStore } from '../nova-escala.store';
import { EtapaRevisaoComponent } from './etapa-revisao.component';

describe('EtapaRevisaoComponent', () => {
  let store: NovaEscalaStore;
  let fixture: ComponentFixture<EtapaRevisaoComponent>;

  const membros = [
    membroDeTeste(1, 'Ana Souza', ['Voz']),
    membroDeTeste(2, 'Bruno Lima', ['Violão']),
    { ...membroDeTeste(4, 'Davi Rocha'), perfil: 'Sonoplasta' as const },
  ];

  const abrir = (cenario: CenarioDoAssistente = {}) => {
    TestBed.configureTestingModule({
      imports: [EtapaRevisaoComponent],
      providers: provedoresDoAssistente({ membros, ...cenario }),
    });
    store = TestBed.inject(NovaEscalaStore);
    store.iniciar(cenario.escala?.id);
  };
  const montar = () => {
    fixture = TestBed.createComponent(EtapaRevisaoComponent);
    fixture.detectChanges();
  };
  const tela = (): HTMLElement => fixture.nativeElement;
  const todos = <T extends HTMLElement>(seletor: string) => Array.from(tela().querySelectorAll<T>(seletor));
  const clicar = (elemento: HTMLElement) => {
    elemento.click();
    fixture.detectChanges();
  };

  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('sem conflitos mostra "Tudo certo" e resume o culto, as músicas e a equipe', () => {
    abrir();
    store.escolherCulto(CULTO_DA_MANHA);
    store.alternarMusica(musicaDeTeste(1, { tipos: ['Abertura'] }));
    store.alternarMusica(musicaDeTeste(2));
    store.alternarMembro(1, 'Vocal');
    store.definirCampo('aviso', 'Ensaio no sábado.');
    montar();

    const texto = tela().textContent!;
    expect(texto).toContain('Tudo certo: nenhum conflito encontrado.');
    expect(texto).toContain('Domingo');
    expect(texto).toContain('10:00–12:00');
    expect(texto).toContain('Culto da Manhã');
    expect(texto).toContain('Ensaio no sábado.');
    expect(todos('.ne-bloco-titulo')).toHaveSize(1);
    expect(todos('.ne-ordem').map((n) => n.textContent)).toEqual(['1', '2']);
    expect(texto).toContain('Artista · Tom G');
    expect(texto).toContain('Mesma equipe em todas as músicas.');
    expect(texto).toContain('Ana Souza');
    expect(texto).toContain('Davi Rocha · automático');
    expect(texto).toContain('1 pessoa vai receber o pedido ao enviar');
    expect(texto).not.toContain('volta para a aprovação do pastor');
  });

  it('lista os alertas do mais grave ao mais leve e leva à etapa do problema', () => {
    abrir({
      disponibilidade: [
        { usuarioId: 2, status: 'indisponivel', motivo: 'Viagem', detalhe: '05/12 a 08/12', escalasNoPeriodo: 0, ultimaEscala: null },
      ],
    });
    store.escolherCulto(CULTO_DA_MANHA);
    store.escolherData('2020-01-05');
    store.alternarMembro(2, 'Violão');
    montar();

    const linhas = todos<HTMLButtonElement>('.ne-alerta-linha');
    expect(tela().textContent).toContain('Atenção (3)');
    expect(linhas.map((l) => ['bloqueio', 'grave', 'aviso'].find((nivel) => l.classList.contains(nivel)))).toEqual([
      'bloqueio',
      'grave',
      'aviso',
    ]);
    expect(linhas[0].textContent).toContain('Nenhuma música adicionada.');
    expect(linhas[1].textContent).toContain('Bruno Lima está indisponível');
    expect(linhas[2].textContent).toContain('A data escolhida já passou.');
    expect(tela().textContent).toContain('Indisponível · 05/12 a 08/12');

    clicar(linhas[1]);
    expect(store.etapa()).toBe(2);
    clicar(linhas[0]);
    expect(store.etapa()).toBe(1);
    clicar(linhas[2]);
    expect(store.etapa()).toBe(0);
  });

  it('no modo por música diz quantas músicas têm equipe diferente do padrão', () => {
    abrir();
    store.escolherCulto(CULTO_DA_MANHA);
    [1, 2, 3].forEach((id) => store.alternarMusica(musicaDeTeste(id)));
    store.alternarMembro(1, 'Vocal');
    store.alternarModo();
    store.alternarMembro(1, 'Vocal', 3);
    montar();

    expect(tela().textContent).toContain('Equipe por música · 1 música diferente do padrão.');
  });

  it('o interruptor de presença muda o texto e o rascunho', () => {
    abrir();
    store.escolherCulto(CULTO_DA_MANHA);
    store.alternarMembro(1, 'Vocal');
    store.alternarMembro(2, 'Violão');
    montar();
    expect(tela().textContent).toContain('2 pessoas vão receber o pedido ao enviar');

    clicar(tela().querySelector<HTMLButtonElement>('[role="switch"]')!);

    expect(store.rascunho().pedirConfirmacao).toBeFalse();
    expect(tela().textContent).toContain('Desligado: os escalados recebem só o aviso');
  });

  it('ao editar avisa que a escala volta para a aprovação do pastor', () => {
    abrir({ escala: escalaDeTeste(30, { dataCulto: '06/12/2026', nome: 'Culto da Manhã' }) });
    montar();

    expect(store.editando()).toBeTrue();
    expect(tela().textContent).toContain('volta para a aprovação do pastor');
  });
});
