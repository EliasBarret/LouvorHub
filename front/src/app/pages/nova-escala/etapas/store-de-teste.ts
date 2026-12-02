import { TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';
import { ApiResponse, DisponibilidadeMembro, MembroIgreja, Musica, Perfil, TipoCulto, UsoMusica } from '../../../models';
import { AuthService } from '../../../services/auth.service';
import { IgrejaService } from '../../../services/igreja.service';
import { IndisponibilidadeService } from '../../../services/indisponibilidade.service';
import { MusicaService } from '../../../services/musica.service';
import { RepertorioService } from '../../../services/repertorio.service';
import { TiposCultoService } from '../../../services/tipos-culto.service';
import { NovaEscalaStore } from '../nova-escala.store';

/** Apoio aos testes das etapas e folhas: um store de verdade, com serviços falsos. */

export const DATA_DA_ESCALA = '2026-12-06';

export const CULTO: TipoCulto = {
  id: 1,
  nome: 'Culto da Manhã',
  horario: '10:00',
  horarioFim: '12:00',
  diasSemana: [0],
  igrejaId: 5,
};

export const resposta = <T>(data: T): Observable<ApiResponse<T>> =>
  of({ data, sucesso: true, mensagem: '', timestamp: '' });

export const musicaDe = (id: number, extra: Partial<Musica> = {}): Musica => ({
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

const membroDe = (id: number, nome: string, instrumentos: string[], perfil: Perfil = 'Musico'): MembroIgreja => ({
  id,
  usuarioId: id,
  igrejaId: 5,
  perfil,
  usuario: {
    id,
    nome,
    primeiroNome: nome.split(' ')[0],
    email: '',
    iniciais: '',
    funcao: '',
    ministerio: '',
    avatar: null,
    perfil,
    instrumentos,
  },
});

/** Ana toca duas coisas, Bruno está indisponível na data, Carla só canta, Davi é sonoplasta e Elisa não tem instrumento. */
const MEMBROS = [
  membroDe(1, 'Ana Souza', ['Voz', 'Violão']),
  membroDe(2, 'Bruno Lima', ['Violão', 'Guitarra']),
  membroDe(3, 'Carla Dias', [], 'Cantor'),
  membroDe(4, 'Davi Rocha', [], 'Sonoplasta'),
  membroDe(5, 'Elisa Prado', []),
];

const BRUNO_INDISPONIVEL: DisponibilidadeMembro = {
  usuarioId: 2,
  status: 'indisponivel',
  motivo: 'Viagem',
  detalhe: '05/12 a 08/12',
  escalasNoPeriodo: 0,
  ultimaEscala: null,
};

export interface OpcoesDoStore {
  /** Resposta de `buscarMusicas`. */
  musicas?: Musica[];
  uso?: UsoMusica[];
}

/** Store já iniciado, com a escala do Culto da Manhã em 06/12/2026 (a única igreja do usuário é a 5). */
export function prepararStore(opcoes: OpcoesDoStore = {}) {
  const musicaService = jasmine.createSpyObj<MusicaService>('MusicaService', [
    'buscarMusicas',
    'createMusica',
    'getInstrumentos',
    'getUso',
  ]);
  musicaService.buscarMusicas.and.returnValue(resposta(opcoes.musicas ?? []));
  musicaService.getInstrumentos.and.returnValue(resposta(['Violão', 'Teclado']));
  musicaService.getUso.and.returnValue(resposta(opcoes.uso ?? []));

  TestBed.configureTestingModule({
    providers: [
      NovaEscalaStore,
      { provide: MusicaService, useValue: musicaService },
      { provide: AuthService, useValue: { getUsuarioLogado: () => ({ id: 7, perfil: 'Ministro' }) } },
      {
        provide: IgrejaService,
        useValue: {
          getIgrejasByUsuarioId: () => resposta([{ id: 5, nome: 'Sede' }]),
          getMembros: () => resposta(MEMBROS),
        },
      },
      { provide: TiposCultoService, useValue: { getAll: () => resposta([CULTO]) } },
      {
        provide: RepertorioService,
        useValue: { getRepertorios: () => resposta({ conteudo: [] }) },
      },
      { provide: IndisponibilidadeService, useValue: { getDisponibilidade: () => resposta([BRUNO_INDISPONIVEL]) } },
    ],
  });

  const store = TestBed.inject(NovaEscalaStore);
  store.iniciar();
  store.escolherCulto(CULTO);
  store.escolherData(DATA_DA_ESCALA);
  return { store, musicaService };
}

/** Texto visível do elemento, sem os nomes dos ícones (que são texto na fonte de ícones). */
const textoSemIcones = (elemento: Element): string => {
  const copia = elemento.cloneNode(true) as Element;
  copia.querySelectorAll('.material-icons-outlined').forEach((icone) => icone.remove());
  return (copia.textContent ?? '').replace(/\s+/g, ' ').trim();
};

/** Acha o botão cujo `aria-label` ou texto visível começa com o texto dado. */
export function botao(raiz: HTMLElement, texto: string): HTMLButtonElement {
  const achado = Array.from(raiz.querySelectorAll('button')).find(
    (b) => b.getAttribute('aria-label')?.startsWith(texto) || textoSemIcones(b).startsWith(texto),
  );
  if (!achado) throw new Error(`Botão não encontrado: ${texto}`);
  return achado;
}
