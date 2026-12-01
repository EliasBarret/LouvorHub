import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';

import { EscalacaoService } from '../../services/escalacao.service';
import { RepertorioService } from '../../services/repertorio.service';
import { MockApiService } from '../../services/mock-api.service';
import { UsuarioService } from '../../services/usuario.service';
import {
  Repertorio,
  VisaoGeralConfirmacoes,
  ConfirmacaoPorMusico,
  Tag,
  Usuario,
} from '../../models';
import { getNavigationReturnUrl, getPreviousNavigationUrl } from '../../utils/navigation-return';
import { mensagemDoErro } from '../../utils/mensagem-erro';
import { iniciaisDoNome } from '../../utils/nome-pessoa';
import {
  ConfirmacaoDeMusica,
  montarConfirmacoesPorMusica,
  recusouPresenca,
} from './confirmacoes-por-musica';
import { PresencaSecaoComponent } from './presenca-secao/presenca-secao.component';

@Component({
  selector: 'app-status-confirmacoes',
  imports: [CommonModule, FormsModule, PresencaSecaoComponent],
  templateUrl: './status-confirmacoes.component.html',
  styleUrl: './status-confirmacoes.component.scss',
})
export class StatusConfirmacoesComponent implements OnInit {
  usuario: Usuario | null = null;
  repertorio: Repertorio | null = null;
  visaoGeral: VisaoGeralConfirmacoes | null = null;
  porMusica: ConfirmacaoDeMusica[] = [];
  tags: Tag[] = [];
  isLoading = true;
  enviando = false;
  mensagemSucesso = '';
  mensagemErro = '';
  readonly iniciais = iniciaisDoNome;
  private visaoRecebida: VisaoGeralConfirmacoes | null = null;
  private readonly previousUrl: string | null;
  private readonly returnUrl: string;

  constructor(
    private escalacaoService: EscalacaoService,
    private repertorioService: RepertorioService,
    private usuarioService: UsuarioService,
    private api: MockApiService,
    private router: Router,
    private route: ActivatedRoute,
  ) {
    this.previousUrl = getPreviousNavigationUrl(this.router);
    this.returnUrl = getNavigationReturnUrl(this.router, '/repertorios');
  }

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.api.getTags().subscribe(res => { this.tags = res.data; });
    this.usuarioService.getUsuarioLogado().subscribe(res => {
      this.usuario = res.data;
      this.aplicarVisaoGeral();
    });

    this.repertorioService.getRepertorioById(id).subscribe(res => {
      if (!res.sucesso) { this.isLoading = false; return; }
      this.repertorio = res.data;

      this.escalacaoService.getConfirmacoesRepertorio(id).subscribe(conf => {
        this.visaoRecebida = conf.data;
        this.aplicarVisaoGeral();
        this.isLoading = false;
      });
    });
  }

  /** Recarrega as confirmações depois de uma mudança na equipe (substituição). */
  recarregar(): void {
    if (!this.repertorio) return;
    this.escalacaoService.getConfirmacoesRepertorio(this.repertorio.id).subscribe({
      next: conf => {
        this.visaoRecebida = conf.data;
        this.aplicarVisaoGeral();
      },
      error: (falha: unknown) => {
        this.mensagemErro = mensagemDoErro(falha, 'Não foi possível atualizar as confirmações.');
      },
    });
  }

  /** Sonoplasta nunca vê a presença: para ele a escala se comporta como se não a pedisse. */
  private aplicarVisaoGeral(): void {
    const recebida = this.visaoRecebida;
    if (!recebida) return;
    this.visaoGeral = this.usuario?.perfil === 'Sonoplasta'
      ? { ...recebida, pedirConfirmacao: false, presenca: undefined }
      : recebida;
    this.porMusica = montarConfirmacoesPorMusica(this.visaoGeral, this.repertorio?.musicas);
  }

  recusou(pm: ConfirmacaoPorMusico): boolean {
    return !!this.visaoGeral && recusouPresenca(this.visaoGeral, pm);
  }

  get podeGerenciar(): boolean {
    const perfil = this.usuario?.perfil;
    return perfil === 'ADM' || perfil === 'Pastor' || perfil === 'Ministro';
  }

  get isAdm(): boolean {
    return this.usuario?.perfil === 'ADM';
  }

  get podeEnviarAprovacao(): boolean {
    if (!this.repertorio) return false;
    // ADM tem permissão geral: pode enviar de qualquer status,
    // exceto quando já está em fluxo ativo de aprovação ou já aprovado.
    if (this.isAdm) {
      return (
        this.repertorio.status !== 'aguardando_aprovacao' &&
        this.repertorio.status !== 'aprovado'
      );
    }
    return this.repertorio.status === 'reprovado';
  }

  get totalMusicos(): number {
    return this.visaoGeral?.totalMusicos ?? 0;
  }

  get totalConhecem(): number {
    return this.porMusica.filter(m => m.risco === 'ok' && !m.semEquipe).length;
  }

  get totalAtencao(): number {
    return this.porMusica.filter(m => m.risco !== 'ok' || m.semEquipe).length;
  }

  enviarParaAprovacao(): void {
    if (!this.repertorio || this.enviando) return;
    this.enviando = true;
    this.mensagemSucesso = '';
    this.mensagemErro = '';
    this.repertorioService.enviarParaAprovacao(this.repertorio.id).subscribe(res => {
      this.enviando = false;
      if (res.sucesso) {
        this.repertorio = res.data;
        this.mensagemSucesso = 'Repertório enviado para aprovação do pastor!';
      } else {
        this.mensagemErro = res.mensagem;
      }
    });
  }

  goBack(): void {
    if (this.previousUrl) {
      this.router.navigateByUrl(this.previousUrl, { state: { returnUrl: this.returnUrl } });
      return;
    }
    this.goToRepertorio();
  }

  goToRepertorio(): void {
    if (!this.repertorio) {
      this.router.navigate(['/repertorios']);
      return;
    }
    this.router.navigate(['/repertorios', this.repertorio.id], { state: { returnUrl: this.returnUrl } });
  }

  getStatusClass(status: string): string { return `status-${status}`; }

  getStatusLabel(status: string): string {
    const labels: Record<string, string> = {
      aguardando_aprovacao: 'Aguardando Aprovação',
      aprovado: 'Aprovado',
      reprovado: 'Reprovado',
    };
    return labels[status] ?? status;
  }

  getTagCor(tagNome: string): string {
    return this.tags.find(t => t.nome === tagNome)?.cor ?? '#6B7280';
  }

  trackByMusicaId(_: number, item: ConfirmacaoDeMusica): number {
    return item.musicaId;
  }

  trackByUserId(_: number, item: { usuarioId: number }): number {
    return item.usuarioId;
  }

  trackByPorMusico(_: number, item: ConfirmacaoPorMusico): number {
    return item.usuario.id;
  }
}
