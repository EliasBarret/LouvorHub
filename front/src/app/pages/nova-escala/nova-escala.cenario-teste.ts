import { EnvironmentProviders, Provider } from '@angular/core';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { DisponibilidadeMembro, Igreja, MembroIgreja, Musica, Repertorio, TipoCulto } from '../../models';
import { AuthService } from '../../services/auth.service';
import { IgrejaService } from '../../services/igreja.service';
import { IndisponibilidadeService } from '../../services/indisponibilidade.service';
import { MusicaService } from '../../services/musica.service';
import { RepertorioService } from '../../services/repertorio.service';
import { TiposCultoService } from '../../services/tipos-culto.service';
import { NovaEscalaStore } from './nova-escala.store';

/** Dados falsos que o store do assistente recebe dos serviços nos testes dos componentes. */
export interface CenarioDoAssistente {
  igrejas?: Igreja[];
  tipos?: TipoCulto[];
  membros?: MembroIgreja[];
  /** Escalas já realizadas (viram `store.anteriores()`). */
  anteriores?: Repertorio[];
  disponibilidade?: DisponibilidadeMembro[];
  /** Escala aberta para edição com `store.iniciar(escala.id)`. */
  escala?: Repertorio;
}

export const IGREJA_SEDE: Igreja = { id: 5, nome: 'Sede' };

export const CULTO_DA_MANHA: TipoCulto = {
  id: 1,
  nome: 'Culto da Manhã',
  horario: '10:00',
  horarioFim: '12:00',
  diasSemana: [0],
  igrejaId: 5,
};

export function provedoresDoAssistente(cenario: CenarioDoAssistente = {}): (Provider | EnvironmentProviders)[] {
  const { igrejas = [IGREJA_SEDE], tipos = [CULTO_DA_MANHA], membros = [], anteriores = [], disponibilidade = [] } =
    cenario;
  return [
    provideRouter([]),
    NovaEscalaStore,
    { provide: AuthService, useValue: { getUsuarioLogado: () => ({ id: 7, perfil: 'Ministro' }) } },
    {
      provide: IgrejaService,
      useValue: {
        getIgrejas: () => of({ data: igrejas }),
        getIgrejasByUsuarioId: () => of({ data: igrejas }),
        getMembros: () => of({ data: membros }),
      },
    },
    { provide: TiposCultoService, useValue: { getAll: () => of({ data: tipos }) } },
    { provide: MusicaService, useValue: { getInstrumentos: () => of({ data: [] }), getUso: () => of({ data: [] }) } },
    { provide: IndisponibilidadeService, useValue: { getDisponibilidade: () => of({ data: disponibilidade }) } },
    {
      provide: RepertorioService,
      useValue: {
        getRepertorios: () => of({ data: { conteudo: anteriores } }),
        getRepertorioById: () => of({ data: cenario.escala }),
      },
    },
  ];
}

export const musicaDeTeste = (id: number, extra: Partial<Musica> = {}): Musica => ({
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

export const membroDeTeste = (id: number, nome: string, instrumentos: string[] = []): MembroIgreja => ({
  id,
  usuarioId: id,
  igrejaId: 5,
  perfil: 'Musico',
  usuario: {
    id,
    nome,
    primeiroNome: nome.split(' ')[0],
    email: `membro${id}@teste.com`,
    iniciais: nome.split(' ').map((parte) => parte[0]).join(''),
    funcao: '',
    ministerio: '',
    avatar: null,
    perfil: 'Musico',
    instrumentos,
  },
});

/** Escala já realizada (datas no passado, em DD/MM/AAAA como vêm da API). */
export const escalaDeTeste = (id: number, extra: Partial<Repertorio> = {}): Repertorio => ({
  id,
  nome: `Culto ${id}`,
  dataCulto: '29/11/2020',
  tipoCulto: 'Culto da Manhã',
  igrejaId: 5,
  status: 'aprovado',
  musicasIds: [1, 2],
  criadoEm: '',
  ...extra,
});
