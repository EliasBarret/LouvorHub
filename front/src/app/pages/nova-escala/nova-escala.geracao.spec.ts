import { ParametrosGeracaoInfo, SugestaoEscala } from '../../models';
import {
  BaseDaSugestao,
  aplicarSugestao,
  configDaSugestao,
  configInicial,
  opcoesParaMembro,
  opcoesParaMusica,
  penalizarEscolhas,
  rascunhoDeSugestao,
  resumoDaSugestao,
  trocarMembroSugerido,
  trocarMusicaSugerida,
} from './nova-escala.geracao';
import { paraRepertorioForm, rascunhoVazio } from './nova-escala.dominio';

const sugestao: SugestaoEscala = {
  musicas: [
    { musicaId: 1, titulo: 'Aclame ao Senhor', artista: 'DT', tom: 'G', momento: 'Abertura', motivos: ['Não tocada há 9 semanas'], alternativas: [] },
    { musicaId: 4, titulo: 'Rendido Estou', artista: 'Zoe', tom: 'C', momento: 'Adorações', motivos: ['Não tocada há 5 semanas'], alternativas: [] },
  ],
  equipe: [
    { usuarioId: 3, nome: 'Ana', funcao: 'Vocal', motivos: ['2 escalas em 3 meses'], alternativas: [] },
    { usuarioId: 5, nome: 'Caio', funcao: 'Violão', motivos: ['Única opção disponível para violão nesta data'], alternativas: [] },
  ],
  avisos: [],
  poucoHistorico: false,
  parametros: {
    data: '2026-12-13',
    estrategiaEquipe: 'equilibrada',
    estrategiaMusicas: 'rodizio',
    vagas: { Vocal: 1, 'Violão': 1 },
    momentos: { Abertura: 1, 'Adorações': 1 },
    evitarSemanas: 3,
    periodoMeses: 3,
  },
};

const base: BaseDaSugestao = {
  igrejaId: 5,
  tipoCultoId: 1,
  tipoCultoNome: 'Culto da Manhã',
  horario: '10:00',
  horarioFim: '12:00',
  pedirConfirmacao: true,
};

describe('nova-escala.geracao', () => {
  it('transforma a sugestão num rascunho automático, na mesma equipe para todas as músicas', () => {
    const r = rascunhoDeSugestao(sugestao, base);

    expect(r.origem).toBe('automatica');
    expect(r.dataCulto).toBe('2026-12-13');
    expect(r.modo).toBe('mesma');
    expect(r.musicas.map((m) => [m.musicaId, m.momento, m.tom])).toEqual([
      [1, 'Abertura', 'G'],
      [4, 'Adorações', 'C'],
    ]);
    expect(r.equipe).toEqual([
      { usuarioId: 3, funcao: 'Vocal' },
      { usuarioId: 5, funcao: 'Violão' },
    ]);
    expect(r.motivos.musicas[1]).toEqual(['Não tocada há 9 semanas']);
    expect(r.motivos.equipe[5]).toEqual(['Única opção disponível para violão nesta data']);
  });

  it('o rascunho gerado vira o mesmo payload do assistente', () => {
    const form = paraRepertorioForm(rascunhoDeSugestao(sugestao, base));

    expect(form.blocos?.map((b) => [b.nome, b.musicas.map((m) => m.musicaId)])).toEqual([
      ['Abertura', [1]],
      ['Adorações', [4]],
    ]);
    expect(form.blocos?.[0].musicas[0]).toEqual({
      musicaId: 1,
      tomOverride: undefined,
      cantores: [3],
      musicos: [{ usuarioId: 5, instrumento: 'Violão' }],
      conducaoId: null,
    });
  });

  it('troca uma música mantendo o momento e a posição, sem aceitar repetida', () => {
    const r = rascunhoDeSugestao(sugestao, base);
    const alternativa = { musicaId: 9, titulo: 'Atos 2', artista: 'GR', tom: 'A', motivos: ['Não tocada há 12 semanas'] };

    const trocada = trocarMusicaSugerida(r, 1, alternativa);

    expect(trocada.musicas.map((m) => [m.musicaId, m.momento, m.tom])).toEqual([
      [9, 'Abertura', 'A'],
      [4, 'Adorações', 'C'],
    ]);
    expect(trocada.motivos.musicas[9]).toEqual(['Não tocada há 12 semanas']);
    expect(trocada.motivos.musicas[1]).toBeUndefined();
    expect(trocarMusicaSugerida(r, 1, { ...alternativa, musicaId: 4 })).toBe(r);
  });

  it('troca uma pessoa mantendo a função e atualiza os motivos', () => {
    const r = rascunhoDeSugestao(sugestao, base);

    const trocada = trocarMembroSugerido(r, 5, { usuarioId: 12, nome: 'Jonas', motivos: ['0 escalas em 3 meses'] });

    expect(trocada.equipe).toEqual([
      { usuarioId: 3, funcao: 'Vocal' },
      { usuarioId: 12, funcao: 'Violão' },
    ]);
    expect(trocada.motivos.equipe[12]).toEqual(['0 escalas em 3 meses']);
    expect(trocada.motivos.equipe[5]).toBeUndefined();
    expect(trocarMembroSugerido(r, 5, { usuarioId: 3, nome: 'Ana', motivos: [] })).toBe(r);
  });

  it('"gerar outra sugestão" pede para evitar o que está no rascunho', () => {
    expect(penalizarEscolhas(rascunhoDeSugestao(sugestao, base))).toEqual({
      musicaIds: [1, 4],
      usuarioIds: [3, 5],
    });
  });

  describe('aplicarSugestao', () => {
    it('troca músicas e equipe e preserva o que o ministro já preencheu', () => {
      const atual = {
        ...rascunhoVazio(),
        igrejaId: 5,
        tipoCultoId: 1,
        tipoCultoNome: 'Culto da Manhã',
        horario: '09:30',
        horarioFim: '11:30',
        nome: 'Ceia do Senhor',
        aviso: 'Trazer o violão',
        pedirConfirmacao: false,
        paleta: [{ descricao: 'Homens', cores: ['#FFFFFF'] }],
        modo: 'por_musica' as const,
        equipePorMusica: { 7: [{ usuarioId: 9, funcao: 'Vocal' }] },
      };

      const r = aplicarSugestao(atual, sugestao, base);

      expect(r.origem).toBe('automatica');
      expect(r.modo).toBe('mesma');
      expect(r.equipePorMusica).toEqual({});
      expect(r.musicas.map((m) => m.musicaId)).toEqual([1, 4]);
      expect(r.equipe.map((m) => m.usuarioId)).toEqual([3, 5]);
      expect([r.nome, r.aviso, r.pedirConfirmacao, r.paleta.length]).toEqual(['Ceia do Senhor', 'Trazer o violão', false, 1]);
      expect([r.horario, r.horarioFim]).toEqual(['09:30', '11:30']);
      expect(r.sugestao).toBe(sugestao);
    });

    it('usa os horários do culto escolhido quando o culto muda', () => {
      const atual = { ...rascunhoVazio(), tipoCultoId: 2, horario: '19:00', horarioFim: '21:00' };

      const r = aplicarSugestao(atual, sugestao, base);

      expect([r.tipoCultoNome, r.horario, r.horarioFim]).toEqual(['Culto da Manhã', '10:00', '12:00']);
    });
  });

  describe('trocas', () => {
    const comAlternativas: SugestaoEscala = {
      ...sugestao,
      musicas: [
        {
          ...sugestao.musicas[0],
          alternativas: [
            { musicaId: 9, titulo: 'Atos 2', artista: 'GR', tom: 'A', motivos: ['12 semanas'] },
            { musicaId: 4, titulo: 'Rendido Estou', artista: 'Zoe', tom: 'C', motivos: [] },
          ],
        },
        {
          ...sugestao.musicas[1],
          alternativas: [{ musicaId: 11, titulo: 'Grande é o Senhor', artista: 'DT', tom: 'D', motivos: ['8 semanas'] }],
        },
      ],
      equipe: [
        {
          ...sugestao.equipe[0],
          alternativas: [{ usuarioId: 8, nome: 'Bia', motivos: ['0 escalas em 3 meses'] }],
        },
        sugestao.equipe[1],
      ],
    };

    it('oferece as alternativas do mesmo momento, sem as músicas que já estão na escala', () => {
      const r = rascunhoDeSugestao(comAlternativas, base);

      expect(opcoesParaMusica(r, 1).map((o) => o.musicaId)).toEqual([9]);
      expect(opcoesParaMusica(r, 4).map((o) => o.musicaId)).toEqual([11]);
    });

    it('depois de trocar, a música original continua disponível para desfazer', () => {
      const r = rascunhoDeSugestao(comAlternativas, base);
      const trocada = trocarMusicaSugerida(r, 1, comAlternativas.musicas[0].alternativas[0]);

      expect(trocada.musicas[0].musicaId).toBe(9);
      expect(opcoesParaMusica(trocada, 9).map((o) => o.musicaId)).toEqual([1]);
    });

    it('não oferece troca para músicas que não vieram da sugestão', () => {
      const r = rascunhoDeSugestao(comAlternativas, base);
      const comManual = {
        ...r,
        musicas: [...r.musicas, { musicaId: 50, titulo: 'Manual', artista: '', momento: 'Solo', tom: 'E', tomPadrao: 'E' }],
      };

      expect(opcoesParaMusica(comManual, 50)).toEqual([]);
      expect(opcoesParaMusica(rascunhoVazio(), 1)).toEqual([]);
    });

    it('oferece pessoas da mesma função e permite voltar para a sugerida', () => {
      const r = rascunhoDeSugestao(comAlternativas, base);

      expect(opcoesParaMembro(r, 3).map((o) => o.usuarioId)).toEqual([8]);
      const trocada = trocarMembroSugerido(r, 3, comAlternativas.equipe[0].alternativas[0]);
      expect(trocada.equipe[0]).toEqual({ usuarioId: 8, funcao: 'Vocal' });
      expect(opcoesParaMembro(trocada, 8).map((o) => o.usuarioId)).toEqual([3]);
      expect(opcoesParaMembro(r, 5)).toEqual([]);
    });
  });

  it('resumoDaSugestao agrupa músicas por momento e pessoas por função', () => {
    const resumo = resumoDaSugestao({
      ...sugestao,
      musicas: [
        sugestao.musicas[1],
        { ...sugestao.musicas[1], musicaId: 5, titulo: 'Quão Grande é o Meu Deus' },
        sugestao.musicas[0],
      ],
      equipe: [
        sugestao.equipe[0],
        sugestao.equipe[1],
        { ...sugestao.equipe[0], usuarioId: 8, nome: 'Bia' },
      ],
    });

    expect(resumo.musicas).toEqual([
      { momento: 'Adorações', titulos: ['Rendido Estou', 'Quão Grande é o Meu Deus'] },
      { momento: 'Abertura', titulos: ['Aclame ao Senhor'] },
    ]);
    expect(resumo.equipe).toEqual([
      { funcao: 'Vocal', nomes: ['Ana', 'Bia'] },
      { funcao: 'Violão', nomes: ['Caio'] },
    ]);
  });

  it('configDaSugestao devolve os parâmetros sem a data', () => {
    const config = configDaSugestao(sugestao);

    expect(config).toEqual({
      estrategiaEquipe: 'equilibrada',
      estrategiaMusicas: 'rodizio',
      vagas: { Vocal: 1, 'Violão': 1 },
      momentos: { Abertura: 1, 'Adorações': 1 },
      evitarSemanas: 3,
      periodoMeses: 3,
    });
    expect('data' in config).toBeFalse();
  });

  describe('configInicial', () => {
    const info: ParametrosGeracaoInfo = {
      funcoesDisponiveis: [{ funcao: 'Vocal', membros: 2 }],
      vagasPadrao: { Vocal: 2 },
      momentosPadrao: { Abertura: 1, 'Adorações': 3 },
      baseadoEm: null,
      preferencia: null,
      escalasDoCulto: 8,
      poucoHistorico: false,
    };

    it('usa a composição da última escala do culto quando não há padrão salvo', () => {
      const config = configInicial(info);

      expect(config).toEqual({
        estrategiaEquipe: 'equilibrada',
        estrategiaMusicas: 'rodizio',
        vagas: { Vocal: 2 },
        momentos: { Abertura: 1, 'Adorações': 3 },
        evitarSemanas: 3,
        periodoMeses: 3,
      });
      expect(config.vagas).not.toBe(info.vagasPadrao);
    });

    it('prefere o padrão salvo do culto', () => {
      const preferencia = {
        estrategiaEquipe: 'rodizio' as const,
        estrategiaMusicas: 'equilibrio' as const,
        vagas: { Vocal: 1 },
        momentos: { Solo: 1 },
        evitarSemanas: 5,
        periodoMeses: 6,
      };

      expect(configInicial({ ...info, preferencia })).toBe(preferencia);
    });
  });
});
