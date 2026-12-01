import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  ApiResponse,
  ConfigGeracao,
  ParametrosGeracaoInfo,
  PedidoSugestao,
  PedidoSugestaoMes,
  SugestaoDoMes,
  SugestaoEscala,
} from '../models';

/** Geração automática de escalas (só ADM, Pastor e Ministro da igreja). Nada é gravado pela API. */
@Injectable({ providedIn: 'root' })
export class EscalaGeracaoService {
  private readonly api = `${environment.apiUrl}/escalas`;

  constructor(private http: HttpClient) {}

  getParametros(igrejaId: number, tipoCultoId?: number): Observable<ApiResponse<ParametrosGeracaoInfo>> {
    let params = new HttpParams().set('igrejaId', igrejaId);
    if (tipoCultoId !== undefined) params = params.set('tipoCultoId', tipoCultoId);
    return this.http.get<ApiResponse<ParametrosGeracaoInfo>>(`${this.api}/parametros`, { params });
  }

  sugerir(pedido: PedidoSugestao): Observable<ApiResponse<SugestaoEscala>> {
    return this.http.post<ApiResponse<SugestaoEscala>>(`${this.api}/sugestao`, pedido);
  }

  sugerirMes(pedido: PedidoSugestaoMes): Observable<ApiResponse<SugestaoDoMes>> {
    return this.http.post<ApiResponse<SugestaoDoMes>>(`${this.api}/sugestao-mes`, pedido);
  }

  getPreferencia(igrejaId: number, tipoCultoId: number): Observable<ApiResponse<ConfigGeracao | null>> {
    const params = new HttpParams().set('igrejaId', igrejaId).set('tipoCultoId', tipoCultoId);
    return this.http.get<ApiResponse<ConfigGeracao | null>>(`${this.api}/preferencias`, { params });
  }

  /** Salva os parâmetros como padrão do culto nesta igreja. */
  salvarPreferencia(
    igrejaId: number,
    tipoCultoId: number,
    config: Partial<ConfigGeracao>,
  ): Observable<ApiResponse<ConfigGeracao>> {
    return this.http.put<ApiResponse<ConfigGeracao>>(`${this.api}/preferencias`, { igrejaId, tipoCultoId, ...config });
  }
}
