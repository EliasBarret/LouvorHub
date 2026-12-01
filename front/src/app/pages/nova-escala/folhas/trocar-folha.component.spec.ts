import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ConfigGeracao, SugestaoEscala } from '../../../models';
import { EscalaGeracaoService } from '../../../services/escala-geracao.service';
import { CULTO_DA_MANHA, membroDeTeste, provedoresDoAssistente } from '../nova-escala.cenario-teste';
import { NovaEscalaStore } from '../nova-escala.store';
import { TrocarFolhaComponent } from './trocar-folha.component';

const config: ConfigGeracao = {
  estrategiaEquipe: 'equilibrada',
  estrategiaMusicas: 'rodizio',
  vagas: { Vocal: 1 },
  momentos: { Abertura: 1 },
  evitarSemanas: 3,
  periodoMeses: 3,
};

const sugestao: SugestaoEscala = {
  musicas: [
    {
      musicaId: 1,
      titulo: 'Aclame ao Senhor',
      artista: 'DT',
      tom: 'G',
      momento: 'Abertura',
      motivos: ['Não tocada há 9 semanas'],
      alternativas: [
        { musicaId: 9, titulo: 'Atos 2', artista: 'GR', tom: 'A', motivos: ['Não tocada há 12 semanas'] },
        { musicaId: 4, titulo: 'Rendido Estou', artista: 'Zoe', tom: 'C', motivos: [] },
      ],
    },
  ],
  equipe: [
    {
      usuarioId: 1,
      nome: 'Ana Souza',
      funcao: 'Vocal',
      motivos: ['2 escalas em 3 meses'],
      alternativas: [{ usuarioId: 3, nome: 'Carla Dias', motivos: ['0 escalas em 3 meses'] }],
    },
  ],
  avisos: [],
  poucoHistorico: false,
  parametros: { ...config, data: '2026-12-13' },
};

describe('TrocarFolhaComponent', () => {
  let store: NovaEscalaStore;
  let fixture: ComponentFixture<TrocarFolhaComponent>;

  const abrir = (item: 'musica' | 'membro', id: number) => {
    const api = jasmine.createSpyObj('EscalaGeracaoService', ['sugerir']);
    api.sugerir.and.returnValue(of({ data: sugestao }));
    TestBed.configureTestingModule({
      imports: [TrocarFolhaComponent],
      providers: [
        ...provedoresDoAssistente({
          membros: [membroDeTeste(1, 'Ana Souza', ['Voz']), membroDeTeste(3, 'Carla Dias', ['Voz'])],
        }),
        { provide: EscalaGeracaoService, useValue: api },
      ],
    });
    store = TestBed.inject(NovaEscalaStore);
    store.iniciar();
    store.gerar(CULTO_DA_MANHA, '2026-12-13', config, false).subscribe();
    store.abrirFolha({ tipo: 'trocar', item, id });
    fixture = TestBed.createComponent(TrocarFolhaComponent);
    fixture.detectChanges();
  };

  const tela = (): HTMLElement => fixture.nativeElement;
  const opcoes = () => Array.from(tela().querySelectorAll<HTMLButtonElement>('.ne-folha-corpo button.ne-linha'));

  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('lista as alternativas da música com o motivo de cada uma', () => {
    abrir('musica', 1);

    expect(tela().textContent).toContain('Trocar música');
    expect(tela().textContent).toContain('Momento Abertura');
    expect(opcoes().map((o) => o.querySelector('b')?.textContent?.trim())).toEqual(['Atos 2', 'Rendido Estou']);
    expect(opcoes()[0].textContent).toContain('Não tocada há 12 semanas');
  });

  it('trocar a música mantém o momento e a posição e fecha a folha', () => {
    abrir('musica', 1);

    opcoes()[0].click();

    expect(store.rascunho().musicas.map((m) => [m.musicaId, m.momento])).toEqual([[9, 'Abertura']]);
    expect(store.folha()).toBeNull();
  });

  it('lista as pessoas da mesma função e troca pela escolhida', () => {
    abrir('membro', 1);

    expect(tela().textContent).toContain('Trocar vocal');
    expect(opcoes()).toHaveSize(1);
    expect(opcoes()[0].textContent).toContain('Carla Dias');

    opcoes()[0].click();

    expect(store.equipe()).toEqual([{ usuarioId: 3, funcao: 'Vocal' }]);
    expect(store.folha()).toBeNull();
  });

  it('avisa quando o item já não está na escala', () => {
    abrir('musica', 77);

    expect(opcoes()).toHaveSize(0);
    expect(tela().textContent).toContain('não está mais na escala');
  });
});
