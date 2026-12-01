import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  Escalacao,
  EscalacaoMusico,
  EscalacaoMusicoForm,
  ConfirmacaoMusica,
  ConfirmacaoForm,
  DetalheEscalacao,
  VisaoGeralConfirmacoes,
  PresencaForm,
  PresencaResposta,
  SubstitutoSugerido,
  ApiResponse,
} from '../models';

@Injectable({ providedIn: 'root' })
export class EscalacaoService {
  private readonly apiEsc = `${environment.apiUrl}/escalacoes`;
  private readonly apiConf = `${environment.apiUrl}/confirmacoes`;

  constructor(private http: HttpClient) {}

  getMinhasEscalacoes(): Observable<ApiResponse<Escalacao[]>> {
    return this.http.get<ApiResponse<Escalacao[]>>(`${this.apiEsc}/minhas`);
  }

  getDetalheEscalacao(repertorioId: number): Observable<ApiResponse<DetalheEscalacao>> {
    return this.http.get<ApiResponse<DetalheEscalacao>>(`${this.apiEsc}/detalhe/${repertorioId}`);
  }

  escalarMusico(form: EscalacaoMusicoForm): Observable<ApiResponse<EscalacaoMusico>> {
    return this.http.post<ApiResponse<EscalacaoMusico>>(this.apiEsc, form);
  }

  removerEscalacao(escalacaoId: number): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${this.apiEsc}/${escalacaoId}`);
  }

  confirmarMusica(form: ConfirmacaoForm): Observable<ApiResponse<ConfirmacaoMusica>> {
    return this.http.post<ApiResponse<ConfirmacaoMusica>>(this.apiConf, form);
  }

  getConfirmacoesRepertorio(repertorioId: number): Observable<ApiResponse<VisaoGeralConfirmacoes>> {
    return this.http.get<ApiResponse<VisaoGeralConfirmacoes>>(`${this.apiConf}/repertorio/${repertorioId}`);
  }

  /** O próprio escalado confirma ou recusa a presença (até o início do culto). */
  responderPresenca(repertorioId: number, form: PresencaForm): Observable<ApiResponse<PresencaResposta>> {
    return this.http.patch<ApiResponse<PresencaResposta>>(`${this.apiEsc}/${repertorioId}/presenca`, form);
  }

  /** Quem pode assumir o lugar de alguém: mesmo instrumento, disponíveis primeiro. */
  getSubstitutos(repertorioId: number, usuarioId: number): Observable<ApiResponse<SubstitutoSugerido[]>> {
    return this.http.get<ApiResponse<SubstitutoSugerido[]>>(
      `${this.apiEsc}/${repertorioId}/substitutos/${usuarioId}`,
    );
  }

  /** Troca a pessoa em todas as músicas dela e envia o pedido de presença a quem entrou. */
  substituir(
    repertorioId: number,
    deUsuarioId: number,
    paraUsuarioId: number,
  ): Observable<ApiResponse<{ substituido: boolean; paraUsuarioId: number }>> {
    return this.http.post<ApiResponse<{ substituido: boolean; paraUsuarioId: number }>>(
      `${this.apiEsc}/${repertorioId}/substituir`,
      { deUsuarioId, paraUsuarioId },
    );
  }

  /** Reenvia o pedido de presença a uma pessoa ou, sem `usuarioId`, a todos os pendentes. */
  lembrarPresenca(
    repertorioId: number,
    usuarioId?: number,
  ): Observable<ApiResponse<{ enviados: number; pendentes: number }>> {
    const url = `${this.apiEsc}/${repertorioId}/lembrar${usuarioId !== undefined ? `/${usuarioId}` : ''}`;
    return this.http.post<ApiResponse<{ enviados: number; pendentes: number }>>(url, {});
  }

  getQuantidadeConfirmacoesPendentes(): number { return 0; }
}
