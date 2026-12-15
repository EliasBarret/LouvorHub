import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpEvent, HttpParams } from '@angular/common/http';
import { Observable, exhaustMap, map, retry, takeUntil, takeWhile, timer } from 'rxjs';
import { environment } from '../../environments/environment';
import { AnaliseAcordes, ApiResponse, ListaAnalisesAcordes, StatusAnaliseAcordes } from '../models';

export const TAMANHO_MAXIMO_AUDIO = 20 * 1024 * 1024;
const INTERVALO_POLLING_MS = 3000;
/** O back expira análises sem resposta em 15 min; o polling desiste um pouco depois. */
const LIMITE_POLLING_MS = 16 * 60 * 1000;

export function emAndamento(status: StatusAnaliseAcordes): boolean {
  return status === 'pendente' || status === 'processando';
}

/** Detecção de acordes: pedidos, histórico e acompanhamento do processamento. */
@Injectable({ providedIn: 'root' })
export class AcordesService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.apiUrl}/acordes`;

  listar(pagina = 0, tamanho = 50): Observable<ApiResponse<ListaAnalisesAcordes>> {
    const params = new HttpParams().set('pagina', pagina).set('tamanho', tamanho);
    return this.http.get<ApiResponse<ListaAnalisesAcordes>>(this.api, { params });
  }

  obter(id: number): Observable<ApiResponse<AnaliseAcordes>> {
    return this.http.get<ApiResponse<AnaliseAcordes>>(`${this.api}/${id}`);
  }

  /** 200 quando o vídeo já foi analisado; 202 quando começou (ou já estava em) processamento. */
  analisarYoutube(link: string): Observable<ApiResponse<AnaliseAcordes>> {
    return this.http.post<ApiResponse<AnaliseAcordes>>(`${this.api}/youtube`, { link });
  }

  /** Eventos do envio (para a barra de progresso) e, no fim, a análise criada. */
  analisarUpload(arquivo: File, linkReferencia?: string): Observable<HttpEvent<ApiResponse<AnaliseAcordes>>> {
    const corpo = new FormData();
    corpo.append('arquivo', arquivo, arquivo.name);
    if (linkReferencia?.trim()) corpo.append('linkReferencia', linkReferencia.trim());
    // `ngsw-bypass`: o service worker do PWA não reenvia este POST. Repassado por ele, o arquivo
    // chegou vazio ao back em produção ("Multipart: Unexpected end of form").
    return this.http.post<ApiResponse<AnaliseAcordes>>(`${this.api}/upload`, corpo, {
      params: new HttpParams().set('ngsw-bypass', 'true'),
      reportProgress: true,
      observe: 'events',
    });
  }

  removerDoHistorico(id: number): Observable<ApiResponse<null>> {
    return this.http.delete<ApiResponse<null>>(`${this.api}/${id}/solicitacao`);
  }

  /** Consulta a cada 3 s até a análise sair de "processando" (emite também o estado final). */
  acompanhar(id: number): Observable<AnaliseAcordes> {
    return timer(0, INTERVALO_POLLING_MS).pipe(
      exhaustMap(() => this.obter(id)),
      retry({ count: 3, delay: INTERVALO_POLLING_MS }),
      map((resposta) => resposta.data),
      takeWhile((analise) => emAndamento(analise.status), true),
      takeUntil(timer(LIMITE_POLLING_MS)),
    );
  }
}
