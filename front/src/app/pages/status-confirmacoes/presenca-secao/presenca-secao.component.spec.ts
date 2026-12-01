import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { EscalacaoService } from '../../../services/escalacao.service';
import {
  ConfirmacaoPorMusico,
  Musica,
  StatusPresenca,
  Usuario,
  VisaoGeralConfirmacoes,
} from '../../../models';
import { PresencaSecaoComponent, montarPessoasPresenca } from './presenca-secao.component';

const resposta = <T>(data: T) => ({ data, sucesso: true, mensagem: 'OK', timestamp: '' });

const rio = { id: 1, titulo: 'Rio de vida' } as Musica;

const pessoa = (
  id: number,
  nome: string,
  statusPresenca: StatusPresenca,
  extra: Partial<ConfirmacaoPorMusico> = {},
  instrumento = 'Violão',
): ConfirmacaoPorMusico => ({
  usuario: { id, nome, email: '', funcao: '', ministerio: '', avatar: null, primeiroNome: '', iniciais: '' } as Usuario,
  statusPresenca,
  musicasComConfirmacao: [{ musica: rio, instrumento, confirmacao: 'pendente' }],
  ...extra,
});

const visao: VisaoGeralConfirmacoes = {
  repertorioId: 7,
  pedirConfirmacao: true,
  totalMusicos: 3,
  totalConhecem: 0,
  totalNaoConhecem: 0,
  totalPendentes: 1,
  presenca: { total: 3, confirmados: 1, pendentes: 1, recusados: 1 },
  porMusico: [
    pessoa(1, 'Ana Souza', 'confirmado', { respondidoEm: '2026-12-01T13:30:00.000Z' }, 'Cantor'),
    pessoa(2, 'Bia Lima', 'recusado', { motivoRecusa: 'Viagem · casamento' }),
    pessoa(3, 'Caio Reis', 'pendente'),
  ],
};

describe('PresencaSecaoComponent', () => {
  let escalacoes: jasmine.SpyObj<EscalacaoService>;

  beforeEach(() => {
    escalacoes = jasmine.createSpyObj<EscalacaoService>('EscalacaoService', [
      'lembrarPresenca',
      'getSubstitutos',
      'substituir',
    ]);
    TestBed.configureTestingModule({
      imports: [PresencaSecaoComponent],
      providers: [{ provide: EscalacaoService, useValue: escalacoes }],
    });
  });

  function criar(podeGerenciar: boolean) {
    const fixture = TestBed.createComponent(PresencaSecaoComponent);
    fixture.componentRef.setInput('repertorioId', 7);
    fixture.componentRef.setInput('visaoGeral', visao);
    fixture.componentRef.setInput('podeGerenciar', podeGerenciar);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const botao = (texto: string) => Array.from(el.querySelectorAll('button')).find(b => b.textContent?.includes(texto));
    const clicar = (texto: string) => {
      botao(texto)?.click();
      fixture.detectChanges();
    };
    return { fixture, el, botao, clicar };
  }

  it('ordena quem precisa de ação primeiro e traz instrumentos, motivo e horário da resposta', () => {
    const pessoas = montarPessoasPresenca(visao);
    expect(pessoas.map(p => [p.primeiroNome, p.iniciais, p.status])).toEqual([
      ['Bia', 'BL', 'recusado'],
      ['Caio', 'CR', 'pendente'],
      ['Ana', 'AS', 'confirmado'],
    ]);
    expect(pessoas[2].funcoes).toEqual(['Vocal']);

    const { el } = criar(true);
    const contadores = Array.from(el.querySelectorAll('.contador')).map(c => [
      c.querySelector('.contador-valor')?.textContent,
      c.querySelector('.contador-rotulo')?.textContent,
    ]);
    expect(contadores).toEqual([['1', 'Confirmaram'], ['1', 'Aguardando'], ['1', 'Não poderão']]);
    expect(el.textContent).toContain('Motivo: Viagem · casamento');
    expect(el.textContent).toContain('Respondeu em 01/12 às');
  });

  it('só quem gerencia vê o motivo e as ações de lembrar e substituir', () => {
    const gestor = criar(true);
    expect(gestor.botao('Lembrar todos os pendentes')).toBeDefined();
    expect(gestor.botao('Substituir')).toBeDefined();
    expect(gestor.el.querySelectorAll('.btn-menu').length).toBe(2);

    const musico = criar(false);
    expect(musico.el.querySelectorAll('button').length).toBe(0);
    expect(musico.el.textContent).not.toContain('Motivo:');
    expect(musico.el.textContent).toContain('Não poderá');
  });

  it('lembra uma pessoa e informa quando o lembrete já foi enviado há pouco', () => {
    escalacoes.lembrarPresenca.and.returnValue(of(resposta({ enviados: 0, pendentes: 1 })));
    const { fixture, el, botao } = criar(true);
    const linhaDoCaio = Array.from(el.querySelectorAll('.linha')).find(l => l.textContent?.includes('Caio'))!;
    const lembrar = () => linhaDoCaio.querySelector<HTMLButtonElement>('.btn-acao')!;

    lembrar().click();
    fixture.detectChanges();

    expect(escalacoes.lembrarPresenca).toHaveBeenCalledOnceWith(7, 3);
    expect(linhaDoCaio.querySelector('.aviso-linha')?.textContent).toContain('Lembrete já enviado há pouco.');
    expect(lembrar().textContent).toContain('Lembrado há pouco');
    expect(lembrar().disabled).toBeTrue();
    expect(botao('Lembrar todos os pendentes')).toBeDefined();
  });

  it('lembra todos os pendentes e mostra o erro do backend', () => {
    escalacoes.lembrarPresenca.and.returnValue(of(resposta({ enviados: 1, pendentes: 1 })));
    const { el, clicar } = criar(true);

    clicar('Lembrar todos os pendentes');
    expect(escalacoes.lembrarPresenca).toHaveBeenCalledOnceWith(7);
    expect(el.querySelector('.aviso')?.textContent).toContain('Lembrete enviado para 1 pessoa.');

    escalacoes.lembrarPresenca.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 403, error: { mensagem: 'Você não faz parte da igreja desta escala.' } })),
    );
    clicar('Lembrar todos os pendentes');
    expect(el.querySelector('.aviso[role="alert"]')?.textContent).toContain('Você não faz parte da igreja desta escala.');
  });

  it('substitui quem recusou e pede para recarregar as confirmações', () => {
    escalacoes.getSubstitutos.and.returnValue(of(resposta([{
      usuarioId: 10, nome: 'Duda Alves', avatar: null, funcao: 'Violonista', instrumentos: ['Violão'], funcoes: ['Violão'],
      status: 'disponivel' as const, motivo: null, detalhe: null, escalasNoPeriodo: 0, ultimaEscala: null,
    }])));
    escalacoes.substituir.and.returnValue(of(resposta({ substituido: true, paraUsuarioId: 10 })));
    const { fixture, el, clicar } = criar(true);
    let atualizacoes = 0;
    fixture.componentInstance.atualizado.subscribe(() => atualizacoes++);

    clicar('Substituir');
    expect(escalacoes.getSubstitutos).toHaveBeenCalledOnceWith(7, 2);
    (el.querySelector('.candidato input') as HTMLInputElement).click();
    fixture.detectChanges();
    clicar('Substituir por Duda');

    expect(escalacoes.substituir).toHaveBeenCalledOnceWith(7, 2, 10);
    expect(atualizacoes).toBe(1);
    expect(el.querySelector('app-substituir-folha')).toBeNull();
    expect(el.querySelector('.aviso')?.textContent).toContain('Bia foi substituído(a) por Duda');
  });
});
