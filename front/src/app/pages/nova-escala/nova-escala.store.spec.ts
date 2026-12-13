import { Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { Musica, Repertorio, SugestaoEscala, TipoCulto } from '../../models';
import { AuthService } from '../../services/auth.service';
import { EscalaGeracaoService } from '../../services/escala-geracao.service';
import { IgrejaService } from '../../services/igreja.service';
import { IndisponibilidadeService } from '../../services/indisponibilidade.service';
import { MusicaService } from '../../services/musica.service';
import { RepertorioService } from '../../services/repertorio.service';
import { TiposCultoService } from '../../services/tipos-culto.service';
import { conducaoDaMusica, diaDaSemana, hojeIso, novaMusicaDoRascunho, rascunhoVazio } from './nova-escala.dominio';
import { NovaEscalaStore } from './nova-escala.store';

const musica = (id: number, extra: Partial<Musica> = {}): Musica => ({
  id,
  titulo: `Música ${id}`,
  artista: 'Artista',
  tom: 'G',
  tomFeminino: '',
  bpm: 0,
  tags: [],
  tipos: [],
  linkYoutube: '',
  linkSpotify: '',
  observacoes: '',
  ultimoUso: null,
  criadoEm: '',
  ...extra,
});

const membro = (id: number, nome: string, instrumentos: string[], perfil = 'Musico') => ({
  id,
  usuarioId: id,
  igrejaId: 5,
  perfil,
  usuario: { id, nome, instrumentos, perfil, avatar: null },
});

describe('NovaEscalaStore', () => {
  const tipos: TipoCulto[] = [
    { id: 1, nome: 'Culto da Manhã', horario: '10:00', horarioFim: '12:00', diasSemana: [0], igrejaId: 5 },
    { id: 2, nome: 'Culto de Outra Igreja', horario: '19:00', diasSemana: [3], igrejaId: 9 },
  ];
  const membros = [
    membro(1, 'Ana Souza', ['Voz']),
    membro(2, 'Bruno Lima', ['Violão', 'Guitarra']),
    membro(3, 'Carla Dias', [], 'Cantor'),
    membro(4, 'Davi Rocha', [], 'Sonoplasta'),
    membro(5, 'Elisa Prado', []),
  ];

  let store: NovaEscalaStore;
  let repertorios: jasmine.SpyObj<RepertorioService>;

  const criar = (usuario: object = { id: 7, perfil: 'Ministro' }, extras: Provider[] = []) => {
    repertorios = jasmine.createSpyObj('RepertorioService', [
      'getRepertorios',
      'getRepertorioById',
      'createRepertorio',
      'updateRepertorio',
    ]);
    repertorios.getRepertorios.and.returnValue(of({ data: { conteudo: [] } } as any));
    repertorios.createRepertorio.and.returnValue(of({ data: { id: 41 } } as any));
    repertorios.updateRepertorio.and.returnValue(of({ data: { id: 30 } } as any));

    TestBed.configureTestingModule({
      providers: [
        NovaEscalaStore,
        { provide: RepertorioService, useValue: repertorios },
        { provide: AuthService, useValue: { getUsuarioLogado: () => usuario } },
        {
          provide: IgrejaService,
          useValue: {
            getIgrejas: () => of({ data: [{ id: 5, nome: 'Sede' }] }),
            getIgrejasByUsuarioId: () => of({ data: [{ id: 5, nome: 'Sede' }] }),
            getMembros: () => of({ data: membros }),
          },
        },
        { provide: TiposCultoService, useValue: { getAll: () => of({ data: tipos }) } },
        {
          provide: MusicaService,
          useValue: {
            getInstrumentos: () => of({ data: ['Violão', 'Teclado'] }),
            getUso: () => of({ data: [{ musicaId: 1, ultimaVez: '2026-11-29', proximaVez: null, vezesNoPeriodo: 2 }] }),
          },
        },
        {
          provide: IndisponibilidadeService,
          useValue: {
            getDisponibilidade: () =>
              of({ data: [{ usuarioId: 2, status: 'indisponivel', motivo: 'Viagem', detalhe: '05/12 a 08/12', escalasNoPeriodo: 0, ultimaEscala: null }] }),
          },
        },
        ...extras,
      ],
    });
    store = TestBed.inject(NovaEscalaStore);
  };

  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('abre já na única igreja do usuário e prepara membros, funções e sonoplastas', () => {
    criar();
    store.iniciar();

    expect(store.carregando()).toBeFalse();
    expect(store.rascunho().igrejaId).toBe(5);
    expect(store.tiposCulto().map((t) => t.nome)).toEqual(['Culto da Manhã']);
    expect(store.membros().map((m) => m.nome)).toEqual(['Ana Souza', 'Bruno Lima', 'Carla Dias', 'Elisa Prado']);
    expect(store.sonoplastas()).toEqual(['Davi Rocha']);
    expect(store.funcoes()).toEqual(['Vocal', 'Violão', 'Guitarra']);
    expect(store.membrosPorFuncao().get('Vocal')?.map((m) => m.usuarioId)).toEqual([1, 3]);
    expect(store.membrosSemFuncao().map((m) => m.usuarioId)).toEqual([5]);
  });

  it('escolher o culto preenche os horários e sugere as próximas datas', () => {
    criar();
    store.iniciar();

    store.escolherCulto(tipos[0]);

    const r = store.rascunho();
    expect(r).toEqual(jasmine.objectContaining({ tipoCultoId: 1, tipoCultoNome: 'Culto da Manhã', horario: '10:00', horarioFim: '12:00' }));
    expect(diaDaSemana(r.dataCulto)).toBe(0);
    expect(r.dataCulto >= hojeIso()).toBeTrue();
    expect(store.datasSugeridas()).toHaveSize(3);
    expect(store.detalhesOk()).toBeTrue();
    expect(store.disponibilidade().get(2)?.status).toBe('indisponivel');
  });

  it('só avança para as outras etapas depois de escolher culto e data', () => {
    criar();
    store.iniciar();

    expect(store.proximaEtapa()).toBeFalse();
    expect(store.etapa()).toBe(0);

    store.escolherCulto(tipos[0]);
    expect(store.proximaEtapa()).toBeTrue();
    expect(store.etapa()).toBe(1);
  });

  it('adiciona músicas com o momento sugerido, move e remove', () => {
    criar();
    store.iniciar();
    store.alternarMusica(musica(1, { tipos: ['Abertura'] }));
    store.alternarMusica(musica(2));
    store.alternarMusica(musica(3, { tipos: ['Ofertorio'] }));

    expect(store.rascunho().musicas.map((m) => m.momento)).toEqual(['Abertura', 'Abertura', 'Ofertório']);
    expect(store.blocos().map((b) => b.nome)).toEqual(['Abertura', 'Ofertório']);

    store.moverMusica(2, -1);
    expect(store.rascunho().musicas.map((m) => m.musicaId)).toEqual([1, 3, 2]);

    store.alternarMusica(musica(3));
    expect(store.rascunho().musicas.map((m) => m.musicaId)).toEqual([1, 2]);
  });

  it('escala a mesma equipe para todas as músicas com um toque por pessoa', () => {
    criar();
    store.iniciar();
    store.alternarMusica(musica(1));
    store.alternarMusica(musica(2));

    store.alternarMembro(1, 'Vocal');
    store.alternarMembro(2, 'Violão');

    expect(store.equipe()).toEqual([
      { usuarioId: 1, funcao: 'Vocal' },
      { usuarioId: 2, funcao: 'Violão' },
    ]);
    expect(store.equipeDaMusica(2)).toHaveSize(2);
  });

  it('define quem conduz cada música; tocar de novo tira, e quem sai da equipe deixa de conduzir', () => {
    criar();
    store.iniciar();
    store.alternarMusica(musica(1));
    store.alternarMusica(musica(2));
    store.alternarMembro(1, 'Vocal');
    store.alternarMembro(3, 'Vocal');

    store.definirConducao(1, 1);
    store.definirConducao(2, 3);
    store.definirConducao(2, 3);
    expect(store.rascunho().musicas.map((m) => m.conducaoId)).toEqual([1, null]);

    store.alternarMembro(1, 'Vocal');
    const [primeira] = store.rascunho().musicas;
    expect(conducaoDaMusica(store.rascunho(), primeira)).toBeNull();
  });

  it('no modo por música, copia a equipe atual, edita uma exceção e aplica às seguintes', () => {
    criar();
    store.iniciar();
    ['A', 'B', 'C'].forEach((_, i) => store.alternarMusica(musica(i + 1)));
    store.alternarMembro(1, 'Vocal');
    store.alternarMembro(2, 'Violão');

    store.alternarModo();
    expect(store.rascunho().modo).toBe('por_musica');
    expect(store.equipeDaMusica(3)).toHaveSize(2);

    store.alternarMembro(2, 'Violão', 2);
    expect(store.equipeDaMusica(2)).toEqual([{ usuarioId: 1, funcao: 'Vocal' }]);
    expect(store.equipeDaMusica(1)).toHaveSize(2);

    expect(store.aplicarEquipeAsSeguintes(2)).toBe(1);
    expect(store.equipeDaMusica(3)).toEqual([{ usuarioId: 1, funcao: 'Vocal' }]);

    store.copiarEquipeDaAnterior(3);
    expect(store.equipeDaMusica(3)).toEqual([{ usuarioId: 1, funcao: 'Vocal' }]);

    store.alternarMusica(musica(4));
    expect(store.equipeDaMusica(4)).toEqual([{ usuarioId: 1, funcao: 'Vocal' }]);

    store.alternarModo();
    expect(store.rascunho().modo).toBe('mesma');
    expect(store.equipe().map((m) => m.usuarioId)).toEqual([1, 2]);
  });

  it('tirar alguém remove a pessoa de todas as músicas', () => {
    criar();
    store.iniciar();
    store.alternarMusica(musica(1));
    store.alternarMembro(1, 'Vocal');
    store.alternarMembro(2, 'Violão');
    store.alternarModo();

    store.removerMembro(2);

    expect(store.equipeDaMusica(1)).toEqual([{ usuarioId: 1, funcao: 'Vocal' }]);
  });

  it('o checklist reage a quem está indisponível e a músicas recém-tocadas', () => {
    criar();
    store.iniciar();
    store.escolherCulto(tipos[0]);
    store.alternarMusica(musica(1));
    store.alternarMembro(2, 'Violão');

    const textos = store.alertas().map((a) => `${a.nivel}: ${a.texto}`);

    expect(textos.some((t) => t.startsWith('grave: Bruno Lima está indisponível'))).toBeTrue();
    expect(store.alertasGraves()).toHaveSize(1);
    expect(store.temBloqueio()).toBeFalse();
  });

  it('salva o rascunho no aparelho e o recupera ao reabrir', () => {
    criar();
    store.iniciar();
    store.escolherCulto(tipos[0]);
    store.alternarMusica(musica(1));
    TestBed.flushEffects();

    TestBed.resetTestingModule();
    criar();
    store.iniciar();

    expect(store.rascunhoRecuperado()).toBeTrue();
    expect(store.rascunho().tipoCultoNome).toBe('Culto da Manhã');
    expect(store.rascunho().musicas.map((m) => m.musicaId)).toEqual([1]);
  });

  it('enviar cria a escala, devolve o id e apaga o rascunho', () => {
    criar();
    store.iniciar();
    store.escolherCulto(tipos[0]);
    store.alternarMusica(musica(1));
    store.alternarMembro(1, 'Vocal');
    TestBed.flushEffects();
    expect(localStorage.length).toBe(1);

    let id = 0;
    store.enviar().subscribe((novo) => (id = novo));

    expect(id).toBe(41);
    expect(repertorios.createRepertorio).toHaveBeenCalledTimes(1);
    const form = repertorios.createRepertorio.calls.mostRecent().args[0];
    expect(form.blocos?.[0].musicas[0].cantores).toEqual([1]);
    expect(form.pedirConfirmacao).toBeTrue();
    expect(localStorage.length).toBe(0);
    expect(store.enviando()).toBeFalse();
  });

  it('mostra a mensagem da API quando o envio falha e mantém o rascunho', () => {
    criar();
    store.iniciar();
    store.escolherCulto(tipos[0]);
    TestBed.flushEffects();
    repertorios.createRepertorio.and.returnValue(
      throwError(() => ({ error: { mensagem: 'Sonoplastas são escalados automaticamente.' } })),
    );

    store.enviar().subscribe({ error: () => undefined });

    expect(store.erroEnvio()).toBe('Sonoplastas são escalados automaticamente.');
    expect(store.enviando()).toBeFalse();
    expect(localStorage.length).toBe(1);
  });

  it('ao editar, carrega a escala existente e não salva rascunho local', () => {
    criar();
    const escala = {
      id: 30,
      nome: 'Culto da Manhã',
      dataCulto: '06/12/2026',
      tipoCulto: 'Culto da Manhã',
      igrejaId: 5,
      status: 'aprovado',
      pedirConfirmacao: true,
      musicasIds: [],
      criadoEm: '',
      blocos: [
        {
          id: 1,
          nome: 'Adorações',
          descricao: null,
          ordem: 0,
          musicas: [{ ...musica(1), tomOverride: null, cantores: [{ id: 1, nome: 'Ana', email: '' }], musicos: [] }],
        },
      ],
    } as unknown as Repertorio;
    repertorios.getRepertorioById.and.returnValue(of({ data: escala } as any));

    store.iniciar(30);
    store.alternarMusica(musica(2));
    TestBed.flushEffects();

    expect(store.editando()).toBeTrue();
    expect(store.rascunho().dataCulto).toBe('2026-12-06');
    expect(store.rascunho().musicas.map((m) => m.musicaId)).toEqual([1, 2]);
    expect(localStorage.length).toBe(0);

    store.enviar().subscribe();
    expect(repertorios.updateRepertorio).toHaveBeenCalledWith(30, jasmine.objectContaining({ igrejaId: 5 }));
  });

  it('na volta da biblioteca, retoma a escala na etapa Músicas e acrescenta as músicas separadas lá', () => {
    const getMusicaById = jasmine
      .createSpy('getMusicaById')
      .and.callFake((id: number) => (id === 99 ? throwError(() => new Error('excluída')) : of({ data: musica(id) })));
    criar(undefined, [
      {
        provide: MusicaService,
        useValue: { getInstrumentos: () => of({ data: [] }), getUso: () => of({ data: [] }), getMusicaById },
      },
    ]);
    const rascunho = {
      ...rascunhoVazio(),
      repertorioId: 30,
      igrejaId: 5,
      tipoCultoId: 1,
      tipoCultoNome: 'Culto da Manhã',
      dataCulto: '2026-12-06',
      aviso: 'Ensaio às 9h',
      musicas: [novaMusicaDoRascunho(musica(1), [])],
    };

    store.iniciar(30, undefined, { rascunho, rotulo: '', returnUrl: '/repertorios/30', musicaIds: [1, 2, 99], guardadaEm: 0 });

    expect(repertorios.getRepertorioById).not.toHaveBeenCalled();
    expect(store.etapa()).toBe(1);
    expect(store.rascunho().aviso).toBe('Ensaio às 9h');
    expect(store.rascunho().musicas.map((m) => m.musicaId)).toEqual([1, 2]);
    expect(store.voltaDaBiblioteca()).toEqual({ titulos: ['Música 2'], falhas: 1 });
    expect(store.rascunhoRecuperado()).toBeFalse();
  });

  it('copia a escala anterior escolhendo o que levar', () => {
    criar();
    store.iniciar();
    const anterior = {
      id: 22,
      nome: 'Culto da Manhã',
      dataCulto: '29/11/2026',
      horario: '10:00',
      tipoCulto: 'Culto da Manhã',
      igrejaId: 5,
      status: 'aprovado',
      musicasIds: [],
      criadoEm: '',
      paletaCores: [{ descricao: 'Camisa', cores: ['#2196F3'] }],
      blocos: [
        {
          id: 1,
          nome: 'Adorações',
          descricao: null,
          ordem: 0,
          musicas: [
            {
              ...musica(1),
              tomOverride: null,
              cantores: [{ id: 1, nome: 'Ana', email: '' }],
              musicos: [{ id: 2, nome: 'Bruno', email: '', instrumento: 'Violão' }],
            },
          ],
        },
      ],
    } as unknown as Repertorio;

    store.copiarDe(anterior, { detalhes: true, paleta: true, equipe: true, musicas: false });

    const r = store.rascunho();
    expect(r.origem).toBe('copia');
    expect(r.musicas).toEqual([]);
    expect(r.equipe).toEqual([
      { usuarioId: 1, funcao: 'Vocal' },
      { usuarioId: 2, funcao: 'Violão' },
    ]);
    expect(r.paleta[0].cores).toEqual(['#2196F3']);
    expect(diaDaSemana(r.dataCulto)).toBe(0);
    expect(r.igrejaId).toBe(5);
  });

  describe('geração automática', () => {
    const sugestao: SugestaoEscala = {
      musicas: [
        {
          musicaId: 1,
          titulo: 'Aclame ao Senhor',
          artista: 'DT',
          tom: 'G',
          momento: 'Abertura',
          motivos: ['Não tocada há 9 semanas'],
          alternativas: [{ musicaId: 9, titulo: 'Atos 2', artista: 'GR', tom: 'A', motivos: ['12 semanas'] }],
        },
      ],
      equipe: [
        {
          usuarioId: 1,
          nome: 'Ana Souza',
          funcao: 'Vocal',
          motivos: ['2 escalas em 3 meses'],
          alternativas: [{ usuarioId: 3, nome: 'Carla Dias', motivos: ['0 escalas'] }],
        },
      ],
      avisos: [],
      poucoHistorico: false,
      parametros: {
        data: '2026-12-13',
        estrategiaEquipe: 'equilibrada',
        estrategiaMusicas: 'rodizio',
        vagas: { Vocal: 1 },
        momentos: { Abertura: 1 },
        evitarSemanas: 3,
        periodoMeses: 3,
      },
    };
    const config = {
      estrategiaEquipe: 'equilibrada' as const,
      estrategiaMusicas: 'rodizio' as const,
      vagas: { Vocal: 1 },
      momentos: { Abertura: 1 },
      evitarSemanas: 3,
      periodoMeses: 3,
    };
    let geracao: jasmine.SpyObj<EscalaGeracaoService>;

    beforeEach(() => {
      geracao = jasmine.createSpyObj('EscalaGeracaoService', ['sugerir', 'salvarPreferencia']);
      geracao.sugerir.and.returnValue(of({ data: sugestao } as any));
      geracao.salvarPreferencia.and.returnValue(of({ data: config } as any));
    });

    it('gera a escala, abre a Revisão e mantém o que já estava preenchido', () => {
      criar(undefined, [{ provide: EscalaGeracaoService, useValue: geracao }]);
      store.iniciar();
      store.definirCampo('aviso', 'Ensaio sábado');
      let ok = false;

      store.gerar(tipos[0], '2026-12-13', config, false).subscribe((resultado) => (ok = resultado));

      expect(ok).toBeTrue();
      expect(geracao.sugerir).toHaveBeenCalledWith({ igrejaId: 5, tipoCultoId: 1, data: '2026-12-13', ...config });
      expect(geracao.salvarPreferencia).not.toHaveBeenCalled();
      const r = store.rascunho();
      expect([r.origem, r.dataCulto, r.tipoCultoNome, r.aviso]).toEqual(['automatica', '2026-12-13', 'Culto da Manhã', 'Ensaio sábado']);
      expect(r.musicas.map((m) => m.musicaId)).toEqual([1]);
      expect(store.equipe()).toEqual([{ usuarioId: 1, funcao: 'Vocal' }]);
      expect(store.etapa()).toBe(3);
      expect(store.automatica()).toBeTrue();
      expect(store.gerando()).toBeFalse();
    });

    it('salva o padrão do culto quando pedido, e segue gerando se salvar falhar', () => {
      geracao.salvarPreferencia.and.returnValue(throwError(() => ({ status: 500 })));
      criar(undefined, [{ provide: EscalaGeracaoService, useValue: geracao }]);
      store.iniciar();
      let ok = false;

      store.gerar(tipos[0], '2026-12-13', config, true).subscribe((resultado) => (ok = resultado));

      expect(geracao.salvarPreferencia).toHaveBeenCalledWith(5, 1, config);
      expect(ok).toBeTrue();
      expect(store.rascunho().origem).toBe('automatica');
    });

    it('mostra a mensagem da API e não mexe no rascunho quando a geração falha', () => {
      geracao.sugerir.and.returnValue(throwError(() => ({ error: { mensagem: 'Sem músicas suficientes.' } })));
      criar(undefined, [{ provide: EscalaGeracaoService, useValue: geracao }]);
      store.iniciar();
      let ok = true;

      store.gerar(tipos[0], '2026-12-13', config, false).subscribe((resultado) => (ok = resultado));

      expect(ok).toBeFalse();
      expect(store.erroGeracao()).toBe('Sem músicas suficientes.');
      expect(store.gerando()).toBeFalse();
      expect(store.rascunho().origem).toBe('zero');
    });

    it('"gerar outra" pede a mesma data e parâmetros evitando as escolhas atuais', () => {
      criar(undefined, [{ provide: EscalaGeracaoService, useValue: geracao }]);
      store.iniciar();
      store.gerar(tipos[0], '2026-12-13', config, false).subscribe();
      geracao.sugerir.calls.reset();

      store.gerarOutra().subscribe();

      expect(geracao.sugerir).toHaveBeenCalledWith({
        igrejaId: 5,
        tipoCultoId: 1,
        data: '2026-12-13',
        ...config,
        penalizar: { musicaIds: [1], usuarioIds: [1] },
      });
    });

    it('"gerar outra" sem escala gerada avisa em vez de chamar a API', () => {
      criar(undefined, [{ provide: EscalaGeracaoService, useValue: geracao }]);
      store.iniciar();
      let ok = true;

      store.gerarOutra().subscribe((resultado) => (ok = resultado));

      expect(ok).toBeFalse();
      expect(store.erroGeracao()).toContain('Ajustar parâmetros');
      expect(geracao.sugerir).not.toHaveBeenCalled();
    });

    it('troca música e pessoa pelas alternativas da sugestão', () => {
      criar(undefined, [{ provide: EscalaGeracaoService, useValue: geracao }]);
      store.iniciar();
      store.gerar(tipos[0], '2026-12-13', config, false).subscribe();

      store.trocarMusica(1, sugestao.musicas[0].alternativas[0]);
      store.trocarMembro(1, sugestao.equipe[0].alternativas[0]);

      expect(store.rascunho().musicas.map((m) => m.musicaId)).toEqual([9]);
      expect(store.equipe()).toEqual([{ usuarioId: 3, funcao: 'Vocal' }]);
      expect(store.rascunho().motivos.musicas[9]).toEqual(['12 semanas']);
    });
  });
});
