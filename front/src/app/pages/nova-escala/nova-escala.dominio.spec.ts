import { Musica, Repertorio, TipoCulto } from '../../models';
import {
  conducaoDaMusica,
  agruparEmBlocos,
  alternarMembro,
  brParaIso,
  calcularAlertas,
  comVersao,
  ContextoAlertas,
  datasDoMes,
  equipeUniao,
  momentoSugerido,
  musicasComEquipeDiferente,
  normalizarPaleta,
  novaMusicaDoRascunho,
  paraRepertorioForm,
  proximasDatas,
  rascunhoCopiadoDe,
  rascunhoDeRepertorio,
  rascunhoVazio,
  resumoPaleta,
} from './nova-escala.dominio';
import { MembroEscalado, RascunhoEscala } from './nova-escala.models';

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

const vocal = (usuarioId: number): MembroEscalado => ({ usuarioId, funcao: 'Vocal' });
const violao = (usuarioId: number): MembroEscalado => ({ usuarioId, funcao: 'Violão' });

function rascunhoBase(extra: Partial<RascunhoEscala> = {}): RascunhoEscala {
  return {
    ...rascunhoVazio(),
    igrejaId: 5,
    tipoCultoId: 1,
    tipoCultoNome: 'Culto da Manhã',
    dataCulto: '2026-12-06',
    horario: '10:00',
    horarioFim: '12:00',
    ...extra,
  };
}

describe('nova-escala.dominio · datas', () => {
  it('sugere as próximas ocorrências do culto a partir de hoje (inclusive)', () => {
    // 2026-12-01 é terça; domingos: 06/12, 13/12, 20/12
    expect(proximasDatas([0], '2026-12-01', 3)).toEqual(['2026-12-06', '2026-12-13', '2026-12-20']);
    expect(proximasDatas([0], '2026-12-06', 1)).toEqual(['2026-12-06']);
    expect(proximasDatas([3, 0], '2026-12-01', 3)).toEqual(['2026-12-02', '2026-12-06', '2026-12-09']);
    expect(proximasDatas([], '2026-12-01')).toEqual([]);
  });

  it('lista as ocorrências de um mês inteiro', () => {
    expect(datasDoMes([0], '2026-12')).toEqual(['2026-12-06', '2026-12-13', '2026-12-20', '2026-12-27']);
    expect(datasDoMes([6, 3], '2027-02')).toEqual([
      '2027-02-03', '2027-02-06', '2027-02-10', '2027-02-13', '2027-02-17', '2027-02-20', '2027-02-24', '2027-02-27',
    ]);
  });

  it('converte a data brasileira das escalas da API', () => {
    expect(brParaIso('06/12/2026')).toBe('2026-12-06');
    expect(brParaIso('2026-12-06')).toBe('2026-12-06');
    expect(brParaIso('2026-12-06T00:00:00.000Z')).toBe('2026-12-06');
  });
});

describe('nova-escala.dominio · músicas e blocos', () => {
  it('sugere o momento pelo tipo da música e herda o da anterior quando não há tipo', () => {
    const abertura = novaMusicaDoRascunho(musica(1, { tipos: ['Abertura'] }), []);
    expect(abertura.momento).toBe('Abertura');
    expect(momentoSugerido(['Ofertorio', 'Adoracao'], [abertura])).toBe('Ofertório');
    expect(momentoSugerido([], [abertura])).toBe('Abertura');
    expect(momentoSugerido(undefined, [])).toBe('Adorações');
  });

  it('agrupa músicas seguidas do mesmo momento em um bloco', () => {
    const lista = [
      { ...novaMusicaDoRascunho(musica(1), []), momento: 'Abertura' },
      { ...novaMusicaDoRascunho(musica(2), []), momento: 'Adorações' },
      { ...novaMusicaDoRascunho(musica(3), []), momento: 'Adorações' },
      { ...novaMusicaDoRascunho(musica(4), []), momento: 'Abertura' },
    ];

    const blocos = agruparEmBlocos(lista);

    expect(blocos.map((b) => [b.nome, b.musicas.map((m) => m.musicaId)])).toEqual([
      ['Abertura', [1]],
      ['Adorações', [2, 3]],
      ['Abertura', [4]],
    ]);
  });
});

describe('nova-escala.dominio · equipe', () => {
  it('tocar na mesma função remove; em outra função troca; senão adiciona', () => {
    let equipe: MembroEscalado[] = [];
    equipe = alternarMembro(equipe, 1, 'Vocal');
    equipe = alternarMembro(equipe, 2, 'Violão');
    expect(equipe).toEqual([vocal(1), violao(2)]);

    equipe = alternarMembro(equipe, 2, 'Guitarra');
    expect(equipe).toEqual([vocal(1), { usuarioId: 2, funcao: 'Guitarra' }]);

    equipe = alternarMembro(equipe, 1, 'Vocal');
    expect(equipe).toEqual([{ usuarioId: 2, funcao: 'Guitarra' }]);
  });

  it('une as equipes por música sem repetir pessoas e conta as músicas diferentes', () => {
    const r = rascunhoBase({
      modo: 'por_musica',
      musicas: [1, 2, 3].map((id) => novaMusicaDoRascunho(musica(id), [])),
      equipePorMusica: {
        1: [vocal(1), violao(2)],
        2: [vocal(1), violao(2)],
        3: [vocal(3)],
      },
    });

    expect(equipeUniao(r).map((m) => m.usuarioId)).toEqual([1, 2, 3]);
    expect(musicasComEquipeDiferente(r)).toBe(1);
  });
});

describe('nova-escala.dominio · paleta', () => {
  it('normaliza e resume a paleta', () => {
    const paleta = normalizarPaleta([
      { descricao: ' Camisa ', cores: ['#2196f3', '#2196F3', '#d81b60'] },
      { descricao: '', cores: [] },
      { descricao: 'Calça', cores: ['#123456'] },
    ]);

    expect(paleta).toEqual([
      { descricao: 'Camisa', cores: ['#2196F3', '#D81B60'] },
      { descricao: 'Calça', cores: ['#123456'] },
    ]);
    expect(resumoPaleta(paleta)).toBe('Camisa: azul, rosa · Calça: #123456');
  });
});

describe('nova-escala.dominio · payload da API', () => {
  it('monta blocos, tom do culto, cantores e músicos como o formulário clássico', () => {
    const musicas = [
      { ...novaMusicaDoRascunho(musica(10), []), momento: 'Abertura' },
      { ...novaMusicaDoRascunho(musica(11), []), momento: 'Adorações', tom: 'A' },
      { ...novaMusicaDoRascunho(musica(12), []), momento: 'Adorações' },
    ];
    const r = rascunhoBase({
      nome: '  ',
      aviso: ' Ensaio às 16h ',
      paleta: [{ descricao: 'Camisa', cores: ['#ffffff'] }],
      musicas,
      equipe: [vocal(1), violao(2)],
    });

    const form = paraRepertorioForm(r);

    expect(form).toEqual(jasmine.objectContaining({
      nome: 'Culto da Manhã',
      dataCulto: '2026-12-06',
      tipoCulto: 'Culto da Manhã',
      horario: '10:00',
      aviso: 'Ensaio às 16h',
      igrejaId: 5,
      pedirConfirmacao: true,
      status: 'aguardando_aprovacao',
      paletaCores: [{ descricao: 'Camisa', cores: ['#FFFFFF'] }],
    }));
    expect(form.blocos?.map((b) => [b.nome, b.musicas.map((m) => m.musicaId)])).toEqual([
      ['Abertura', [10]],
      ['Adorações', [11, 12]],
    ]);
    expect(form.blocos?.[1].musicas[0]).toEqual({
      musicaId: 11,
      tomOverride: 'A',
      cantores: [1],
      musicos: [{ usuarioId: 2, instrumento: 'Violão' }],
      conducaoId: null,
    });
    expect(form.blocos?.[0].musicas[0].tomOverride).toBeUndefined();
  });

  it('envia quem conduz só enquanto a pessoa estiver na equipe da música', () => {
    const musicas = [
      { ...novaMusicaDoRascunho(musica(10), []), conducaoId: 1 },
      { ...novaMusicaDoRascunho(musica(11), []), conducaoId: 2 },
      { ...novaMusicaDoRascunho(musica(12), []), conducaoId: 9 },
    ];
    const r = rascunhoBase({ musicas, equipe: [vocal(1), violao(2)] });

    expect(musicas.map((m) => conducaoDaMusica(r, m))).toEqual([1, 2, null]);
    expect(paraRepertorioForm(r).blocos?.[0].musicas.map((m) => m.conducaoId)).toEqual([1, 2, null]);
  });

  it('envia textos vazios (para limpar) e usa a equipe de cada música no modo por música', () => {
    const r = rascunhoBase({
      modo: 'por_musica',
      musicas: [1, 2].map((id) => novaMusicaDoRascunho(musica(id), [])),
      equipePorMusica: { 1: [vocal(1), violao(2)], 2: [vocal(3)] },
    });

    const form = paraRepertorioForm(r);
    const [primeira, segunda] = form.blocos![0].musicas;

    expect(form.aviso).toBe('');
    expect(form.localCulto).toBe('');
    expect(form.paletaCores).toEqual([]);
    expect(primeira.musicos).toEqual([{ usuarioId: 2, instrumento: 'Violão' }]);
    expect(segunda).toEqual(jasmine.objectContaining({ cantores: [3], musicos: [] }));
  });

  it('troca a versão: o tom acompanha a versão, salvo se foi mudado à mão, e só envia versaoId fora da principal', () => {
    const versoes = [
      { id: 7, nome: 'Original', principal: true, tom: 'G' },
      { id: 8, nome: 'Tom da Ana', principal: false, tom: 'A' },
    ] as Musica['versoes'];
    const base = novaMusicaDoRascunho(musica(1, { versoes }), []);
    const naVersao = comVersao(base, 8);
    const mudadoAMao = comVersao({ ...base, tom: 'C' }, 8);
    const voltou = comVersao(naVersao, 7);

    expect(naVersao).toEqual(jasmine.objectContaining({ versaoId: 8, tom: 'A', tomPadrao: 'A' }));
    expect(mudadoAMao).toEqual(jasmine.objectContaining({ versaoId: 8, tom: 'C', tomPadrao: 'A' }));
    expect(voltou).toEqual(jasmine.objectContaining({ versaoId: null, tom: 'G', tomPadrao: 'G' }));

    const [semMudanca, comTom, principal] = paraRepertorioForm(
      rascunhoBase({ musicas: [naVersao, { ...mudadoAMao, musicaId: 2 }, { ...voltou, musicaId: 3 }] }),
    ).blocos![0].musicas;
    expect(semMudanca).toEqual(jasmine.objectContaining({ versaoId: 8, tomOverride: undefined }));
    expect(comTom).toEqual(jasmine.objectContaining({ versaoId: 8, tomOverride: 'C' }));
    expect(principal.versaoId).toBeUndefined();
  });
});

describe('nova-escala.dominio · abrir e copiar escalas', () => {
  const tipos: TipoCulto[] = [
    { id: 1, nome: 'Culto da Manhã', horario: '10:00', diasSemana: [0], igrejaId: 5 },
  ];
  const membro = (id: number) => ({ id, nome: `Pessoa ${id}`, email: '' });
  const repertorio = (
    equipes: Record<number, { cantores: number[]; musicos: [number, string][] }>,
  ): Repertorio =>
    ({
      id: 30,
      nome: 'Culto da Manhã',
      dataCulto: '29/11/2026',
      horario: '10:00',
      horarioFim: '12:00',
      tipoCulto: 'Culto da Manhã',
      localCulto: 'Templo',
      aviso: 'Ensaio às 16h',
      paletaCores: [{ descricao: 'Camisa', cores: ['#2196F3'] }],
      pedirConfirmacao: true,
      status: 'aprovado',
      igrejaId: 5,
      musicasIds: [],
      criadoEm: '',
      blocos: [
        {
          id: 1,
          nome: 'Solo',
          descricao: 'Larissa',
          ordem: 0,
          musicas: Object.entries(equipes).map(([id, equipe]) => ({
            ...musica(Number(id)),
            tomOverride: Number(id) === 2 ? 'D' : null,
            cantores: equipe.cantores.map(membro),
            musicos: equipe.musicos.map(([uid, instrumento]) => ({ ...membro(uid), instrumento })),
          })),
        },
      ],
    }) as Repertorio;

  it('deduz o modo "mesma equipe" quando todas as músicas têm a mesma gente', () => {
    const r = rascunhoDeRepertorio(
      repertorio({ 1: { cantores: [1], musicos: [[2, 'Violão']] }, 2: { cantores: [1], musicos: [[2, 'Violão']] } }),
      tipos,
    );

    expect(r.modo).toBe('mesma');
    expect(r.equipe).toEqual([vocal(1), violao(2)]);
    expect(r).toEqual(jasmine.objectContaining({
      repertorioId: 30,
      tipoCultoId: 1,
      dataCulto: '2026-11-29',
      nome: '',
      pedirConfirmacao: true,
      paleta: [{ descricao: 'Camisa', cores: ['#2196F3'] }],
    }));
    expect(r.musicas[1]).toEqual(jasmine.objectContaining({ tom: 'D', tomPadrao: 'G', blocoDescricao: 'Larissa' }));
  });

  it('usa o modo por música quando as equipes são diferentes e normaliza Voz/Cantor para Vocal', () => {
    const r = rascunhoDeRepertorio(
      repertorio({ 1: { cantores: [1], musicos: [[2, 'Violão']] }, 2: { cantores: [], musicos: [[3, 'Voz']] } }),
      tipos,
    );

    expect(r.modo).toBe('por_musica');
    expect(r.equipePorMusica[2]).toEqual([vocal(3)]);
  });

  it('abre a escala com quem conduz cada música e devolve no payload', () => {
    const origem = repertorio({ 1: { cantores: [1], musicos: [[2, 'Violão']] }, 2: { cantores: [1], musicos: [[2, 'Violão']] } });
    origem.blocos![0].musicas[1].conducao = { id: 2, nome: 'Bruno' };

    const r = rascunhoDeRepertorio(origem, tipos);

    expect(r.musicas.map((m) => m.conducaoId)).toEqual([null, 2]);
    expect(paraRepertorioForm(r).blocos?.[0].musicas.map((m) => m.conducaoId)).toEqual([null, 2]);
  });

  it('preserva a descrição do bloco ao montar o payload de novo', () => {
    const r = rascunhoDeRepertorio(repertorio({ 1: { cantores: [1], musicos: [] } }), tipos);

    expect(paraRepertorioForm(r).blocos?.[0]).toEqual(jasmine.objectContaining({ nome: 'Solo', descricao: 'Larissa' }));
  });

  it('copia só o que foi marcado e sugere a próxima data do culto', () => {
    const origem = repertorio({ 1: { cantores: [1], musicos: [[2, 'Violão']] } });

    const r = rascunhoCopiadoDe(
      origem,
      { detalhes: true, paleta: true, equipe: true, musicas: false },
      tipos,
      '2026-12-01',
    );

    expect(r).toEqual(jasmine.objectContaining({
      origem: 'copia',
      repertorioId: null,
      tipoCultoNome: 'Culto da Manhã',
      dataCulto: '2026-12-06',
      horario: '10:00',
      aviso: 'Ensaio às 16h',
      paleta: [{ descricao: 'Camisa', cores: ['#2196F3'] }],
      equipe: [vocal(1), violao(2)],
      musicas: [],
    }));
    expect(r.copiadaDe).toContain('Culto da Manhã');
  });

  it('sem copiar as músicas, junta uma equipe que variava por música', () => {
    const origem = repertorio({
      1: { cantores: [1], musicos: [[2, 'Violão']] },
      2: { cantores: [3], musicos: [] },
    });

    const r = rascunhoCopiadoDe(
      origem,
      { detalhes: false, paleta: false, equipe: true, musicas: false },
      tipos,
      '2026-12-01',
    );

    expect(r.modo).toBe('mesma');
    expect(r.equipe.map((m) => m.usuarioId)).toEqual([1, 2, 3]);
    expect(r.tipoCultoNome).toBe('');
  });
});

describe('nova-escala.dominio · checklist da revisão', () => {
  const contexto = (extra: Partial<ContextoAlertas> = {}): ContextoAlertas => ({
    hoje: '2026-12-01',
    membros: new Map([
      [1, { usuarioId: 1, nome: 'Ana', primeiroNome: 'Ana', iniciais: 'A', avatar: null, funcoes: ['Vocal'] }],
      [2, { usuarioId: 2, nome: 'Bruno', primeiroNome: 'Bruno', iniciais: 'B', avatar: null, funcoes: ['Violão'] }],
    ]),
    disponibilidade: new Map(),
    uso: new Map(),
    escalasExistentes: [],
    ...extra,
  });

  it('bloqueia o envio sem músicas e avisa que ninguém foi escalado', () => {
    const alertas = calcularAlertas(rascunhoBase(), contexto());

    expect(alertas.map((a) => [a.nivel, a.etapa])).toEqual([
      ['bloqueio', 1],
      ['aviso', 2],
    ]);
  });

  it('marca indisponível como grave e conflito no dia como aviso', () => {
    const r = rascunhoBase({
      musicas: [novaMusicaDoRascunho(musica(1), [])],
      equipe: [vocal(1), violao(2)],
    });
    const alertas = calcularAlertas(
      r,
      contexto({
        disponibilidade: new Map([
          [1, { usuarioId: 1, status: 'indisponivel', motivo: 'Viagem', detalhe: '05/12 a 08/12', escalasNoPeriodo: 0, ultimaEscala: null }],
          [2, { usuarioId: 2, status: 'escalado_no_dia', motivo: null, detalhe: 'Culto Jovem · 19:30', escalasNoPeriodo: 0, ultimaEscala: null }],
        ]),
      }),
    );

    expect(alertas).toEqual([
      jasmine.objectContaining({ nivel: 'grave', etapa: 2, texto: jasmine.stringMatching('Ana está indisponível') }),
      jasmine.objectContaining({ nivel: 'aviso', etapa: 2, texto: jasmine.stringMatching('Bruno já está escalado') }),
    ]);
  });

  it('avisa de música tocada nas últimas duas semanas ou já agendada, e de escala duplicada', () => {
    const r = rascunhoBase({
      repertorioId: null,
      musicas: [1, 2, 3].map((id) => novaMusicaDoRascunho(musica(id), [])),
      equipe: [vocal(1)],
    });

    const alertas = calcularAlertas(
      r,
      contexto({
        uso: new Map([
          [1, { musicaId: 1, ultimaVez: '2026-11-29', proximaVez: null, vezesNoPeriodo: 3 }],
          [2, { musicaId: 2, ultimaVez: '2026-09-01', proximaVez: '2026-12-13', vezesNoPeriodo: 1 }],
          [3, { musicaId: 3, ultimaVez: '2026-10-01', proximaVez: null, vezesNoPeriodo: 1 }],
        ]),
        escalasExistentes: [{ id: 99, tipoCulto: 'Culto da Manhã', dataCulto: '2026-12-06' }],
      }),
    );

    const textos = alertas.map((a) => a.texto);
    expect(textos).toContain('Já existe uma escala deste culto nesta data.');
    expect(textos).toContain('“Música 1” foi tocada há 1 semana.');
    expect(textos).toContain('“Música 2” já está na escala de 13/12.');
    expect(textos.some((t) => t.includes('Música 3'))).toBeFalse();
    expect(alertas.every((a) => a.nivel === 'aviso')).toBeTrue();
  });

  it('não acusa duplicidade da própria escala em edição e avisa de data passada', () => {
    const r = rascunhoBase({
      repertorioId: 99,
      dataCulto: '2026-11-22',
      musicas: [novaMusicaDoRascunho(musica(1), [])],
      equipe: [vocal(1)],
    });

    const alertas = calcularAlertas(
      r,
      contexto({ escalasExistentes: [{ id: 99, tipoCulto: 'Culto da Manhã', dataCulto: '2026-11-22' }] }),
    );

    expect(alertas.map((a) => a.texto)).toEqual(['A data escolhida já passou.']);
  });

  it('no modo por música, música sem equipe é grave', () => {
    const r = rascunhoBase({
      modo: 'por_musica',
      musicas: [1, 2].map((id) => novaMusicaDoRascunho(musica(id), [])),
      equipePorMusica: { 1: [vocal(1)], 2: [] },
    });

    const alertas = calcularAlertas(r, contexto());

    expect(alertas).toEqual([
      jasmine.objectContaining({ nivel: 'grave', etapa: 2, texto: '“Música 2” está sem equipe.' }),
    ]);
  });
});
