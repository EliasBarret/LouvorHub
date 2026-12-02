import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  Injector,
  OnInit,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { EscalaNoPeriodo, Indisponibilidade, IndisponibilidadeForm, IndisponibilidadeSalva } from '../../../models';
import { IndisponibilidadeService } from '../../../services/indisponibilidade.service';
import {
  MAXIMO_DIAS,
  dataValida,
  diasNoPeriodo,
  formatarIntervalo,
  hojeIso,
  rotuloDaEscala,
  somarDias,
  validarPeriodo,
} from '../../../utils/indisponibilidade-datas';

const FOCAVEIS =
  'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';
const TEMPO_MENSAGEM_MS = 4000;

const porData = (a: Indisponibilidade, b: Indisponibilidade): number =>
  a.dataInicio.localeCompare(b.dataInicio) || a.dataFim.localeCompare(b.dataFim) || a.id - b.id;

function mensagemDoErro(erro: unknown, padrao: string): string {
  const resposta = erro as { status?: number; error?: { mensagem?: unknown } } | null;
  if (resposta?.status === 0) return 'Sem conexão com o servidor. Verifique sua internet e tente de novo.';
  const mensagem = resposta?.error?.mensagem;
  const texto = Array.isArray(mensagem) ? mensagem.join(' ') : mensagem;
  return typeof texto === 'string' && texto.trim() ? texto : padrao;
}

@Component({
  selector: 'app-indisponibilidades-card',
  imports: [RouterLink],
  templateUrl: './indisponibilidades-card.component.html',
  styleUrl: './indisponibilidades-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IndisponibilidadesCardComponent implements OnInit {
  private readonly servico = inject(IndisponibilidadeService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);

  readonly formatarIntervalo = formatarIntervalo;
  readonly rotuloDaEscala = rotuloDaEscala;
  readonly maximoMotivo = 200;

  readonly hoje = signal(hojeIso());
  readonly carregando = signal(true);
  readonly erro = signal('');
  readonly futuras = signal<Indisponibilidade[]>([]);

  readonly anterioresVisiveis = signal(false);
  readonly carregandoAnteriores = signal(false);
  readonly erroAnteriores = signal('');
  readonly anteriores = signal<Indisponibilidade[]>([]);

  readonly mensagem = signal('');
  readonly erroRemocao = signal('');
  readonly conflitos = signal<EscalaNoPeriodo[]>([]);
  readonly confirmandoId = signal<number | null>(null);
  readonly removendoId = signal<number | null>(null);

  readonly modalAberto = signal(false);
  readonly editandoId = signal<number | null>(null);
  readonly dataInicio = signal('');
  readonly dataFim = signal('');
  readonly motivo = signal('');
  readonly inicioMinimo = signal('');
  readonly salvando = signal(false);
  readonly erroForm = signal('');

  readonly erroPeriodo = computed(() =>
    validarPeriodo(this.dataInicio(), this.dataFim(), { hoje: this.hoje(), inicioMinimo: this.inicioMinimo() }),
  );

  readonly resumoPeriodo = computed(() => {
    const inicio = this.dataInicio();
    const fim = this.dataFim();
    if (!dataValida(inicio) || !dataValida(fim) || fim < inicio) return '';
    const dias = diasNoPeriodo(inicio, fim);
    return `${formatarIntervalo(inicio, fim)} · ${dias === 1 ? '1 dia' : `${dias} dias`}`;
  });

  readonly podeSalvar = computed(
    () => !!this.dataInicio() && !!this.dataFim() && !this.erroPeriodo() && !this.salvando(),
  );

  readonly minAte = computed(() => {
    const inicio = this.dataInicio();
    return dataValida(inicio) && inicio > this.hoje() ? inicio : this.hoje();
  });

  readonly maxAte = computed(() => {
    const inicio = this.dataInicio();
    return dataValida(inicio) ? somarDias(inicio, MAXIMO_DIAS - 1) : null;
  });

  private anterioresCarregadas = false;
  private fimAcompanhaInicio = true;
  private elementoAnterior: HTMLElement | null = null;
  private origemDoToque: EventTarget | null = null;
  private temporizadorMensagem?: ReturnType<typeof setTimeout>;

  constructor() {
    this.destroyRef.onDestroy(() => clearTimeout(this.temporizadorMensagem));
  }

  ngOnInit(): void {
    this.carregar();
  }

  carregar(): void {
    this.hoje.set(hojeIso());
    this.carregando.set(true);
    this.erro.set('');
    this.servico.listar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ data }) => {
        this.futuras.set([...data].sort(porData));
        this.carregando.set(false);
      },
      error: (erro: unknown) => {
        this.erro.set(mensagemDoErro(erro, 'Não foi possível carregar suas indisponibilidades.'));
        this.carregando.set(false);
      },
    });
  }

  emAndamento(item: Indisponibilidade): boolean {
    return item.dataInicio <= this.hoje() && this.hoje() <= item.dataFim;
  }

  alternarAnteriores(): void {
    const visivel = !this.anterioresVisiveis();
    this.anterioresVisiveis.set(visivel);
    if (visivel && !this.anterioresCarregadas) this.carregarAnteriores();
  }

  carregarAnteriores(): void {
    this.carregandoAnteriores.set(true);
    this.erroAnteriores.set('');
    this.servico.listar(true).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ data }) => {
        const hoje = this.hoje();
        this.anteriores.set(data.filter(item => item.dataFim < hoje).sort((a, b) => porData(b, a)));
        this.anterioresCarregadas = true;
        this.carregandoAnteriores.set(false);
      },
      error: (erro: unknown) => {
        this.erroAnteriores.set(mensagemDoErro(erro, 'Não foi possível carregar os períodos anteriores.'));
        this.carregandoAnteriores.set(false);
      },
    });
  }

  abrirNovo(): void {
    this.abrirFormulario(null);
  }

  editar(item: Indisponibilidade): void {
    this.abrirFormulario(item);
  }

  fechar(): void {
    if (this.salvando()) return;
    this.modalAberto.set(false);
    this.restaurarFoco();
  }

  aoMudarDe(evento: Event): void {
    const inicio = this.valorDoCampo(evento);
    this.dataInicio.set(inicio);
    const fim = this.dataFim();
    if (inicio && (this.fimAcompanhaInicio || !fim || fim < inicio)) this.dataFim.set(inicio);
  }

  aoMudarAte(evento: Event): void {
    this.fimAcompanhaInicio = false;
    this.dataFim.set(this.valorDoCampo(evento));
  }

  aoMudarMotivo(evento: Event): void {
    this.motivo.set(this.valorDoCampo(evento));
  }

  somenteUmDia(): void {
    this.fimAcompanhaInicio = true;
    this.dataFim.set(this.dataInicio());
  }

  aoEnviar(evento: Event): void {
    evento.preventDefault();
    this.salvar();
  }

  salvar(): void {
    if (!this.podeSalvar()) return;
    const motivo = this.motivo().trim();
    const form: IndisponibilidadeForm = {
      dataInicio: this.dataInicio(),
      dataFim: this.dataFim(),
      ...(motivo ? { motivo } : {}),
    };
    const id = this.editandoId();
    const requisicao = id === null ? this.servico.criar(form) : this.servico.atualizar(id, form);

    this.salvando.set(true);
    this.erroForm.set('');
    requisicao.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        this.salvando.set(false);
        if (res.sucesso) this.aposSalvar(res.data, id === null);
        else this.recusarGravacao(res.mensagem || 'Não foi possível salvar o período.');
      },
      error: (erro: unknown) => {
        this.salvando.set(false);
        this.recusarGravacao(mensagemDoErro(erro, 'Não foi possível salvar o período. Tente novamente.'));
      },
    });
  }

  pedirRemocao(item: Indisponibilidade): void {
    this.erroRemocao.set('');
    this.confirmandoId.set(item.id);
    this.focar('[data-cancelar-remocao]');
  }

  cancelarRemocao(): void {
    const id = this.confirmandoId();
    if (id === null || this.removendoId() !== null) return;
    this.confirmandoId.set(null);
    this.focar(`[data-remover="${id}"]`);
  }

  remover(item: Indisponibilidade): void {
    if (this.removendoId() !== null) return;
    this.removendoId.set(item.id);
    this.erroRemocao.set('');
    this.servico.remover(item.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.removendoId.set(null);
        this.confirmandoId.set(null);
        this.futuras.update(lista => lista.filter(({ id }) => id !== item.id));
        this.mostrarMensagem('Período removido.');
        this.focar('[data-adicionar]');
      },
      error: (erro: unknown) => {
        this.removendoId.set(null);
        this.erroRemocao.set(mensagemDoErro(erro, 'Não foi possível remover o período. Tente novamente.'));
        this.focar('[data-cancelar-remocao]');
      },
    });
  }

  dispensarConflitos(): void {
    this.conflitos.set([]);
    this.focar('[data-adicionar]');
  }

  @HostListener('document:keydown.escape')
  aoPressionarEscape(): void {
    if (this.modalAberto()) this.fechar();
    else if (this.confirmandoId() !== null) this.cancelarRemocao();
  }

  aoPressionarFundo(evento: Event): void {
    this.origemDoToque = evento.target;
  }

  aoClicarNoFundo(evento: MouseEvent): void {
    const comecouNoFundo = this.origemDoToque === null || this.origemDoToque === evento.currentTarget;
    this.origemDoToque = null;
    if (comecouNoFundo && evento.target === evento.currentTarget) this.fechar();
  }

  aoTeclarNoDialogo(evento: KeyboardEvent): void {
    if (evento.key !== 'Tab') return;
    const dialogo = evento.currentTarget as HTMLElement;
    const focaveis = Array.from(dialogo.querySelectorAll<HTMLElement>(FOCAVEIS));
    if (focaveis.length === 0) return;
    const primeiro = focaveis[0];
    const ultimo = focaveis[focaveis.length - 1];
    const ativo = dialogo.ownerDocument.activeElement;
    const dentro = ativo !== null && dialogo.contains(ativo);

    if (evento.shiftKey && (!dentro || ativo === primeiro)) {
      evento.preventDefault();
      ultimo.focus();
    } else if (!evento.shiftKey && (!dentro || ativo === ultimo)) {
      evento.preventDefault();
      primeiro.focus();
    }
  }

  private abrirFormulario(item: Indisponibilidade | null): void {
    const hoje = hojeIso();
    this.hoje.set(hoje);
    this.elementoAnterior = this.host.nativeElement.ownerDocument.activeElement as HTMLElement | null;
    this.editandoId.set(item?.id ?? null);
    this.dataInicio.set(item?.dataInicio ?? '');
    this.dataFim.set(item?.dataFim ?? '');
    this.motivo.set(item?.motivo ?? '');
    this.inicioMinimo.set(item && item.dataInicio < hoje ? item.dataInicio : hoje);
    this.fimAcompanhaInicio = item === null;
    this.erroForm.set('');
    this.erroRemocao.set('');
    this.confirmandoId.set(null);
    this.modalAberto.set(true);
    this.focar('#indisp-de');
  }

  private recusarGravacao(mensagem: string): void {
    this.erroForm.set(mensagem);
    this.focar('.folha button[type="submit"]');
  }

  private aposSalvar({ escalas, ...periodo }: IndisponibilidadeSalva, criada: boolean): void {
    this.futuras.update(lista => [...lista.filter(({ id }) => id !== periodo.id), periodo].sort(porData));
    this.conflitos.set(escalas ?? []);
    this.modalAberto.set(false);
    if (escalas?.length) {
      this.mostrarMensagem('');
      this.elementoAnterior = null;
      this.focar('[data-aviso-conflito]');
    } else {
      this.mostrarMensagem(criada ? 'Período adicionado.' : 'Período atualizado.');
      this.restaurarFoco();
    }
  }

  private mostrarMensagem(texto: string): void {
    clearTimeout(this.temporizadorMensagem);
    this.mensagem.set(texto);
    if (texto) this.temporizadorMensagem = setTimeout(() => this.mensagem.set(''), TEMPO_MENSAGEM_MS);
  }

  private valorDoCampo(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  private focar(seletor: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(seletor)?.focus(), {
      injector: this.injector,
    });
  }

  private restaurarFoco(): void {
    const anterior = this.elementoAnterior;
    this.elementoAnterior = null;
    afterNextRender(
      () => {
        const raiz = this.host.nativeElement;
        const alvo =
          anterior && raiz.ownerDocument.contains(anterior) ? anterior : raiz.querySelector<HTMLElement>('[data-adicionar]');
        alvo?.focus();
      },
      { injector: this.injector },
    );
  }
}
