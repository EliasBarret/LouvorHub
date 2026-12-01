import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { EscalacaoService } from '../../services/escalacao.service';
import { MockApiService } from '../../services/mock-api.service';
import { RepertorioService } from '../../services/repertorio.service';
import { UsuarioService } from '../../services/usuario.service';
import { Musica, Perfil, Repertorio, Usuario, VisaoGeralConfirmacoes } from '../../models';
import { StatusConfirmacoesComponent } from './status-confirmacoes.component';

const resposta = <T>(data: T) => ({ data, sucesso: true, mensagem: 'OK', timestamp: '' });

const rio = { id: 1, titulo: 'Rio de vida', tom: 'G', tomFeminino: '' } as Musica;
const pessoa = (id: number, nome: string) =>
  ({ id, nome, email: '', funcao: 'Músico', ministerio: '', avatar: null, primeiroNome: '', iniciais: '' }) as Usuario;

const visao: VisaoGeralConfirmacoes = {
  repertorioId: 7,
  pedirConfirmacao: true,
  totalMusicos: 2,
  totalConhecem: 1,
  totalNaoConhecem: 0,
  totalPendentes: 0,
  presenca: { total: 2, confirmados: 1, pendentes: 0, recusados: 1 },
  porMusico: [
    {
      usuario: pessoa(1, 'Ana Souza'),
      statusPresenca: 'confirmado',
      musicasComConfirmacao: [{ musica: rio, instrumento: 'Violão', confirmacao: 'conhece' }],
    },
    {
      usuario: pessoa(2, 'Bia Lima'),
      statusPresenca: 'recusado',
      motivoRecusa: 'Viagem',
      musicasComConfirmacao: [{ musica: rio, instrumento: 'Cantor', confirmacao: 'pendente' }],
    },
  ],
};

describe('StatusConfirmacoesComponent - presença', () => {
  function abrir(perfil: Perfil) {
    TestBed.configureTestingModule({
      imports: [StatusConfirmacoesComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '7' }) } } },
        {
          provide: EscalacaoService,
          useValue: { getConfirmacoesRepertorio: () => of(resposta(visao)) },
        },
        {
          provide: RepertorioService,
          useValue: { getRepertorioById: () => of(resposta({ id: 7, nome: 'Culto', dataCulto: '06/12/2026', status: 'aprovado', musicas: [rio] } as unknown as Repertorio)) },
        },
        { provide: UsuarioService, useValue: { getUsuarioLogado: () => of(resposta({ ...pessoa(9, 'Logado'), perfil })) } },
        { provide: MockApiService, useValue: { getTags: () => of(resposta([])) } },
      ],
    });
    const fixture = TestBed.createComponent(StatusConfirmacoesComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('mostra a presença com as ações de gestão e não conta quem recusou como pendência', () => {
    const el = abrir('Ministro');

    expect(el.querySelector('app-presenca-secao')).not.toBeNull();
    expect(el.querySelector('app-presenca-secao')?.textContent).toContain('Substituir');
    expect(el.querySelector('.musica-risco-badge')?.textContent).toContain('Todos confirmaram');
    expect(el.querySelector('.musico-card.recusou .musico-recusa')?.textContent).toContain('Não poderá participar');
    expect(el.querySelector('.conf-avatar')?.textContent?.trim()).toBe('AS');
  });

  it('músico acompanha a presença sem ações, e sonoplasta não vê a presença', () => {
    const musico = abrir('Musico');
    expect(musico.querySelector('app-presenca-secao')).not.toBeNull();
    expect(musico.querySelector('app-presenca-secao button')).toBeNull();
    TestBed.resetTestingModule();

    const sonoplasta = abrir('Sonoplasta');
    expect(sonoplasta.querySelector('app-presenca-secao')).toBeNull();
    expect(sonoplasta.querySelector('.musico-recusa')).toBeNull();
    expect(sonoplasta.querySelector('.musica-risco-badge')?.textContent).toContain('Pendências');
  });
});
