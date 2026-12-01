import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { EscalacaoService } from '../../../services/escalacao.service';
import { PresencaForm, PresencaResposta, StatusPresenca } from '../../../models';
import { mensagemDoErro } from '../../../utils/mensagem-erro';

export const MOTIVOS_RECUSA = ['Viagem', 'Trabalho', 'Saúde', 'Compromisso familiar', 'Outro'] as const;
export const LIMITE_MOTIVO = 200;
const SEPARADOR_MOTIVO = ' · ';
const MENSAGEM_PADRAO = 'Não foi possível salvar sua resposta. Tente novamente.';

/** 'Viagem', 'Viagem · detalhe digitado' ou só o texto digitado; undefined quando nada foi informado. */
export function montarMotivo(motivo: string | null, detalhe: string): string | undefined {
  const texto = detalhe.trim();
  const rotulo = motivo === 'Outro' && texto ? '' : (motivo ?? '');
  const completo = [rotulo, texto].filter(Boolean).join(SEPARADOR_MOTIVO);
  return completo ? completo.slice(0, LIMITE_MOTIVO) : undefined;
}

/** Quanto sobra para o texto digitado depois do rótulo, para o motivo inteiro caber em 200 caracteres. */
export function limiteDoDetalhe(motivo: string | null): number {
  if (!motivo || motivo === 'Outro') return LIMITE_MOTIVO;
  return LIMITE_MOTIVO - motivo.length - SEPARADOR_MOTIVO.length;
}

@Component({
  selector: 'app-presenca-card',
  templateUrl: './presenca-card.component.html',
  styleUrl: './presenca-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PresencaCardComponent {
  private readonly escalacoes = inject(EscalacaoService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  readonly repertorioId = input.required<number>();
  readonly status = input<StatusPresenca>('pendente');
  readonly motivoRecusa = input<string | null>(null);
  readonly respondido = output<PresencaResposta>();

  readonly motivos = MOTIVOS_RECUSA;
  readonly alterando = signal(false);
  readonly recusando = signal(false);
  readonly salvando = signal<PresencaForm['status'] | null>(null);
  readonly erro = signal('');
  readonly motivoEscolhido = signal<string | null>(null);
  readonly detalhe = signal('');

  readonly perguntando = computed(() => this.status() === 'pendente' || this.alterando());
  readonly limiteDetalhe = computed(() => limiteDoDetalhe(this.motivoEscolhido()));

  alterar(): void {
    this.erro.set('');
    this.alterando.set(true);
    this.focarCartao();
  }

  abrirRecusa(): void {
    this.erro.set('');
    this.recusando.set(true);
    this.focarCartao();
  }

  cancelar(): void {
    this.fecharPergunta();
    this.focarCartao();
  }

  escolherMotivo(motivo: string): void {
    this.motivoEscolhido.set(this.motivoEscolhido() === motivo ? null : motivo);
    this.detalhe.update(texto => texto.slice(0, this.limiteDetalhe()));
  }

  digitar(evento: Event): void {
    this.detalhe.set((evento.target as HTMLTextAreaElement).value);
  }

  responder(status: PresencaForm['status']): void {
    if (this.salvando()) return;
    if (status === 'confirmado' && this.status() === 'confirmado') {
      this.cancelar();
      return;
    }
    const motivo = status === 'recusado' ? montarMotivo(this.motivoEscolhido(), this.detalhe()) : undefined;
    const form: PresencaForm = motivo ? { status, motivo } : { status };
    this.erro.set('');
    this.salvando.set(status);
    this.escalacoes.responderPresenca(this.repertorioId(), form).subscribe({
      next: res => {
        this.salvando.set(null);
        if (!res.sucesso) {
          this.erro.set(res.mensagem || MENSAGEM_PADRAO);
          return;
        }
        this.fecharPergunta();
        this.respondido.emit(res.data);
        this.focarCartao();
      },
      error: (falha: unknown) => {
        this.salvando.set(null);
        this.erro.set(mensagemDoErro(falha, MENSAGEM_PADRAO));
      },
    });
  }

  private fecharPergunta(): void {
    this.alterando.set(false);
    this.recusando.set(false);
    this.motivoEscolhido.set(null);
    this.detalhe.set('');
    this.erro.set('');
  }

  /** O botão tocado sai da tela a cada troca de estado; o foco vai para o cartão. */
  private focarCartao(): void {
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLElement>('[data-foco]')?.focus(),
      { injector: this.injector },
    );
  }
}
