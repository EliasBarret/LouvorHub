import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { RascunhoEscala } from './nova-escala.models';

const CHAVE = 'louvorhub:escala-em-andamento:v1';
/** Passado esse tempo, a ida à biblioteca conta como abandonada (o rascunho de uma escala existente envelhece). */
const VALIDADE_MS = 3 * 60 * 60 * 1000;

/** Escala que ficou esperando enquanto a pessoa cadastra músicas na biblioteca. */
export interface EscalaEmAndamento {
  rascunho: RascunhoEscala;
  /** "Culto da Manhã · Dom 06/12" */
  rotulo: string;
  /** Para onde o assistente vai ao ser fechado (ex.: "Gerar o mês"). */
  returnUrl: string;
  /** Músicas da biblioteca que entram na escala na volta, na ordem em que foram separadas. */
  musicaIds: number[];
  guardadaEm: number;
}

/** A música já está na escala ou entra nela na volta. */
export function vaiParaEscala(escala: EscalaEmAndamento, musicaId: number): boolean {
  return escala.musicaIds.includes(musicaId) || escala.rascunho.musicas.some((m) => m.musicaId === musicaId);
}

/**
 * Ida e volta entre o assistente de escala e a biblioteca (`/musicas/adicionar` e as telas que saem dele).
 * Fica na sessão da aba porque o rascunho de uma escala existente só existe na memória do assistente.
 */
@Injectable({ providedIn: 'root' })
export class EscalaEmAndamentoService {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  guardar(rascunho: RascunhoEscala, rotulo: string, returnUrl: string): void {
    this.gravar({ rascunho, rotulo, returnUrl, musicaIds: [], guardadaEm: Date.now() });
  }

  ler(): EscalaEmAndamento | null {
    try {
      const bruto = sessionStorage.getItem(this.chave());
      const escala = bruto ? (JSON.parse(bruto) as EscalaEmAndamento) : null;
      if (escala && Date.now() - escala.guardadaEm < VALIDADE_MS) return escala;
    } catch {
      // Conteúdo ilegível: segue como se não houvesse escala guardada.
    }
    this.esquecer();
    return null;
  }

  /** Separa a música para entrar na escala na volta e devolve a escala atualizada. */
  incluirMusica(musicaId: number): EscalaEmAndamento | null {
    const escala = this.ler();
    if (!escala || vaiParaEscala(escala, musicaId)) return escala;
    const atualizada = { ...escala, musicaIds: [...escala.musicaIds, musicaId] };
    this.gravar(atualizada);
    return atualizada;
  }

  /** A escala guardada, se é ela que o assistente está abrindo. */
  retomar(repertorioId: number | null): EscalaEmAndamento | null {
    const escala = this.ler();
    return escala && escala.rascunho.repertorioId === repertorioId ? escala : null;
  }

  voltar(escala: EscalaEmAndamento): void {
    const id = escala.rascunho.repertorioId;
    this.router.navigate(id ? ['/repertorios', id, 'editar'] : ['/repertorios/novo']);
  }

  esquecer(): void {
    try {
      sessionStorage.removeItem(this.chave());
    } catch {
      // Sem acesso ao armazenamento da sessão: não há o que apagar.
    }
  }

  private gravar(escala: EscalaEmAndamento): void {
    try {
      sessionStorage.setItem(this.chave(), JSON.stringify(escala));
    } catch {
      // Sem espaço ou modo privado: na volta, o assistente abre a escala como ela estava salva.
    }
  }

  private chave(): string {
    return `${CHAVE}:${this.auth.getUsuarioLogado()?.id ?? 0}`;
  }
}
