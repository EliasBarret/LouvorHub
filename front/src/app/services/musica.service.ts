import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, tap, of } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { Musica, MusicaForm, MusicaHistoricoItem, Tag, UsoMusica, ApiResponse, PageResponse } from '../models';

@Injectable({ providedIn: 'root' })
export class MusicaService {
  private readonly api = `${environment.apiUrl}/musicas`;
  private tagsCache: Tag[] = [];

  constructor(private http: HttpClient) {}

  // ─── Músicas ─────────────────────────────────────────────────────────────

  getMusicas(pagina = 0, tamanhoPagina = 50): Observable<ApiResponse<PageResponse<Musica>>> {
    return this.http.get<ApiResponse<PageResponse<Musica>>>(
      `${this.api}?pagina=${pagina}&tamanhoPagina=${tamanhoPagina}`,
    );
  }

  buscarMusicas(q: string): Observable<ApiResponse<Musica[]>> {
    const params = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
    return this.http.get<ApiResponse<Musica[]>>(`${this.api}/buscar${params}`);
  }

  getMusicaById(id: number): Observable<ApiResponse<Musica>> {
    return this.http.get<ApiResponse<Musica>>(`${this.api}/${id}`);
  }

  createMusica(form: MusicaForm): Observable<ApiResponse<Musica>> {
    const tagIds = this.resolveTagIds(form.tags);
    const payload = { ...form, tagIds };
    return this.http.post<ApiResponse<Musica>>(this.api, payload);
  }

  updateMusica(id: number, form: MusicaForm): Observable<ApiResponse<Musica>> {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { tags, ...rest } = form;
    const payload = { ...rest };
    return this.http.put<ApiResponse<Musica>>(`${this.api}/${id}`, payload);
  }

  deleteMusica(id: number): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${this.api}/${id}`);
  }

  getMusicaHistorico(id: number): Observable<ApiResponse<MusicaHistoricoItem[]>> {
    return this.http.get<ApiResponse<MusicaHistoricoItem[]>>(`${this.api}/${id}/historico`);
  }

  /** Última vez, próxima vez e vezes no período de cada música já usada pela igreja. */
  getUso(opcoes: { igrejaId?: number; meses?: number; excluirRepertorioId?: number } = {}): Observable<ApiResponse<UsoMusica[]>> {
    let params = new HttpParams();
    if (opcoes.igrejaId !== undefined) params = params.set('igrejaId', opcoes.igrejaId);
    if (opcoes.meses !== undefined) params = params.set('meses', opcoes.meses);
    if (opcoes.excluirRepertorioId !== undefined) params = params.set('excluirRepertorioId', opcoes.excluirRepertorioId);
    return this.http.get<ApiResponse<UsoMusica[]>>(`${this.api}/uso`, { params });
  }

  // ─── Metadados ───────────────────────────────────────────────────────────

  getTags(): Observable<ApiResponse<Tag[]>> {
    return this.http.get<ApiResponse<Tag[]>>(`${this.api}/tags`).pipe(
      tap(res => { this.tagsCache = res.data; }),
    );
  }

  getTons(): Observable<ApiResponse<string[]>> {
    return this.http.get<ApiResponse<string[]>>(`${this.api}/tons`);
  }

  getInstrumentos(): Observable<ApiResponse<string[]>> {
    return this.http.get<ApiResponse<string[]>>(`${this.api}/instrumentos`);
  }

  getMusicasSnapshot(): Musica[] { return []; }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  private resolveTagIds(tagNames: string[]): number[] {
    if (!tagNames?.length) return [];
    return tagNames
      .map(nome => this.tagsCache.find(t => t.nome === nome)?.id)
      .filter((id): id is number => id !== undefined);
  }
}


