import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { EscalacaoService } from '../../services/escalacao.service';
import { MockApiService } from '../../services/mock-api.service';
import { DetalheEscalacao, Musica, Perfil, Repertorio, StatusPresenca, Usuario } from '../../models';
import { RepertorioDetailComponent } from './repertorio-detail.component';

const resposta = <T>(data: T) => ({ data, sucesso: true, mensagem: 'OK', timestamp: '' });

const repertorio = (parcial: Partial<Repertorio> = {}) =>
  ({
    id: 7,
    nome: 'Culto Celebração',
    dataCulto: '06/12/2026',
    horario: '18:00',
    tipoCulto: 'Celebração',
    status: 'aprovado',
    musicasIds: [1],
    musicas: [],
    blocos: [],
    pedirConfirmacao: true,
    paletaCores: [{ descricao: 'Camisa', cores: ['#2196F3'] }],
    ...parcial,
  }) as Repertorio;

function detalhe(statusPresenca: StatusPresenca): DetalheEscalacao {
  const musica = { id: 1, titulo: 'Rio de vida', tom: 'G', tomFeminino: '' } as Musica;
  return {
    repertorio: repertorio(),
    escalacaoMusico: {
      id: 5,
      repertorioId: 7,
      usuarioId: 1,
      statusPresenca,
      motivoRecusa: statusPresenca === 'recusado' ? 'Viagem' : null,
      respondidoEm: null,
      musicasEscaladas: [],
    },
    musicasComConfirmacao: [{ musica, instrumento: 'Violão', confirmacao: 'pendente' }],
  };
}

describe('RepertorioDetailComponent - presença e paleta', () => {
  function abrir(opcoes: { perfil?: Perfil; status?: StatusPresenca; repertorio?: Partial<Repertorio> }) {
    const { perfil = 'Musico', status = 'pendente' } = opcoes;
    TestBed.configureTestingModule({
      imports: [RepertorioDetailComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '7' }) } } },
        {
          provide: MockApiService,
          useValue: {
            getUsuarioLogado: () => of(resposta({ id: 1, nome: 'Pedro Lima', perfil } as Usuario)),
            getTags: () => of(resposta([])),
            getRepertorioById: () => of(resposta(repertorio(opcoes.repertorio))),
          },
        },
        { provide: EscalacaoService, useValue: { getDetalheEscalacao: () => of(resposta(detalhe(status))) } },
      ],
    });
    const fixture = TestBed.createComponent(RepertorioDetailComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('mostra a presença e a paleta antes das músicas escaladas', () => {
    const el = abrir({});
    const presenca = el.querySelector('app-presenca-card')!;
    const escalacao = el.querySelector('.escalacao-card')!;

    expect(presenca.textContent).toContain('Você pode participar?');
    expect(el.querySelector('app-paleta-cores-card')?.textContent).toContain('azul');
    expect(presenca.compareDocumentPosition(escalacao) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('esconde o conheço/não conheço de quem recusou a presença', () => {
    const el = abrir({ status: 'recusado' });

    expect(el.querySelector('app-presenca-card')?.textContent).toContain('Você não poderá participar');
    expect(el.querySelector('.escalacao-card')).toBeNull();
  });

  it('não pede presença a sonoplasta nem em escalas que não a pedem', () => {
    expect(abrir({ perfil: 'Sonoplasta' }).querySelector('app-presenca-card')).toBeNull();
    TestBed.resetTestingModule();

    const semPedido = abrir({ repertorio: { pedirConfirmacao: false, paletaCores: null } });
    expect(semPedido.querySelector('app-presenca-card')).toBeNull();
    expect(semPedido.querySelector('app-paleta-cores-card')).toBeNull();
    expect(semPedido.querySelector('.escalacao-card')).not.toBeNull();
  });
});
