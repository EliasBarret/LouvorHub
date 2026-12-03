import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { of, Subject } from 'rxjs';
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

describe('RepertorioDetailComponent', () => {
  function abrir(opcoes: { perfil?: Perfil; status?: StatusPresenca; repertorio?: Partial<Repertorio> }) {
    const { perfil = 'Musico', status = 'pendente' } = opcoes;
    const remocao = new Subject<void>();
    const deleteRepertorio = jasmine.createSpy('deleteRepertorio').and.returnValue(remocao);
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
            deleteRepertorio,
          },
        },
        { provide: EscalacaoService, useValue: { getDetalheEscalacao: () => of(resposta(detalhe(status))) } },
      ],
    });
    const fixture = TestBed.createComponent(RepertorioDetailComponent);
    fixture.detectChanges();
    return { el: fixture.nativeElement as HTMLElement, fixture, deleteRepertorio, remocao };
  }

  it('mostra a presença e a paleta antes das músicas escaladas', () => {
    const { el } = abrir({});
    const presenca = el.querySelector('app-presenca-card')!;
    const escalacao = el.querySelector('.escalacao-card')!;

    expect(presenca.textContent).toContain('Você pode participar?');
    expect(el.querySelector('app-paleta-cores-card')?.textContent).toContain('azul');
    expect(presenca.compareDocumentPosition(escalacao) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('esconde o conheço/não conheço de quem recusou a presença', () => {
    const { el } = abrir({ status: 'recusado' });

    expect(el.querySelector('app-presenca-card')?.textContent).toContain('Você não poderá participar');
    expect(el.querySelector('.escalacao-card')).toBeNull();
  });

  it('não pede presença a sonoplasta nem em escalas que não a pedem', () => {
    expect(abrir({ perfil: 'Sonoplasta' }).el.querySelector('app-presenca-card')).toBeNull();
    TestBed.resetTestingModule();

    const { el: semPedido } = abrir({ repertorio: { pedirConfirmacao: false, paletaCores: null } });
    expect(semPedido.querySelector('app-presenca-card')).toBeNull();
    expect(semPedido.querySelector('app-paleta-cores-card')).toBeNull();
    expect(semPedido.querySelector('.escalacao-card')).not.toBeNull();
  });

  for (const perfil of ['ADM', 'Pastor', 'Ministro', 'Musico', 'Cantor', 'Sonoplasta'] as const) {
    it(`aplica a permissão de exclusão para ${perfil}`, () => {
      const { el } = abrir({ perfil });
      expect(!!el.querySelector('.btn-excluir')).toBe(['ADM', 'Pastor', 'Ministro'].includes(perfil));
    });
  }

  it('não exclui ao cancelar e só volta à lista depois da exclusão confirmada', () => {
    const { el, fixture, deleteRepertorio, remocao } = abrir({ perfil: 'Ministro' });
    const confirmar = spyOn(window, 'confirm').and.returnValues(false, true);
    const navegar = spyOn(TestBed.inject(Router), 'navigateByUrl');
    const botao = el.querySelector<HTMLButtonElement>('.btn-excluir')!;
    botao.click();
    expect(confirmar).toHaveBeenCalledWith(jasmine.stringContaining('Culto Celebração'));
    expect(deleteRepertorio).not.toHaveBeenCalled();

    botao.click();
    fixture.detectChanges();
    expect(botao.disabled).toBeTrue();
    botao.click();
    expect(deleteRepertorio).toHaveBeenCalledOnceWith(7);
    expect(navegar).not.toHaveBeenCalled();
    remocao.next();
    expect(navegar).toHaveBeenCalledWith('/repertorios', { replaceUrl: true });
  });

  it('mantém a escala aberta e mostra a mensagem da API se a exclusão falhar', () => {
    const { el, fixture, remocao } = abrir({ perfil: 'Pastor' });
    spyOn(window, 'confirm').and.returnValue(true);
    const navegar = spyOn(TestBed.inject(Router), 'navigateByUrl');
    const botao = el.querySelector<HTMLButtonElement>('.btn-excluir')!;
    botao.click();
    remocao.error(new HttpErrorResponse({ status: 404, error: { mensagem: 'Escala não encontrada.' } }));
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Escala não encontrada.');
    expect(botao.disabled).toBeFalse();
    expect(navegar).not.toHaveBeenCalled();
  });
});
