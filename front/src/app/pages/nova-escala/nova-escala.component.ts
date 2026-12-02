import { Component, ElementRef, OnInit, ViewEncapsulation, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { EtapaNovaEscala, RascunhoEscala } from './nova-escala.models';
import { NovaEscalaStore } from './nova-escala.store';
import { rotuloDataCurta } from './nova-escala.dominio';
import { EscalaEmAndamento, EscalaEmAndamentoService } from './escala-em-andamento.service';
import { getNavigationReturnUrl } from '../../utils/navigation-return';
import { EtapaDetalhesComponent } from './etapas/etapa-detalhes.component';
import { EtapaMusicasComponent } from './etapas/etapa-musicas.component';
import { EtapaEquipeComponent } from './etapas/etapa-equipe.component';
import { EtapaRevisaoComponent } from './etapas/etapa-revisao.component';
import { ComecarFolhaComponent } from './folhas/comecar-folha.component';
import { CopiarFolhaComponent } from './folhas/copiar-folha.component';
import { PaletaFolhaComponent } from './folhas/paleta-folha.component';
import { MusicasFolhaComponent } from './folhas/musicas-folha.component';
import { EquipeMusicaFolhaComponent } from './folhas/equipe-musica-folha.component';
import { PessoaFolhaComponent } from './folhas/pessoa-folha.component';
import { GerarFolhaComponent } from './folhas/gerar-folha.component';
import { CriteriosFolhaComponent } from './folhas/criterios-folha.component';
import { TrocarFolhaComponent } from './folhas/trocar-folha.component';

interface EscalaEnviada {
  id: number;
  nome: string;
  pessoas: number;
  pediuConfirmacao: boolean;
  editando: boolean;
}

/** Assistente "Nova escala": Detalhes → Músicas → Equipe → Revisão. */
@Component({
  selector: 'app-nova-escala',
  imports: [
    EtapaDetalhesComponent,
    EtapaMusicasComponent,
    EtapaEquipeComponent,
    EtapaRevisaoComponent,
    ComecarFolhaComponent,
    CopiarFolhaComponent,
    PaletaFolhaComponent,
    MusicasFolhaComponent,
    EquipeMusicaFolhaComponent,
    PessoaFolhaComponent,
    GerarFolhaComponent,
    CriteriosFolhaComponent,
    TrocarFolhaComponent,
  ],
  providers: [NovaEscalaStore],
  // Os estilos `ne-*` são compartilhados com as etapas e folhas filhas.
  encapsulation: ViewEncapsulation.None,
  templateUrl: './nova-escala.component.html',
  styleUrl: './nova-escala.estilo.scss',
})
export class NovaEscalaComponent implements OnInit {
  protected readonly store = inject(NovaEscalaStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly escalaEmAndamento = inject(EscalaEmAndamentoService);
  /** Escala gerada em outra tela (ex.: "Gerar o mês"), recebida na navegação. */
  private readonly rascunhoRecebido: RascunhoEscala | undefined =
    this.router.getCurrentNavigation()?.extras.state?.['rascunhoGerado'];
  /** Volta da biblioteca: a escala guardada ao sair para cadastrar músicas. */
  private readonly retomada = this.retomarDaBiblioteca();
  private readonly returnUrl = this.retomada?.returnUrl ?? getNavigationReturnUrl(this.router, '/repertorios');
  protected readonly veioDoMes = this.returnUrl.startsWith('/repertorios/gerar-mes');

  protected readonly enviado = signal<EscalaEnviada | null>(null);
  protected readonly mensagemEtapa = signal('');

  protected readonly etapas = computed(() => {
    const r = this.store.rascunho();
    return [
      { indice: 0 as EtapaNovaEscala, rotulo: 'Detalhes', icone: this.store.detalhesOk() ? 'check_circle' : 'info', total: null, ok: this.store.detalhesOk() },
      { indice: 1 as EtapaNovaEscala, rotulo: 'Músicas', icone: 'music_note', total: r.musicas.length, ok: false },
      { indice: 2 as EtapaNovaEscala, rotulo: 'Equipe', icone: 'groups', total: this.store.equipe().length, ok: false },
      { indice: 3 as EtapaNovaEscala, rotulo: 'Revisão', icone: 'fact_check', total: null, ok: false },
    ];
  });

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    this.store.iniciar(id ? Number(id) : undefined, this.rascunhoRecebido, this.retomada ?? undefined);
    if (this.rascunhoRecebido) {
      // Ao recarregar a página, vale o rascunho salvo no aparelho, não o que veio na navegação.
      const { rascunhoGerado: _usado, ...restante } = history.state ?? {};
      history.replaceState(restante, '');
    }
  }

  constructor() {
    // Escala nova e vazia: pergunta se quer começar do zero ou copiar uma anterior.
    effect(() => {
      if (this.store.carregando() || this.comecoTratado) return;
      this.comecoTratado = true;
      untracked(() => {
        const r = this.store.rascunho();
        const vazio = !r.tipoCultoNome && r.musicas.length === 0 && r.equipe.length === 0;
        if (!this.store.editando() && !this.store.rascunhoRecuperado() && vazio && this.store.igrejas().length > 0) {
          this.store.abrirFolha({ tipo: 'comecar' });
        }
      });
    });

    // Cada etapa abre no topo, não onde a rolagem estava na anterior.
    effect(() => {
      const etapa = this.store.etapa();
      untracked(() => {
        if (this.etapaVista !== null && this.etapaVista !== etapa) {
          this.host.nativeElement.querySelector('.ne-cabecalho')?.scrollIntoView({ block: 'start' });
        }
        this.etapaVista = etapa;
      });
    });

    // A escala guardada só é esquecida depois de reaberta: se a carga falhar, a volta pelo hub continua possível.
    effect(() => {
      if (!this.retomada || this.store.carregando() || this.store.erroCarga()) return;
      untracked(() => this.escalaEmAndamento.esquecer());
    });
  }

  private comecoTratado = false;
  private etapaVista: EtapaNovaEscala | null = null;

  protected irParaEtapa(etapa: EtapaNovaEscala): void {
    this.mensagemEtapa.set(this.store.irParaEtapa(etapa) ? '' : 'Escolha o culto e a data primeiro.');
  }

  protected proxima(): void {
    this.mensagemEtapa.set(this.store.proximaEtapa() ? '' : 'Escolha o culto e a data primeiro.');
  }

  protected temConteudo(): boolean {
    const r = this.store.rascunho();
    return !!(r.tipoCultoNome || r.musicas.length || r.equipe.length || Object.keys(r.equipePorMusica).length);
  }

  /** Fechar mantém o rascunho no aparelho; só pergunta se já há algo preenchido. */
  protected sair(): void {
    if (this.temConteudo() && !this.store.editando()) {
      this.store.abrirDialogo({ tipo: 'sair' });
      return;
    }
    this.voltar();
  }

  protected voltar(): void {
    this.router.navigateByUrl(this.returnUrl);
  }

  protected descartarESair(): void {
    this.store.descartarRascunho();
    this.store.fecharDialogo();
    this.voltar();
  }

  protected abrirFormularioClassico(): void {
    const id = this.store.rascunho().repertorioId;
    this.router.navigate(id ? ['/repertorios', id, 'editar-classico'] : ['/repertorios/novo-classico'], {
      state: { returnUrl: this.returnUrl },
    });
  }

  /** Vai para "Adicionar música" da biblioteca; a escala fica guardada para continuar de onde parou na volta. */
  protected cadastrarNaBiblioteca(termo: string): void {
    const r = this.store.rascunho();
    const rotulo = [r.nome.trim() || r.tipoCultoNome, r.dataCulto && rotuloDataCurta(r.dataCulto)].filter(Boolean).join(' · ');
    this.escalaEmAndamento.guardar(r, rotulo, this.returnUrl);
    this.router.navigate(['/musicas/adicionar'], termo ? { queryParams: { q: termo } } : {});
  }

  private retomarDaBiblioteca(): EscalaEmAndamento | null {
    const id = this.route.snapshot.paramMap.get('id');
    const retomada = this.escalaEmAndamento.retomar(id ? Number(id) : null);
    if (retomada && this.rascunhoRecebido) {
      // Uma escala recém-gerada em outra tela substitui a que tinha ficado guardada.
      this.escalaEmAndamento.esquecer();
      return null;
    }
    return retomada;
  }

  protected enviar(forcar = false): void {
    if (!this.store.detalhesOk()) {
      this.store.etapa.set(0);
      this.mensagemEtapa.set('Escolha o culto e a data.');
      return;
    }
    if (this.store.temBloqueio()) {
      this.store.etapa.set(1);
      this.mensagemEtapa.set('Adicione ao menos uma música.');
      return;
    }
    const graves = this.store.alertasGraves().length;
    if (graves > 0 && !forcar) {
      this.store.abrirDialogo({ tipo: 'enviarComAlertas', graves });
      return;
    }
    this.store.fecharDialogo();
    const r = this.store.rascunho();
    const pessoas = this.store.equipe().length;
    this.store.enviar().subscribe({
      next: (id) =>
        this.enviado.set({
          id,
          nome: r.nome.trim() || r.tipoCultoNome,
          pessoas,
          pediuConfirmacao: r.pedirConfirmacao,
          editando: r.repertorioId !== null,
        }),
      error: () => this.store.etapa.set(3),
    });
  }

  protected verEscala(id: number): void {
    this.router.navigate(['/repertorios', id]);
  }

  protected gerarOutra(): void {
    this.store.gerarOutra().subscribe();
  }

  protected novaEscala(): void {
    this.enviado.set(null);
    this.store.recomecar();
    this.store.abrirFolha({ tipo: 'comecar' });
  }
}
