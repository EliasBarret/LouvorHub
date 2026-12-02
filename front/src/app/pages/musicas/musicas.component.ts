import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { MusicaService } from '../../services/musica.service';
import { AuthService } from '../../services/auth.service';
import { Musica, MusicaHistoricoItem } from '../../models';
import { FolhaComponent } from '../nova-escala/folhas/folha.component';
import { CapaMusicaComponent } from '../biblioteca/capa-musica.component';
import { normalizar, tomDaMusica } from '../biblioteca/biblioteca.util';

type Aba = 'musicas' | 'medleys' | 'artistas';

interface LinhaMusica {
  musica: Musica;
  detalhe: string;
  tom: string;
}

interface Artista {
  nome: string;
  total: number;
}

/** Biblioteca: músicas, medleys e artistas da igreja. */
@Component({
  selector: 'app-musicas',
  imports: [DatePipe, RouterLink, FolhaComponent, CapaMusicaComponent],
  templateUrl: './musicas.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MusicasComponent {
  private readonly musicaService = inject(MusicaService);
  private readonly router = inject(Router);

  protected readonly ehAdm = inject(AuthService).getUsuarioLogado()?.perfil === 'ADM';

  protected readonly carregando = signal(true);
  protected readonly erro = signal(false);
  private readonly todas = signal<Musica[]>([]);
  protected readonly termo = signal('');
  protected readonly aba = signal<Aba>('musicas');
  protected readonly artista = signal<string | null>(null);

  protected readonly historicoDe = signal<Musica | null>(null);
  protected readonly historico = signal<MusicaHistoricoItem[]>([]);
  protected readonly historicoCarregando = signal(false);

  private readonly musicas = computed(() => this.todas().filter((m) => m.formato !== 'medley'));
  private readonly medleys = computed(() => this.todas().filter((m) => m.formato === 'medley'));

  private readonly artistas = computed<Artista[]>(() => {
    const contagem = new Map<string, Artista>();
    for (const musica of this.musicas()) {
      const nome = musica.artista.trim() || 'Sem artista';
      const chave = normalizar(nome);
      const atual = contagem.get(chave);
      if (atual) atual.total++;
      else contagem.set(chave, { nome, total: 1 });
    }
    return [...contagem.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt', { sensitivity: 'base' }));
  });

  protected readonly abas = computed(() => [
    { id: 'musicas' as const, rotulo: 'Músicas', total: this.musicas().length },
    { id: 'medleys' as const, rotulo: 'Medleys', total: this.medleys().length },
    { id: 'artistas' as const, rotulo: 'Artistas', total: this.artistas().length },
  ]);

  /** Com busca, as abas somem e o resultado junta músicas e medleys. */
  protected readonly buscando = computed(() => normalizar(this.termo()).length > 0);

  protected readonly linhas = computed<LinhaMusica[]>(() => {
    const termo = normalizar(this.termo());
    let base: Musica[];
    if (termo) {
      base = this.todas().filter((m) => normalizar(`${m.titulo} ${m.artista}`).includes(termo));
    } else if (this.aba() === 'medleys') {
      base = this.medleys();
    } else if (this.aba() === 'artistas') {
      const artista = this.artista();
      base = artista ? this.musicas().filter((m) => normalizar(m.artista.trim() || 'Sem artista') === normalizar(artista)) : [];
    } else {
      base = this.musicas();
    }
    return base.map((musica) => ({ musica, detalhe: this.detalhe(musica), tom: tomDaMusica(musica) }));
  });

  protected readonly listaArtistas = computed(() =>
    !this.buscando() && this.aba() === 'artistas' && !this.artista() ? this.artistas() : [],
  );

  constructor() {
    this.carregar();
  }

  protected carregar(): void {
    this.carregando.set(true);
    this.erro.set(false);
    // A biblioteca de uma igreja cabe numa página; o filtro é local para responder na hora.
    this.musicaService.getMusicas(0, 1000).subscribe({
      next: (res) => {
        this.todas.set(res.data.conteudo);
        this.carregando.set(false);
      },
      error: () => {
        this.erro.set(true);
        this.carregando.set(false);
      },
    });
  }

  protected digitar(evento: Event): void {
    this.termo.set((evento.target as HTMLInputElement).value);
  }

  protected escolherAba(aba: Aba): void {
    this.aba.set(aba);
    this.artista.set(null);
  }

  protected abrir(musica: Musica): void {
    this.router.navigate(['/musicas', musica.id, 'editar']);
  }

  protected abrirHistorico(musica: Musica): void {
    this.historicoDe.set(musica);
    this.historico.set([]);
    this.historicoCarregando.set(true);
    this.musicaService.getMusicaHistorico(musica.id).subscribe({
      next: (res) => {
        this.historico.set(res.data);
        this.historicoCarregando.set(false);
      },
      error: () => this.historicoCarregando.set(false),
    });
  }

  protected fecharHistorico(): void {
    this.historicoDe.set(null);
  }

  private detalhe(musica: Musica): string {
    if (musica.formato === 'medley') {
      const partes = musica.partes?.length ?? 0;
      return `Medley · ${partes} partes${musica.artista ? ' · ' + musica.artista : ''}`;
    }
    const versoes = musica.versoes?.length ?? 1;
    return versoes > 1 ? `${musica.artista} · ${versoes} versões` : musica.artista;
  }
}
