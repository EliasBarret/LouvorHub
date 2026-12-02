import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  ApiResponse,
  DisponibilidadeMembro,
  Indisponibilidade,
  IndisponibilidadeForm,
  IndisponibilidadeSalva,
} from '../models';

@Injectable({ providedIn: 'root' })
export class IndisponibilidadeService {
  private readonly api = environment.apiUrl;

  constructor(private http: HttpClient) {}

  /** Minhas indisponibilidades; por padrão só as que ainda não terminaram. */
  listar(incluirPassadas = false): Observable<ApiResponse<Indisponibilidade[]>> {
    const params = incluirPassadas ? new HttpParams().set('todas', true) : undefined;
    return this.http.get<ApiResponse<Indisponibilidade[]>>(`${this.api}/indisponibilidades`, { params });
  }

  listarDoUsuario(usuarioId: number): Observable<ApiResponse<Indisponibilidade[]>> {
    return this.http.get<ApiResponse<Indisponibilidade[]>>(`${this.api}/usuarios/${usuarioId}/indisponibilidades`);
  }

  criar(form: IndisponibilidadeForm): Observable<ApiResponse<IndisponibilidadeSalva>> {
    return this.http.post<ApiResponse<IndisponibilidadeSalva>>(`${this.api}/indisponibilidades`, form);
  }

  atualizar(id: number, form: IndisponibilidadeForm): Observable<ApiResponse<IndisponibilidadeSalva>> {
    return this.http.put<ApiResponse<IndisponibilidadeSalva>>(`${this.api}/indisponibilidades/${id}`, form);
  }

  remover(id: number): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${this.api}/indisponibilidades/${id}`);
  }

  /**
   * Situação de cada membro da igreja numa data (ADM, Pastor ou Ministro da igreja).
   * `data` no formato AAAA-MM-DD.
   */
  getDisponibilidade(
    igrejaId: number,
    data: string,
    excluirRepertorioId?: number,
  ): Observable<ApiResponse<DisponibilidadeMembro[]>> {
    let params = new HttpParams().set('data', data);
    if (excluirRepertorioId !== undefined) params = params.set('excluirRepertorioId', excluirRepertorioId);
    return this.http.get<ApiResponse<DisponibilidadeMembro[]>>(
      `${this.api}/igrejas/${igrejaId}/disponibilidade`,
      { params },
    );
  }
}
