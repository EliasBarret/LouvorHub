import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { EscalacaoService } from '../../../services/escalacao.service';
import { StatusPresenca, VisaoGeralConfirmacoes } from '../../../models';
import { compararFuncoes, funcaoDoInstrumento } from '../../../utils/funcoes';
import { mensagemDoErro } from '../../../utils/mensagem-erro';
import { iniciaisDoNome, primeiroNomeDe } from '../../../utils/nome-pessoa';
import { SubstituirFolhaComponent, Substituicao } from '../substituir-folha/substituir-folha.component';

export interface PessoaPresenca {
  usuarioId: number;
  nome: string;
  primeiroNome: string;
  iniciais: string;
  avatar: string | null;
  funcoes: string[];
  status: StatusPresenca;
  motivo: string | null;
  respondidoEm: string | null;
}

interface Aviso {
  tipo: 'ok' | 'info' | 'erro';
  texto: string;
}

type EstadoLembrete = 'enviando' | 'enviado' | 'recente';

const SEM_RESPOSTA = 'Não foi possível enviar o lembrete.';
const LEMBRETE_RECENTE = 'Lembrete já enviado há pouco.';

/** Quem recusou vem primeiro (pede ação), depois quem não respondeu e por fim quem confirmou. */
const ORDEM_STATUS: Record<StatusPresenca, number> = { recusado: 0, pendente: 1, confirmado: 2 };

export function montarPessoasPresenca(visaoGeral: VisaoGeralConfirmacoes): PessoaPresenca[] {
  return visaoGeral.porMusico
    .map(porMusico => {
      const funcoes = new Set(porMusico.musicasComConfirmacao.map(item => funcaoDoInstrumento(item.instrumento)));
      return {
        usuarioId: porMusico.usuario.id,
        nome: porMusico.usuario.nome,
        primeiroNome: primeiroNomeDe(porMusico.usuario.nome),
        iniciais: iniciaisDoNome(porMusico.usuario.nome),
        avatar: porMusico.usuario.avatar,
        funcoes: [...funcoes].sort(compararFuncoes),
        status: porMusico.statusPresenca ?? 'pendente',
        motivo: porMusico.motivoRecusa ?? null,
        respondidoEm: porMusico.respondidoEm ?? null,
      };
    })
    .sort((a, b) => ORDEM_STATUS[a.status] - ORDEM_STATUS[b.status] || a.nome.localeCompare(b.nome, 'pt-BR'));
}

@Component({
  selector: 'app-presenca-secao',
  imports: [DatePipe, SubstituirFolhaComponent],
  templateUrl: './presenca-secao.component.html',
  styleUrl: './presenca-secao.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PresencaSecaoComponent {
  private readonly escalacoes = inject(EscalacaoService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  readonly repertorioId = input.required<number>();
  readonly visaoGeral = input.required<VisaoGeralConfirmacoes>();
  readonly podeGerenciar = input(false);
  /** A equipe mudou (substituição): quem exibe esta seção deve recarregar as confirmações. */
  readonly atualizado = output<void>();

  readonly icones: Record<StatusPresenca, string> = { confirmado: 'check', pendente: 'schedule', recusado: 'close' };
  readonly rotulos: Record<StatusPresenca, string> = {
    confirmado: 'Confirmou',
    pendente: 'Aguardando',
    recusado: 'Não poderá',
  };

  readonly pessoas = computed(() => montarPessoasPresenca(this.visaoGeral()));
  readonly resumo = computed(
    () => this.visaoGeral().presenca ?? { total: 0, confirmados: 0, pendentes: 0, recusados: 0 },
  );

  readonly aviso = signal<Aviso | null>(null);
  readonly avisosLinha = signal<Record<number, Aviso>>({});
  readonly lembretes = signal<Record<number, EstadoLembrete>>({});
  readonly enviandoTodos = signal(false);
  readonly menuAberto = signal<number | null>(null);
  readonly substituindo = signal<PessoaPresenca | null>(null);

  percentual(parte: number): number {
    const { total } = this.resumo();
    return total > 0 ? (parte / total) * 100 : 0;
  }

  lembrar(pessoa: PessoaPresenca): void {
    if (this.lembretes()[pessoa.usuarioId] === 'enviando') return;
    this.definirLembrete(pessoa.usuarioId, 'enviando');
    this.avisarLinha(pessoa.usuarioId, null);
    this.escalacoes.lembrarPresenca(this.repertorioId(), pessoa.usuarioId).subscribe({
      next: res => {
        const enviado = res.data.enviados > 0;
        this.definirLembrete(pessoa.usuarioId, enviado ? 'enviado' : 'recente');
        this.avisarLinha(
          pessoa.usuarioId,
          enviado
            ? { tipo: 'ok', texto: `Lembrete enviado para ${pessoa.primeiroNome}.` }
            : { tipo: 'info', texto: LEMBRETE_RECENTE },
        );
      },
      error: (falha: unknown) => {
        this.definirLembrete(pessoa.usuarioId, null);
        this.avisarLinha(pessoa.usuarioId, { tipo: 'erro', texto: mensagemDoErro(falha, SEM_RESPOSTA) });
      },
    });
  }

  lembrarTodos(): void {
    if (this.enviandoTodos()) return;
    this.enviandoTodos.set(true);
    this.aviso.set(null);
    this.escalacoes.lembrarPresenca(this.repertorioId()).subscribe({
      next: res => {
        this.enviandoTodos.set(false);
        const { enviados, pendentes } = res.data;
        this.aviso.set(this.avisoDeLembreteGeral(enviados, pendentes));
        if (enviados > 0 && enviados === pendentes) {
          this.pessoas()
            .filter(pessoa => pessoa.status === 'pendente')
            .forEach(pessoa => this.definirLembrete(pessoa.usuarioId, 'enviado'));
        }
      },
      error: (falha: unknown) => {
        this.enviandoTodos.set(false);
        this.aviso.set({ tipo: 'erro', texto: mensagemDoErro(falha, SEM_RESPOSTA) });
      },
    });
  }

  alternarMenu(usuarioId: number, evento: Event): void {
    evento.stopPropagation();
    const abrir = this.menuAberto() !== usuarioId;
    this.menuAberto.set(abrir ? usuarioId : null);
    if (abrir) {
      afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>('[role="menuitem"]')?.focus(), {
        injector: this.injector,
      });
    }
  }

  abrirSubstituir(pessoa: PessoaPresenca): void {
    this.menuAberto.set(null);
    this.substituindo.set(pessoa);
  }

  fecharSubstituir(): void {
    const pessoa = this.substituindo();
    this.substituindo.set(null);
    if (!pessoa) return;
    // O item de menu que abriu a folha já saiu da tela: o foco volta para o botão "Mais ações" da pessoa.
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLElement>(`[data-menu="${pessoa.usuarioId}"]`)?.focus(),
      { injector: this.injector },
    );
  }

  aoSubstituir(substituicao: Substituicao): void {
    this.substituindo.set(null);
    this.aviso.set({
      tipo: 'ok',
      texto: `${primeiroNomeDe(substituicao.de)} foi substituído(a) por ${primeiroNomeDe(substituicao.para)}, que recebeu o pedido de presença.`,
    });
    this.atualizado.emit();
  }

  aoSairDoMenu(evento: FocusEvent): void {
    const area = evento.currentTarget as HTMLElement;
    if (!area.contains(evento.relatedTarget as Node | null)) this.menuAberto.set(null);
  }

  @HostListener('document:click')
  fecharMenu(): void {
    this.menuAberto.set(null);
  }

  @HostListener('document:keydown.escape')
  aoApertarEsc(): void {
    const aberto = this.menuAberto();
    if (aberto === null) return;
    this.menuAberto.set(null);
    this.host.nativeElement.querySelector<HTMLElement>(`[data-menu="${aberto}"]`)?.focus();
  }

  private avisoDeLembreteGeral(enviados: number, pendentes: number): Aviso {
    if (enviados === 0) return { tipo: 'info', texto: LEMBRETE_RECENTE };
    const pessoas = (n: number) => `${n} ${n === 1 ? 'pessoa' : 'pessoas'}`;
    return enviados < pendentes
      ? { tipo: 'ok', texto: `Lembrete enviado para ${enviados} de ${pessoas(pendentes)}. As demais já foram lembradas há pouco.` }
      : { tipo: 'ok', texto: `Lembrete enviado para ${pessoas(enviados)}.` };
  }

  private definirLembrete(usuarioId: number, estado: EstadoLembrete | null): void {
    this.lembretes.update(atual => this.comChave(atual, usuarioId, estado));
  }

  private avisarLinha(usuarioId: number, aviso: Aviso | null): void {
    this.avisosLinha.update(atual => this.comChave(atual, usuarioId, aviso));
  }

  private comChave<T>(registro: Record<number, T>, chave: number, valor: T | null): Record<number, T> {
    const copia = { ...registro };
    if (valor === null) delete copia[chave];
    else copia[chave] = valor;
    return copia;
  }
}
