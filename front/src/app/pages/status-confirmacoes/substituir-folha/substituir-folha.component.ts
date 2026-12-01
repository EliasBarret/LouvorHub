import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  Injector,
  OnDestroy,
  OnInit,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { EscalacaoService } from '../../../services/escalacao.service';
import { StatusDisponibilidade, SubstitutoSugerido } from '../../../models';
import { iniciaisDoNome, primeiroNomeDe } from '../../../utils/nome-pessoa';
import { mensagemDoErro } from '../../../utils/mensagem-erro';

export interface PessoaASubstituir {
  usuarioId: number;
  nome: string;
  funcoes: string[];
}

export interface Substituicao {
  de: string;
  para: string;
}

export interface Candidato {
  usuarioId: number;
  nome: string;
  primeiroNome: string;
  iniciais: string;
  avatar: string | null;
  funcao: string;
  status: StatusDisponibilidade;
  rotulo: string;
  meta: string;
  /** Pede atenção antes de escalar (indisponível ou já escalado no dia); não impede a troca. */
  aviso: string | null;
}

const FOCAVEIS = 'button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex="-1"])';

function rotuloDisponibilidade(sugestao: SubstitutoSugerido): string {
  switch (sugestao.status) {
    case 'indisponivel':
      return sugestao.motivo ? `Indisponível: ${sugestao.motivo}` : 'Indisponível';
    case 'escalado_no_dia':
      return sugestao.detalhe ? `Já escalado no dia: ${sugestao.detalhe}` : 'Já escalado no dia';
    default:
      return 'Disponível';
  }
}

function avisoDoCandidato(sugestao: SubstitutoSugerido): string | null {
  const nome = primeiroNomeDe(sugestao.nome);
  switch (sugestao.status) {
    case 'indisponivel':
      return `${nome} marcou que não poderá nesta data${sugestao.motivo ? ` (${sugestao.motivo})` : ''}. Você ainda pode substituir.`;
    case 'escalado_no_dia':
      return `${nome} já está escalado(a) em outro culto neste dia${sugestao.detalhe ? `: ${sugestao.detalhe}` : ''}. Você ainda pode substituir.`;
    default:
      return null;
  }
}

/** '2 escalas no período · última escala 24/11' (com o período da indisponibilidade na frente, se houver). */
function metaDoCandidato(sugestao: SubstitutoSugerido): string {
  const n = sugestao.escalasNoPeriodo;
  const escalas = n === 0 ? 'Nenhuma escala no período' : `${n} ${n === 1 ? 'escala' : 'escalas'} no período`;
  const [, mes, dia] = /^\d{4}-(\d{2})-(\d{2})/.exec(sugestao.ultimaEscala ?? '') ?? [];
  return [
    sugestao.status === 'indisponivel' ? sugestao.detalhe : null,
    escalas,
    dia ? `última escala ${dia}/${mes}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

export function paraCandidato(sugestao: SubstitutoSugerido): Candidato {
  return {
    usuarioId: sugestao.usuarioId,
    nome: sugestao.nome,
    primeiroNome: primeiroNomeDe(sugestao.nome),
    iniciais: iniciaisDoNome(sugestao.nome),
    avatar: sugestao.avatar,
    funcao: sugestao.funcao || sugestao.funcoes.join(' · '),
    status: sugestao.status,
    rotulo: rotuloDisponibilidade(sugestao),
    meta: metaDoCandidato(sugestao),
    aviso: avisoDoCandidato(sugestao),
  };
}

@Component({
  selector: 'app-substituir-folha',
  templateUrl: './substituir-folha.component.html',
  styleUrl: './substituir-folha.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SubstituirFolhaComponent implements OnInit, OnDestroy {
  private readonly escalacoes = inject(EscalacaoService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  readonly repertorioId = input.required<number>();
  readonly pessoa = input.required<PessoaASubstituir>();
  readonly fechar = output<void>();
  readonly substituido = output<Substituicao>();

  readonly carregando = signal(true);
  readonly erroCarga = signal('');
  readonly candidatos = signal<Candidato[]>([]);
  readonly escolhidoId = signal<number | null>(null);
  readonly salvando = signal(false);
  readonly erroSalvar = signal('');

  readonly primeiroNome = computed(() => primeiroNomeDe(this.pessoa().nome));
  readonly funcoesTexto = computed(() => this.pessoa().funcoes.join(' · ') || 'o mesmo instrumento');
  readonly escolhido = computed(() => this.candidatos().find(c => c.usuarioId === this.escolhidoId()) ?? null);
  readonly avisoEscolhido = computed(() => this.escolhido()?.aviso ?? null);
  readonly rotuloConfirmar = computed(() => {
    const escolhido = this.escolhido();
    if (!escolhido) return 'Substituir';
    return escolhido.status === 'disponivel'
      ? `Substituir por ${escolhido.primeiroNome}`
      : 'Substituir mesmo assim';
  });

  private focoAnterior: HTMLElement | null = null;
  private overflowAnterior = '';

  ngOnInit(): void {
    const ativo = document.activeElement;
    this.focoAnterior = ativo instanceof HTMLElement && ativo !== document.body ? ativo : null;
    this.overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>('.folha')?.focus(), {
      injector: this.injector,
    });
    this.carregar();
  }

  ngOnDestroy(): void {
    document.body.style.overflow = this.overflowAnterior;
    if (this.focoAnterior?.isConnected) this.focoAnterior.focus();
  }

  carregar(): void {
    this.carregando.set(true);
    this.erroCarga.set('');
    this.escalacoes.getSubstitutos(this.repertorioId(), this.pessoa().usuarioId).subscribe({
      next: res => {
        this.candidatos.set(res.data.map(paraCandidato));
        this.carregando.set(false);
      },
      error: (falha: unknown) => {
        this.erroCarga.set(mensagemDoErro(falha, 'Não foi possível buscar os substitutos.'));
        this.carregando.set(false);
      },
    });
  }

  escolher(usuarioId: number): void {
    this.escolhidoId.set(usuarioId);
    this.erroSalvar.set('');
  }

  confirmar(): void {
    const escolhido = this.escolhido();
    if (!escolhido || this.salvando()) return;
    this.salvando.set(true);
    this.erroSalvar.set('');
    this.escalacoes.substituir(this.repertorioId(), this.pessoa().usuarioId, escolhido.usuarioId).subscribe({
      next: () => {
        this.salvando.set(false);
        this.substituido.emit({ de: this.pessoa().nome, para: escolhido.nome });
      },
      error: (falha: unknown) => {
        this.salvando.set(false);
        this.erroSalvar.set(mensagemDoErro(falha, 'Não foi possível substituir. Tente novamente.'));
      },
    });
  }

  @HostListener('document:keydown.escape')
  pedirFechar(): void {
    if (!this.salvando()) this.fechar.emit();
  }

  @HostListener('keydown', ['$event'])
  prenderFoco(evento: KeyboardEvent): void {
    if (evento.key !== 'Tab') return;
    const focaveis = Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>(FOCAVEIS));
    if (focaveis.length === 0) return;
    const primeiro = focaveis[0];
    const ultimo = focaveis[focaveis.length - 1];
    const ativo = document.activeElement;
    if (evento.shiftKey && (ativo === primeiro || ativo?.classList.contains('folha'))) {
      evento.preventDefault();
      ultimo.focus();
    } else if (!evento.shiftKey && ativo === ultimo) {
      evento.preventDefault();
      primeiro.focus();
    }
  }
}
