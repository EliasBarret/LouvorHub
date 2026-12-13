import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { EscalacaoService } from '../../../services/escalacao.service';
import { PresencaResposta, StatusPresenca } from '../../../models';
import { PresencaCardComponent, limiteDoDetalhe, montarMotivo } from './presenca-card.component';

const resposta = (parcial: Partial<PresencaResposta> = {}) => ({
  data: {
    repertorioId: 7,
    statusPresenca: 'confirmado' as StatusPresenca,
    motivoRecusa: null,
    respondidoEm: '2026-12-01T10:00:00.000Z',
    ...parcial,
  },
  sucesso: true,
  mensagem: 'OK',
  timestamp: '',
});

describe('motivo da recusa de presença', () => {
  it('monta o motivo com o rótulo e o detalhe digitado', () => {
    expect(montarMotivo('Viagem', '')).toBe('Viagem');
    expect(montarMotivo('Viagem', '  casamento da prima ')).toBe('Viagem · casamento da prima');
    expect(montarMotivo(null, 'plantão no hospital')).toBe('plantão no hospital');
    expect(montarMotivo('Outro', 'plantão no hospital')).toBe('plantão no hospital');
    expect(montarMotivo('Outro', '')).toBe('Outro');
    expect(montarMotivo(null, '   ')).toBeUndefined();
  });

  it('nunca passa dos 200 caracteres aceitos pela API', () => {
    const limite = limiteDoDetalhe('Compromisso familiar');
    expect(limite).toBe(200 - 'Compromisso familiar · '.length);
    expect(montarMotivo('Compromisso familiar', 'x'.repeat(limite))?.length).toBe(200);
    expect(montarMotivo('Compromisso familiar', 'x'.repeat(500))?.length).toBe(200);
    expect(limiteDoDetalhe('Outro')).toBe(200);
    expect(limiteDoDetalhe(null)).toBe(200);
  });
});

describe('PresencaCardComponent', () => {
  let escalacoes: jasmine.SpyObj<EscalacaoService>;

  beforeEach(() => {
    escalacoes = jasmine.createSpyObj<EscalacaoService>('EscalacaoService', ['responderPresenca']);
    TestBed.configureTestingModule({
      imports: [PresencaCardComponent],
      providers: [{ provide: EscalacaoService, useValue: escalacoes }],
    });
  });

  function criar(status: StatusPresenca, motivoRecusa: string | null = null) {
    const fixture = TestBed.createComponent(PresencaCardComponent);
    fixture.componentRef.setInput('repertorioId', 7);
    fixture.componentRef.setInput('status', status);
    fixture.componentRef.setInput('motivoRecusa', motivoRecusa);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const botao = (texto: string) =>
      Array.from(el.querySelectorAll('button')).find(b => b.textContent?.includes(texto));
    const clicar = (texto: string) => {
      botao(texto)?.click();
      fixture.detectChanges();
    };
    return { fixture, el, botao, clicar };
  }

  it('pendente: pergunta e confirma a presença com um toque', () => {
    escalacoes.responderPresenca.and.returnValue(of(resposta()));
    const { fixture, el, clicar } = criar('pendente');
    const respondidos: PresencaResposta[] = [];
    fixture.componentInstance.respondido.subscribe(r => respondidos.push(r));

    expect(el.textContent).toContain('Você pode participar?');
    expect(el.textContent).toContain('Responda até o início do culto.');
    clicar('Vou participar');

    expect(escalacoes.responderPresenca).toHaveBeenCalledOnceWith(7, { status: 'confirmado' });
    expect(respondidos.map(r => r.statusPresenca)).toEqual(['confirmado']);
  });

  it('recusa enviando o motivo escolhido e o texto digitado', () => {
    escalacoes.responderPresenca.and.returnValue(of(resposta({ statusPresenca: 'recusado' })));
    const { fixture, el, clicar } = criar('pendente');

    clicar('Não poderei');
    expect(el.textContent).toContain('Não poderá participar?');
    clicar('Viagem');
    const campo = el.querySelector('textarea') as HTMLTextAreaElement;
    campo.value = 'casamento';
    campo.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    clicar('Confirmar que não poderei');

    expect(escalacoes.responderPresenca).toHaveBeenCalledOnceWith(7, { status: 'recusado', motivo: 'Viagem · casamento' });
  });

  it('mostra a mensagem do backend quando a resposta é recusada', () => {
    const mensagem = 'O culto já começou: não é mais possível alterar sua resposta.';
    escalacoes.responderPresenca.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 400, error: { mensagem } })),
    );
    const { fixture, el, botao, clicar } = criar('pendente');
    const respondidos: PresencaResposta[] = [];
    fixture.componentInstance.respondido.subscribe(r => respondidos.push(r));

    clicar('Vou participar');

    expect(el.querySelector('[role="alert"]')?.textContent).toContain(mensagem);
    expect(respondidos).toEqual([]);
    expect(botao('Vou participar')?.disabled).toBeFalse();
  });

  it('confirmado: some da tela; alterar() reabre a pergunta e cancelar volta a esconder, sem chamar a API', () => {
    const { fixture, el, clicar } = criar('confirmado');
    expect(el.querySelector('section')).toBeNull();

    fixture.componentInstance.alterar();
    fixture.detectChanges();
    expect(el.textContent).toContain('Você pode participar?');
    clicar('Cancelar');

    expect(el.querySelector('section')).toBeNull();
    expect(escalacoes.responderPresenca).not.toHaveBeenCalled();
  });

  it('recusado: mostra o motivo e volta a confirmar em um toque', () => {
    escalacoes.responderPresenca.and.returnValue(of(resposta()));
    const { el, clicar } = criar('recusado', 'Saúde');

    expect(el.textContent).toContain('Você não poderá participar');
    expect(el.textContent).toContain('Motivo: Saúde');
    clicar('Mudei de ideia');

    expect(escalacoes.responderPresenca).toHaveBeenCalledOnceWith(7, { status: 'confirmado' });
  });
});
