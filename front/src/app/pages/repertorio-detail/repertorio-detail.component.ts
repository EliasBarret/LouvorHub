import { Component, HostListener, OnInit, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TomDisplayPipe } from '../../pipes/tom-display.pipe';
import { Router, ActivatedRoute } from '@angular/router';
import { MockApiService } from '../../services/mock-api.service';
import { EscalacaoService } from '../../services/escalacao.service';
import { DetalheEscalacao, MusicaRepertorio, PresencaResposta, Repertorio, StatusPresenca, Tag, Usuario } from '../../models';
import { getNavigationReturnUrl } from '../../utils/navigation-return';
import { mensagemDoErro } from '../../utils/mensagem-erro';
import { CompartilharEscalaComponent } from './compartilhar-escala/compartilhar-escala.component';
import { EquipeMusicaComponent } from './equipe-musica/equipe-musica.component';
import { PaletaCoresCardComponent } from './paleta-cores-card/paleta-cores-card.component';
import { PresencaCardComponent } from './presenca-card/presenca-card.component';

@Component({
  selector: 'app-repertorio-detail',
  imports: [
    CommonModule,
    TomDisplayPipe,
    CompartilharEscalaComponent,
    EquipeMusicaComponent,
    PaletaCoresCardComponent,
    PresencaCardComponent,
  ],
  templateUrl: './repertorio-detail.component.html',
  styleUrl: './repertorio-detail.component.scss',
})
export class RepertorioDetailComponent implements OnInit {
  repertorio: Repertorio | null = null;
  detalheEscalacao: DetalheEscalacao | null = null;
  confirmandoMap = new Map<number, boolean>();
  tags: Tag[] = [];
  usuarioLogado: Usuario | null = null;
  sonoplastas: Usuario[] = [];
  isLoading = true;
  excluindo = false;
  erro = '';
  escalacaoRecolhido = false;
  compartilharAberto = false;
  openMenuMusicaId: number | null = null;
  /** Música cuja condução está sendo gravada. */
  salvandoConducaoId: number | null = null;
  /** Cartão de presença: com a presença confirmada ele some e é reaberto pelo botão "Alterar presença". */
  readonly presencaCard = viewChild<PresencaCardComponent>('presencaCard');
  private readonly returnUrl: string;

  @HostListener('document:click')
  onDocumentClick(): void {
    this.openMenuMusicaId = null;
  }

  toggleMusicMenu(id: number, event: MouseEvent): void {
    event.stopPropagation();
    this.openMenuMusicaId = this.openMenuMusicaId === id ? null : id;
  }

  constructor(
    private api: MockApiService,
    private escalacaoService: EscalacaoService,
    private router: Router,
    private route: ActivatedRoute,
  ) {
    this.returnUrl = getNavigationReturnUrl(this.router, '/repertorios');
  }

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));

    this.api.getUsuarioLogado().subscribe(res => {
      this.usuarioLogado = res.data;
    });

    this.api.getTags().subscribe(res => {
      this.tags = res.data;
    });

    this.api.getRepertorioById(id).subscribe({
      next: res => {
        this.repertorio = res.data;
        this.sonoplastas = (res.data.escalacoes ?? [])
          .flatMap((escalacao) =>
            escalacao.usuario?.perfil === 'Sonoplasta' ? [escalacao.usuario] : [],
          )
          .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
        this.isLoading = false;

        this.escalacaoService.getDetalheEscalacao(id).subscribe(det => {
          if (det.sucesso) {
            this.detalheEscalacao = det.data;
          }
        });
      },
      error: falha => {
        this.isLoading = false;
        this.erro = mensagemDoErro(falha, 'Não foi possível carregar a escala.');
      },
    });
  }

  confirmarMusica(musicaId: number, status: 'conhece' | 'nao_conhece'): void {
    if (!this.detalheEscalacao) return;
    this.confirmandoMap.set(musicaId, true);
    const form = {
      escalacaoMusicoId: this.detalheEscalacao.escalacaoMusico.id,
      musicaId,
      status,
    };
    this.escalacaoService.confirmarMusica(form).subscribe(res => {
      this.confirmandoMap.set(musicaId, false);
      if (res.sucesso && this.detalheEscalacao) {
        const atualizadas = this.detalheEscalacao.musicasComConfirmacao.map(mc =>
          mc.musica.id === musicaId ? { ...mc, confirmacao: status } : mc,
        );
        this.detalheEscalacao = {
          ...this.detalheEscalacao,
          musicasComConfirmacao: atualizadas,
        };
      }
    });
  }

  todasMusicasConfirmadas(): boolean {
    return !!this.detalheEscalacao?.musicasComConfirmacao.every(mc => mc.confirmacao !== 'pendente');
  }

  /** Quem está escalado (exceto sonoplasta) responde a presença quando a escala pede confirmação. */
  get mostrarPresenca(): boolean {
    const pedirConfirmacao = this.repertorio?.pedirConfirmacao ?? this.detalheEscalacao?.repertorio.pedirConfirmacao;
    return !!pedirConfirmacao && !!this.detalheEscalacao && !!this.usuarioLogado && this.usuarioLogado.perfil !== 'Sonoplasta';
  }

  get statusPresenca(): StatusPresenca {
    return this.detalheEscalacao?.escalacaoMusico.statusPresenca ?? 'pendente';
  }

  get recusouPresenca(): boolean {
    return this.mostrarPresenca && this.statusPresenca === 'recusado';
  }

  aoResponderPresenca(resposta: PresencaResposta): void {
    if (!this.detalheEscalacao) return;
    this.detalheEscalacao = {
      ...this.detalheEscalacao,
      escalacaoMusico: {
        ...this.detalheEscalacao.escalacaoMusico,
        statusPresenca: resposta.statusPresenca,
        motivoRecusa: resposta.motivoRecusa,
        respondidoEm: resposta.respondidoEm,
      },
    };
  }

  toggleEscalacaoCard(): void {
    if (!this.escalacaoRecolhido && !this.todasMusicasConfirmadas()) return;
    this.escalacaoRecolhido = !this.escalacaoRecolhido;
  }

  goBack(): void {
    this.router.navigateByUrl(this.returnUrl);
  }

  goToEditarMusica(musicaId: number): void {
    this.router.navigate(['/musicas', musicaId, 'editar'], { state: { returnUrl: this.returnUrl } });
  }

  goToNovaMusica(): void {
    this.router.navigate(['/musicas/nova'], { state: { returnUrl: this.returnUrl } });
  }

  goToEditar(): void {
    if (!this.repertorio) return;
    this.router.navigate(['/repertorios', this.repertorio.id, 'editar'], { state: { returnUrl: this.returnUrl } });
  }

  podeEditar(): boolean {
    const perfil = this.usuarioLogado?.perfil;
    return perfil === 'ADM' || perfil === 'Pastor' || perfil === 'Ministro';
  }

  excluirEscala(): void {
    if (!this.repertorio || !this.podeEditar() || this.excluindo) return;
    const { id, nome, dataCulto } = this.repertorio;
    if (!window.confirm(`Excluir a escala "${nome}" de ${dataCulto}? As confirmações também serão excluídas. Esta ação não pode ser desfeita.`)) return;

    this.erro = '';
    this.excluindo = true;
    this.api.deleteRepertorio(id).subscribe({
      next: () => this.router.navigateByUrl('/repertorios', { replaceUrl: true }),
      error: falha => {
        this.excluindo = false;
        this.erro = mensagemDoErro(falha, 'Não foi possível excluir a escala. Tente novamente.');
      },
    });
  }

  /** Troca quem conduz a música na hora (otimista); se a API recusar, volta como estava. */
  definirConducao(musica: MusicaRepertorio, usuarioId: number | null): void {
    if (!this.repertorio || !this.podeEditar() || this.salvandoConducaoId !== null) return;
    const anterior = this.repertorio;
    const pessoa = [...musica.cantores, ...musica.musicos].find(p => p.id === usuarioId);
    const conducao = pessoa ? { id: pessoa.id, nome: pessoa.nome } : null;
    const trocar = (m: MusicaRepertorio) => (m.id === musica.id ? { ...m, conducao } : m);
    this.repertorio = {
      ...anterior,
      musicas: anterior.musicas?.map(trocar),
      blocos: anterior.blocos?.map(bloco => ({ ...bloco, musicas: bloco.musicas.map(trocar) })),
    };

    this.erro = '';
    this.salvandoConducaoId = musica.id;
    this.api.definirConducao(anterior.id, musica.id, usuarioId).subscribe({
      next: res => {
        this.salvandoConducaoId = null;
        this.repertorio = res.data;
      },
      error: falha => {
        this.salvandoConducaoId = null;
        this.repertorio = anterior;
        this.erro = mensagemDoErro(falha, 'Não foi possível salvar a condução. Tente novamente.');
      },
    });
  }

  goToConfirmacoes(): void {
    if (!this.repertorio) return;
    this.router.navigate(['/repertorios', this.repertorio.id, 'confirmacoes'], { state: { returnUrl: this.returnUrl } });
  }

  getStatusClass(status: string): string {
    return `status-${status}`;
  }

  getStatusLabel(status: string): string {
    const labels: Record<string, string> = {
      aguardando_aprovacao: 'Aguardando Aprovação',
      aprovado: 'Aprovado',
      reprovado: 'Reprovado',
    };
    return labels[status] ?? status;
  }

  /** Rótulo curto do status, para caber ao lado dos botões no celular. */
  getStatusLabelCurto(status: string): string {
    return status === 'aguardando_aprovacao' ? 'Aguard. aprovação' : this.getStatusLabel(status);
  }

  getTagCor(tagNome: string): string {
    return this.tags.find(t => t.nome === tagNome)?.cor ?? '#6B7280';
  }
}
