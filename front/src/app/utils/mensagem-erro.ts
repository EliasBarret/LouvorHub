import { HttpErrorResponse } from '@angular/common/http';

/** Mensagem enviada pela API (`mensagem`) ou o texto padrão quando a falha não traz uma. */
export function mensagemDoErro(falha: unknown, padrao: string): string {
  const corpo = falha instanceof HttpErrorResponse ? (falha.error as { mensagem?: unknown } | null) : null;
  return typeof corpo?.mensagem === 'string' && corpo.mensagem ? corpo.mensagem : padrao;
}
