import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { EscalacaoService } from '../../../services/escalacao.service';
import { SubstitutoSugerido } from '../../../models';
import { Substituicao, SubstituirFolhaComponent } from './substituir-folha.component';

const resposta = <T>(data: T) => ({ data, sucesso: true, mensagem: 'OK', timestamp: '' });

const sugestao = (parcial: Partial<SubstitutoSugerido> & Pick<SubstitutoSugerido, 'usuarioId' | 'nome'>): SubstitutoSugerido => ({
  avatar: null,
  funcao: 'Violonista',
  instrumentos: ['Violão'],
  funcoes: ['Violão'],
  status: 'disponivel',
  motivo: null,
  detalhe: null,
  escalasNoPeriodo: 0,
  ultimaEscala: null,
  ...parcial,
});

describe('SubstituirFolhaComponent', () => {
  let escalacoes: jasmine.SpyObj<EscalacaoService>;

  beforeEach(() => {
    escalacoes = jasmine.createSpyObj<EscalacaoService>('EscalacaoService', ['getSubstitutos', 'substituir']);
    escalacoes.getSubstitutos.and.returnValue(of(resposta([
      sugestao({ usuarioId: 10, nome: 'Duda Alves', escalasNoPeriodo: 2, ultimaEscala: '2026-11-24' }),
      sugestao({ usuarioId: 11, nome: 'Edu Reis', status: 'indisponivel', motivo: 'Viagem', detalhe: '04/12 a 08/12' }),
    ])));
    TestBed.configureTestingModule({
      imports: [SubstituirFolhaComponent],
      providers: [{ provide: EscalacaoService, useValue: escalacoes }],
    });
  });

  function abrir() {
    const fixture = TestBed.createComponent(SubstituirFolhaComponent);
    fixture.componentRef.setInput('repertorioId', 7);
    fixture.componentRef.setInput('pessoa', { usuarioId: 2, nome: 'Bia Lima', funcoes: ['Violão'] });
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const confirmar = () => Array.from(el.querySelectorAll('button')).find(b => b.classList.contains('btn-pri'))!;
    const escolher = (indice: number) => {
      (el.querySelectorAll('.candidato input')[indice] as HTMLInputElement).click();
      fixture.detectChanges();
    };
    return { fixture, el, confirmar, escolher };
  }

  it('lista os candidatos e só substitui depois de escolher um', () => {
    escalacoes.substituir.and.returnValue(of(resposta({ substituido: true, paraUsuarioId: 10 })));
    const { fixture, el, confirmar, escolher } = abrir();
    const trocas: Substituicao[] = [];
    fixture.componentInstance.substituido.subscribe(troca => trocas.push(troca));

    expect(escalacoes.getSubstitutos).toHaveBeenCalledOnceWith(7, 2);
    expect(el.textContent).toContain('Substituir Bia');
    expect(el.textContent).toContain('assume todas as músicas de Bia e recebe o pedido de presença');
    const primeiro = el.querySelector('.candidato')?.textContent ?? '';
    expect(primeiro).toContain('Duda Alves');
    expect(primeiro).toContain('Disponível');
    expect(primeiro).toContain('2 escalas no período · última escala 24/11');
    expect(confirmar().disabled).toBeTrue();

    escolher(0);
    expect(confirmar().textContent).toContain('Substituir por Duda');
    confirmar().click();

    expect(escalacoes.substituir).toHaveBeenCalledOnceWith(7, 2, 10);
    expect(trocas).toEqual([{ de: 'Bia Lima', para: 'Duda Alves' }]);
  });

  it('avisa quando o candidato está indisponível e mostra o erro do backend sem fechar', () => {
    const mensagem = 'Essa pessoa já está escalada neste repertório.';
    escalacoes.substituir.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 409, error: { mensagem } })),
    );
    const { fixture, el, confirmar, escolher } = abrir();
    const trocas: Substituicao[] = [];
    fixture.componentInstance.substituido.subscribe(troca => trocas.push(troca));

    escolher(1);
    expect(el.textContent).toContain('Edu marcou que não poderá nesta data (Viagem)');
    expect(el.textContent).toContain('Indisponível: Viagem');
    expect(confirmar().textContent).toContain('Substituir mesmo assim');
    confirmar().click();
    fixture.detectChanges();

    expect(el.querySelector('[role="alert"]')?.textContent).toContain(mensagem);
    expect(trocas).toEqual([]);
  });

  it('fecha com ESC e com o clique no fundo, mas não durante o envio', () => {
    const { fixture, el } = abrir();
    let fechamentos = 0;
    fixture.componentInstance.fechar.subscribe(() => fechamentos++);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    (el.querySelector('.fundo') as HTMLElement).click();
    (el.querySelector('.folha') as HTMLElement).click();
    expect(fechamentos).toBe(2);

    fixture.componentInstance.salvando.set(true);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(fechamentos).toBe(2);
  });
});
