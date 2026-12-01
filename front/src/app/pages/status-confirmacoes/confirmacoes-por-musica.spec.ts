import {
  ConfirmacaoPorMusico,
  Musica,
  StatusConfirmacao,
  StatusPresenca,
  Usuario,
  VisaoGeralConfirmacoes,
} from '../../models';
import { montarConfirmacoesPorMusica } from './confirmacoes-por-musica';

const musica = (id: number, titulo: string): Musica => ({
  id,
  titulo,
  artista: '',
  tom: 'G',
  tomFeminino: '',
  bpm: 70,
  tags: [],
  tipos: [],
  linkYoutube: '',
  linkSpotify: '',
  observacoes: '',
  ultimoUso: null,
  criadoEm: '',
});

// A API não manda `iniciais` nem `primeiroNome` neste endpoint.
const usuario = (id: number, nome: string): Usuario => ({
  id,
  nome,
  email: '',
  funcao: '',
  ministerio: '',
  avatar: null,
  primeiroNome: '',
  iniciais: '',
});

const porMusico = (
  pessoa: Usuario,
  statusPresenca: StatusPresenca,
  musicas: [Musica, StatusConfirmacao][],
): ConfirmacaoPorMusico => ({
  usuario: pessoa,
  statusPresenca,
  musicasComConfirmacao: musicas.map(([m, confirmacao]) => ({ musica: m, instrumento: 'Violão', confirmacao })),
});

const visao = (pedirConfirmacao: boolean, lista: ConfirmacaoPorMusico[]): VisaoGeralConfirmacoes => ({
  repertorioId: 1,
  pedirConfirmacao,
  totalMusicos: lista.length,
  totalConhecem: 0,
  totalNaoConhecem: 0,
  totalPendentes: 0,
  porMusico: lista,
});

describe('confirmações por música', () => {
  const rio = musica(1, 'Rio de vida');
  const vitorioso = musica(2, 'Vitorioso És');
  const ana = usuario(1, 'Ana Souza');
  const bia = usuario(2, 'Bia Lima');
  const caio = usuario(3, 'Caio Reis');

  it('quem recusou a presença não pesa nas pendências nem no risco da música', () => {
    const [primeira, segunda] = montarConfirmacoesPorMusica(
      visao(true, [
        porMusico(ana, 'confirmado', [[rio, 'conhece'], [vitorioso, 'conhece']]),
        porMusico(bia, 'recusado', [[rio, 'pendente'], [vitorioso, 'nao_conhece']]),
        porMusico(caio, 'pendente', [[vitorioso, 'pendente']]),
      ]),
    );

    expect(primeira).toEqual(jasmine.objectContaining({
      musicaId: 1, risco: 'ok', totalConhece: 1, totalPendente: 0, totalRecusaram: 1, semEquipe: false,
    }));
    expect(primeira.confirmacoes.map(c => [c.primeiroNome, c.recusou])).toEqual([['Ana', false], ['Bia', true]]);
    expect(segunda).toEqual(jasmine.objectContaining({
      musicaId: 2, risco: 'atencao', totalNaoConhece: 0, totalPendente: 1, totalRecusaram: 1,
    }));
  });

  it('só considera a recusa quando a escala pede confirmação de presença', () => {
    const [entrada] = montarConfirmacoesPorMusica(visao(false, [porMusico(bia, 'recusado', [[rio, 'nao_conhece']])]));

    expect(entrada).toEqual(jasmine.objectContaining({ risco: 'critico', totalNaoConhece: 1, totalRecusaram: 0 }));
    expect(entrada.confirmacoes[0].recusou).toBeFalse();
  });

  it('deriva iniciais e primeiro nome do nome, avisa quando todos recusaram e segue a ordem do repertório', () => {
    const resultado = montarConfirmacoesPorMusica(
      visao(true, [porMusico(bia, 'recusado', [[rio, 'pendente'], [vitorioso, 'pendente']])]),
      [{ id: 2 }, { id: 1 }],
    );

    expect(resultado.map(m => m.musicaId)).toEqual([2, 1]);
    expect(resultado[0].confirmacoes[0]).toEqual(jasmine.objectContaining({ iniciais: 'BL', primeiroNome: 'Bia' }));
    expect(resultado[0]).toEqual(jasmine.objectContaining({ semEquipe: true, risco: 'ok' }));
  });
});
