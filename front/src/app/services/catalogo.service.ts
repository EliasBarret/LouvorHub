import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  ApiResponse,
  ArtistaCatalogo,
  FaixaDetalhe,
  FaixaExterna,
  FiltroCuradoria,
  RelatorioImportacao,
  ResultadoCatalogo,
  StatusArtistaCatalogo,
} from '../models';

/** Catálogo gospel (o back consulta o Deezer e aplica o filtro anti-secular), curadoria e importação. */
@Injectable({ providedIn: 'root' })
export class CatalogoService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.apiUrl}/musicas`;

  buscar(q: string): Observable<ApiResponse<ResultadoCatalogo>> {
    const params = new HttpParams().set('q', q.trim());
    return this.http.get<ApiResponse<ResultadoCatalogo>>(`${this.api}/catalogo/buscar`, { params });
  }

  sugestoes(): Observable<ApiResponse<FaixaExterna[]>> {
    return this.http.get<ApiResponse<FaixaExterna[]>>(`${this.api}/catalogo/sugestoes`);
  }

  faixa(externoId: string): Observable<ApiResponse<FaixaDetalhe>> {
    return this.http.get<ApiResponse<FaixaDetalhe>>(`${this.api}/catalogo/faixa/${encodeURIComponent(externoId)}`);
  }

  // ─── Curadoria (ADM) ───────────────────────────────────────────────────────

  artistas(status: FiltroCuradoria): Observable<ApiResponse<ArtistaCatalogo[]>> {
    const params = new HttpParams().set('status', status);
    return this.http.get<ApiResponse<ArtistaCatalogo[]>>(`${this.api}/catalogo/artistas`, { params });
  }

  definirStatus(id: number, status: StatusArtistaCatalogo): Observable<ApiResponse<ArtistaCatalogo>> {
    return this.http.put<ApiResponse<ArtistaCatalogo>>(`${this.api}/catalogo/artistas/${id}`, { status });
  }

  bloquear(externoId: string, nome: string): Observable<ApiResponse<ArtistaCatalogo>> {
    return this.http.post<ApiResponse<ArtistaCatalogo>>(`${this.api}/catalogo/artistas/bloquear`, { externoId, nome });
  }

  // ─── Importação .xlsx ──────────────────────────────────────────────────────

  baixarModelo(): Observable<Blob> {
    return this.http.get(`${this.api}/importar/modelo`, { responseType: 'blob' });
  }

  /** Com `simular`, nada é gravado: só devolve o relatório por linha. */
  importar(arquivo: File, simular: boolean): Observable<ApiResponse<RelatorioImportacao>> {
    const corpo = new FormData();
    corpo.append('arquivo', arquivo, arquivo.name);
    const params = new HttpParams().set('simular', simular);
    return this.http.post<ApiResponse<RelatorioImportacao>>(`${this.api}/importar`, corpo, { params });
  }
}
