import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { ApiResponse, Indisponibilidade, IndisponibilidadeSalva } from '../../../models';
import { IndisponibilidadeService } from '../../../services/indisponibilidade.service';
import { IndisponibilidadesCardComponent } from './indisponibilidades-card.component';
import { formatarIntervalo, hojeIso, somarDias, validarPeriodo } from '../../../utils/indisponibilidade-datas';

const resposta = <T>(data: T): ApiResponse<T> => ({ data, sucesso: true, mensagem: '', timestamp: '' });

const periodo = (id: number, dataInicio: string, dataFim: string, motivo: string | null = null): Indisponibilidade => ({
  id,
  dataInicio,
  dataFim,
  motivo,
  criadoEm: '2026-01-01T00:00:00.000Z',
});

describe('IndisponibilidadesCardComponent', () => {
  let servico: jasmine.SpyObj<IndisponibilidadeService>;

  const abrir = (lista: Indisponibilidade[] = []): ComponentFixture<IndisponibilidadesCardComponent> => {
    servico.listar.and.returnValue(of(resposta(lista)));
    const fixture = TestBed.createComponent(IndisponibilidadesCardComponent);
    fixture.detectChanges();
    return fixture;
  };

  const raiz = (fixture: ComponentFixture<unknown>): HTMLElement => fixture.nativeElement as HTMLElement;
  const texto = (fixture: ComponentFixture<unknown>): string => raiz(fixture).textContent ?? '';

  const botao = (fixture: ComponentFixture<unknown>, rotulo: string): HTMLButtonElement => {
    const botoes = Array.from(raiz(fixture).querySelectorAll<HTMLButtonElement>('button'));
    const encontrado = botoes.find(item => item.textContent?.includes(rotulo));
    if (!encontrado) throw new Error(`Botão "${rotulo}" não encontrado`);
    return encontrado;
  };

  const preencher = (fixture: ComponentFixture<unknown>, id: string, valor: string): void => {
    const campo = raiz(fixture).querySelector<HTMLInputElement>(`#${id}`);
    if (!campo) throw new Error(`Campo #${id} não encontrado`);
    campo.value = valor;
    campo.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };

  const abrirFormulario = (fixture: ComponentFixture<unknown>): void => {
    botao(fixture, 'Adicionar período').click();
    fixture.detectChanges();
  };

  const dialogo = (fixture: ComponentFixture<unknown>): HTMLElement | null =>
    raiz(fixture).querySelector('[role="dialog"]');

  beforeEach(() => {
    servico = jasmine.createSpyObj('IndisponibilidadeService', ['listar', 'criar', 'atualizar', 'remover']);
    TestBed.configureTestingModule({
      imports: [IndisponibilidadesCardComponent],
      providers: [provideRouter([]), { provide: IndisponibilidadeService, useValue: servico }],
    });
  });

  describe('datas', () => {
    it('formata o intervalo de um dia, do mesmo ano e de anos diferentes', () => {
      expect(formatarIntervalo('2027-01-10', '2027-01-10')).toBe('10/01/2027');
      expect(formatarIntervalo('2026-12-24', '2026-12-27')).toBe('24/12 a 27/12/2026');
      expect(formatarIntervalo('2026-12-28', '2027-01-03')).toBe('28/12/2026 a 03/01/2027');
    });

    it('aplica as mesmas regras do backend', () => {
      const regras = { hoje: '2026-12-10', inicioMinimo: '2026-12-10' };
      expect(validarPeriodo('2026-12-12', '2026-12-11', regras)).toContain('final não pode ser anterior');
      expect(validarPeriodo('2026-12-09', '2026-12-12', regras)).toContain('inicial');
      expect(validarPeriodo('2026-12-12', '', regras)).toBe('');
      expect(validarPeriodo('2026-12-10', '2027-12-10', regras)).toBe('');
      expect(validarPeriodo('2026-12-10', '2027-12-11', regras)).toContain('no máximo um ano');
      expect(validarPeriodo('2026-12-08', '2026-12-09', { ...regras, inicioMinimo: '2026-12-08' })).toContain('já passou');
    });

    it('usa o fuso de Brasília para saber qual é o dia de hoje', () => {
      expect(hojeIso(new Date('2026-12-02T02:30:00Z'))).toBe('2026-12-01');
      expect(hojeIso(new Date('2026-12-02T03:00:00Z'))).toBe('2026-12-02');
    });
  });

  describe('lista', () => {
    it('mostra os períodos em ordem, com o intervalo legível, o motivo e o selo de em andamento', () => {
      const hoje = hojeIso();
      const fixture = abrir([
        periodo(3, '2099-12-24', '2099-12-27'),
        periodo(2, '2099-01-10', '2099-01-10', 'Retiro da igreja'),
        periodo(1, somarDias(hoje, -1), somarDias(hoje, 2), 'Viagem a trabalho'),
      ]);

      const itens = Array.from(raiz(fixture).querySelectorAll('.item'));
      expect(itens.length).toBe(3);
      expect(itens[0].textContent).toContain('Em andamento');
      expect(itens[0].textContent).toContain('Viagem a trabalho');
      expect(itens[1].textContent).toContain('10/01/2099');
      expect(itens[1].textContent).not.toContain('Em andamento');
      expect(itens[1].textContent).toContain('Retiro da igreja');
      expect(itens[2].textContent).toContain('24/12 a 27/12/2099');
    });

    it('mostra o estado vazio e distingue o erro, com a mensagem do backend', () => {
      const vazio = abrir([]);
      expect(texto(vazio)).toContain('Nenhuma indisponibilidade cadastrada.');
      expect(raiz(vazio).querySelector('[role="alert"]')).toBeNull();

      servico.listar.and.returnValue(throwError(() => ({ error: { mensagem: 'Serviço fora do ar.' } })));
      const erro = TestBed.createComponent(IndisponibilidadesCardComponent);
      erro.detectChanges();
      expect(raiz(erro).querySelector('[role="alert"]')?.textContent).toContain('Serviço fora do ar.');
      expect(texto(erro)).not.toContain('Nenhuma indisponibilidade cadastrada.');

      servico.listar.and.returnValue(of(resposta([periodo(1, '2099-05-01', '2099-05-02')])));
      botao(erro, 'Tentar de novo').click();
      erro.detectChanges();
      expect(raiz(erro).querySelector('[role="alert"]')).toBeNull();
      expect(texto(erro)).toContain('01/05 a 02/05/2099');
    });

    it('carrega os períodos anteriores só quando pedidos e os mostra sem ações', () => {
      const fixture = abrir([periodo(1, '2099-05-01', '2099-05-02')]);
      servico.listar.calls.reset();
      servico.listar.and.returnValue(
        of(resposta([periodo(1, '2099-05-01', '2099-05-02'), periodo(7, '2020-01-10', '2020-01-12', 'Férias')])),
      );

      botao(fixture, 'Ver períodos anteriores').click();
      fixture.detectChanges();

      expect(servico.listar).toHaveBeenCalledOnceWith(true);
      const anteriores = Array.from(raiz(fixture).querySelectorAll('.item--passado'));
      expect(anteriores.length).toBe(1);
      expect(anteriores[0].textContent).toContain('10/01 a 12/01/2020');
      expect(anteriores[0].textContent).toContain('Férias');
      expect(anteriores[0].querySelector('button')).toBeNull();
      expect(botao(fixture, 'Ocultar períodos anteriores').getAttribute('aria-expanded')).toBe('true');
    });
  });

  describe('formulário', () => {
    it('desabilita Salvar quando Até vem antes de De e explica o motivo', () => {
      const fixture = abrir();
      abrirFormulario(fixture);
      const salvar = botao(fixture, 'Salvar');
      expect(salvar.disabled).toBeTrue();

      preencher(fixture, 'indisp-de', '2099-03-10');
      expect(raiz(fixture).querySelector<HTMLInputElement>('#indisp-ate')?.value).toBe('2099-03-10');
      expect(salvar.disabled).toBeFalse();

      preencher(fixture, 'indisp-ate', '2099-03-08');
      expect(salvar.disabled).toBeTrue();
      expect(raiz(fixture).querySelector('#indisp-feedback')?.textContent).toContain(
        'A data final não pode ser anterior à inicial.',
      );
      expect(raiz(fixture).querySelector('#indisp-ate')?.getAttribute('aria-invalid')).toBe('true');

      preencher(fixture, 'indisp-ate', '2099-03-12');
      expect(salvar.disabled).toBeFalse();
      expect(raiz(fixture).querySelector('#indisp-feedback')?.textContent).toContain('10/03 a 12/03/2099 · 3 dias');
    });

    it('limita "Até" ao dia inicial e a um ano de período, e oferece "Só um dia"', () => {
      const fixture = abrir();
      abrirFormulario(fixture);
      const hoje = hojeIso();
      expect(raiz(fixture).querySelector('#indisp-de')?.getAttribute('min')).toBe(hoje);

      preencher(fixture, 'indisp-de', '2099-03-10');
      const ate = raiz(fixture).querySelector<HTMLInputElement>('#indisp-ate');
      expect(ate?.getAttribute('min')).toBe('2099-03-10');
      expect(ate?.getAttribute('max')).toBe('2100-03-10');

      preencher(fixture, 'indisp-ate', '2099-03-15');
      botao(fixture, 'Só um dia').click();
      fixture.detectChanges();
      expect(ate?.value).toBe('2099-03-10');
      expect(raiz(fixture).querySelector('#indisp-feedback')?.textContent).toContain('10/03/2099 · 1 dia');

      preencher(fixture, 'indisp-ate', '2100-03-12');
      expect(botao(fixture, 'Salvar').disabled).toBeTrue();
      expect(raiz(fixture).querySelector('#indisp-feedback')?.textContent).toContain('no máximo um ano');
    });

    it('move o foco para o primeiro campo e fecha com ESC ou clicando no fundo', async () => {
      const fixture = abrir();
      abrirFormulario(fixture);
      await fixture.whenStable();
      expect(document.activeElement?.id).toBe('indisp-de');

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      fixture.detectChanges();
      expect(dialogo(fixture)).toBeNull();

      abrirFormulario(fixture);
      const fundo = raiz(fixture).querySelector<HTMLElement>('.fundo');
      dialogo(fixture)?.click();
      fixture.detectChanges();
      expect(dialogo(fixture)).not.toBeNull();

      dialogo(fixture)?.querySelector('#indisp-de')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      fundo?.click();
      fixture.detectChanges();
      expect(dialogo(fixture)).not.toBeNull();

      fundo?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      fundo?.click();
      fixture.detectChanges();
      expect(dialogo(fixture)).toBeNull();
    });

    it('mantém o foco dentro da folha ao navegar com Tab', () => {
      const fixture = abrir();
      abrirFormulario(fixture);
      preencher(fixture, 'indisp-de', '2099-03-10');
      const focaveis = Array.from(
        dialogo(fixture)?.querySelectorAll<HTMLElement>('button:not([disabled]), input, textarea') ?? [],
      );
      const primeiro = focaveis[0];
      const ultimo = focaveis[focaveis.length - 1];

      ultimo.focus();
      const adiante = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
      ultimo.dispatchEvent(adiante);
      expect(adiante.defaultPrevented).toBeTrue();
      expect(document.activeElement).toBe(primeiro);

      const atras = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true });
      primeiro.dispatchEvent(atras);
      expect(atras.defaultPrevented).toBeTrue();
      expect(document.activeElement).toBe(ultimo);
    });
  });

  describe('salvar', () => {
    const salvo = (escalas: IndisponibilidadeSalva['escalas'] = []): IndisponibilidadeSalva => ({
      ...periodo(9, '2099-03-10', '2099-03-12', 'Viagem'),
      escalas,
    });

    const preencherEEnviar = (fixture: ComponentFixture<unknown>): void => {
      abrirFormulario(fixture);
      preencher(fixture, 'indisp-de', '2099-03-10');
      preencher(fixture, 'indisp-ate', '2099-03-12');
      preencher(fixture, 'indisp-motivo', '  Viagem ');
      botao(fixture, 'Salvar').click();
      fixture.detectChanges();
    };

    it('avisa, com link para a escala, quando a pessoa já estava escalada no período', async () => {
      servico.criar.and.returnValue(
        of(resposta(salvo([{ repertorioId: 7, nome: 'Culto de Domingo', dataCulto: '2099-03-10', horario: '19:00' }]))),
      );
      const fixture = abrir();

      preencherEEnviar(fixture);
      await fixture.whenStable();

      expect(servico.criar).toHaveBeenCalledOnceWith({ dataInicio: '2099-03-10', dataFim: '2099-03-12', motivo: 'Viagem' });
      expect(dialogo(fixture)).toBeNull();
      const aviso = raiz(fixture).querySelector('.aviso--atencao');
      expect(aviso?.textContent).toContain('Você já está escalado(a) neste período');
      expect(aviso?.textContent).toContain('Culto de Domingo (10/03 às 19:00)');
      expect(aviso?.textContent).toContain('Não poderei');
      expect(aviso?.querySelector('a')?.getAttribute('href')).toBe('/repertorios/7');
      expect(aviso?.getAttribute('role')).toBe('group');
      expect(document.activeElement).toBe(aviso as HTMLElement);
      expect(raiz(fixture).querySelector('.aviso--erro')).toBeNull();
      expect(texto(fixture)).toContain('10/03 a 12/03/2099');
    });

    it('confirma sem aviso de escala quando não há conflito', () => {
      servico.criar.and.returnValue(of(resposta(salvo())));
      const fixture = abrir();

      preencherEEnviar(fixture);

      expect(raiz(fixture).querySelector('.aviso--atencao')).toBeNull();
      expect(texto(fixture)).toContain('Período adicionado.');
    });

    it('mantém o formulário aberto e mostra a mensagem do backend quando a gravação falha', () => {
      servico.criar.and.returnValue(throwError(() => ({ error: { mensagem: 'O período pode ter no máximo um ano.' } })));
      const fixture = abrir();

      preencherEEnviar(fixture);

      expect(dialogo(fixture)).not.toBeNull();
      expect(dialogo(fixture)?.querySelector('[role="alert"]')?.textContent).toContain(
        'O período pode ter no máximo um ano.',
      );
      expect(botao(fixture, 'Salvar').disabled).toBeFalse();
    });

    it('edita um período existente enviando o mesmo id', () => {
      const original = periodo(4, '2099-03-10', '2099-03-12', 'Viagem');
      servico.atualizar.and.returnValue(of(resposta({ ...original, dataFim: '2099-03-14', escalas: [] })));
      const fixture = abrir([original]);

      raiz(fixture).querySelector<HTMLButtonElement>('[data-editar="4"]')?.click();
      fixture.detectChanges();
      expect(raiz(fixture).querySelector<HTMLInputElement>('#indisp-de')?.value).toBe('2099-03-10');
      preencher(fixture, 'indisp-ate', '2099-03-14');
      botao(fixture, 'Salvar').click();
      fixture.detectChanges();

      expect(servico.atualizar).toHaveBeenCalledOnceWith(4, {
        dataInicio: '2099-03-10',
        dataFim: '2099-03-14',
        motivo: 'Viagem',
      });
      expect(texto(fixture)).toContain('10/03 a 14/03/2099');
      expect(texto(fixture)).toContain('Período atualizado.');
    });

    it('não grava duas vezes enquanto a primeira resposta não chega', () => {
      servico.criar.and.returnValue(new Subject<ApiResponse<IndisponibilidadeSalva>>());
      const fixture = abrir();

      preencherEEnviar(fixture);
      botao(fixture, 'Salvando…').click();
      raiz(fixture).querySelector('form')?.dispatchEvent(new Event('submit'));

      expect(servico.criar).toHaveBeenCalledTimes(1);
    });
  });

  describe('remover', () => {
    it('só remove depois da confirmação inline', () => {
      servico.remover.and.returnValue(of(resposta<void>(undefined)));
      const fixture = abrir([periodo(4, '2099-03-10', '2099-03-12'), periodo(5, '2099-04-01', '2099-04-01')]);

      raiz(fixture).querySelector<HTMLButtonElement>('[data-remover="4"]')?.click();
      fixture.detectChanges();
      expect(servico.remover).not.toHaveBeenCalled();
      expect(texto(fixture)).toContain('Remover este período?');

      botao(fixture, 'Cancelar').click();
      fixture.detectChanges();
      expect(texto(fixture)).not.toContain('Remover este período?');

      raiz(fixture).querySelector<HTMLButtonElement>('[data-remover="4"]')?.click();
      fixture.detectChanges();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      fixture.detectChanges();
      expect(texto(fixture)).not.toContain('Remover este período?');
      expect(servico.remover).not.toHaveBeenCalled();

      raiz(fixture).querySelector<HTMLButtonElement>('[data-remover="4"]')?.click();
      fixture.detectChanges();
      raiz(fixture).querySelector<HTMLButtonElement>('button[aria-label^="Confirmar remoção"]')?.click();
      fixture.detectChanges();

      expect(servico.remover).toHaveBeenCalledOnceWith(4);
      expect(raiz(fixture).querySelectorAll('.item').length).toBe(1);
      expect(texto(fixture)).toContain('Período removido.');
    });

    it('mostra o erro e mantém o período quando a remoção falha', () => {
      servico.remover.and.returnValue(throwError(() => ({ error: { mensagem: 'Indisponibilidade não encontrada.' } })));
      const fixture = abrir([periodo(4, '2099-03-10', '2099-03-12')]);

      raiz(fixture).querySelector<HTMLButtonElement>('[data-remover="4"]')?.click();
      fixture.detectChanges();
      raiz(fixture).querySelector<HTMLButtonElement>('button[aria-label^="Confirmar remoção"]')?.click();
      fixture.detectChanges();

      expect(raiz(fixture).querySelector('.item__confirma [role="alert"]')?.textContent).toContain(
        'Indisponibilidade não encontrada.',
      );
      expect(raiz(fixture).querySelectorAll('.item').length).toBe(1);
    });
  });
});
