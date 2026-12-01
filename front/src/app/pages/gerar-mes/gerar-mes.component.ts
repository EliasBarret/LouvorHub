import { Component, OnInit, ViewEncapsulation, computed, effect, inject, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { ConfigGeracao, Igreja, ParametrosGeracaoInfo, SugestaoDoMes, SugestaoEscala, TipoCulto } from '../../models';
import { AuthService } from '../../services/auth.service';
import { EscalaGeracaoService } from '../../services/escala-geracao.service';
import { IgrejaService } from '../../services/igreja.service';
import { RepertorioService } from '../../services/repertorio.service';
import { TiposCultoService } from '../../services/tipos-culto.service';
import { getNavigationReturnUrl } from '../../utils/navigation-return';
import { ESTRATEGIAS_EQUIPE } from '../nova-escala/geracao/estrategias';
import { ParametrosGeracaoComponent } from '../nova-escala/geracao/parametros-geracao.component';
import { brParaIso, hojeIso, paraRepertorioForm, plural, rotuloDataLonga } from '../nova-escala/nova-escala.dominio';
import {
  BaseDaSugestao,
  configInicial,
  rascunhoDeSugestao,
  resumoDaSugestao,
} from '../nova-escala/nova-escala.geracao';

type EstadoDoItem = 'pendente' | 'enviando' | 'enviada' | 'erro';

interface ItemDoMes {
  /** AAAA-MM-DD */
  data: string;
  passada: boolean;
  /** Já há escala deste culto nesta data. */
  jaExiste: { id: number; nome: string } | null;
  sugestao: SugestaoEscala | null;
  incluir: boolean;
  estado: EstadoDoItem;
  erro: string;
  repertorioId: number | null;
}

interface MesSalvo {
  igrejaId: number;
  tipoCultoId: number;
  mes: string;
  config: ConfigGeracao;
  itens: ItemDoMes[];
}

const CHAVE_MES = 'louvorhub:gerar-mes:v1';
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MESES_OFERECIDOS = 3;

/** Gera as escalas de todas as datas de um culto num mês; o ministro revisa e envia de uma vez. */
@Component({
  selector: 'app-gerar-mes',
  imports: [ParametrosGeracaoComponent, RouterLink],
  // Os estilos `ne-*` são os mesmos do assistente "Nova escala".
  encapsulation: ViewEncapsulation.None,
  templateUrl: './gerar-mes.component.html',
  styleUrls: ['../nova-escala/nova-escala.estilo.scss', './gerar-mes.component.scss'],
})
export class GerarMesComponent implements OnInit {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly igrejaService = inject(IgrejaService);
  private readonly tiposCultoService = inject(TiposCultoService);
  private readonly geracao = inject(EscalaGeracaoService);
  private readonly repertorioService = inject(RepertorioService);
  private readonly returnUrl = getNavigationReturnUrl(this.router, '/repertorios');

  protected readonly carregando = signal(true);
  protected readonly erro = signal('');
  protected readonly igrejas = signal<Igreja[]>([]);
  private readonly todosTipos = signal<TipoCulto[]>([]);
  protected readonly igrejaId = signal<number | null>(null);
  protected readonly tipoCultoId = signal<number | null>(null);
  protected readonly mes = signal(this.mesAtual());
  protected readonly info = signal<ParametrosGeracaoInfo | null>(null);
  protected readonly config = signal<ConfigGeracao | null>(null);
  protected readonly salvarPadrao = signal(false);
  protected readonly parametrosAbertos = signal(false);
  protected readonly carregandoInfo = signal(false);
  protected readonly gerando = signal(false);
  protected readonly itens = signal<ItemDoMes[]>([]);
  protected readonly enviando = signal(false);
  protected readonly resultadoEnvio = signal('');
  protected readonly plural = plural;
  protected readonly rotuloData = rotuloDataLonga;

  private pronto = false;
  private tokenInfo = 0;

  /** Cultos da igreja com dias da semana cadastrados: só eles têm datas para o mês. */
  protected readonly cultos = computed(() => this.cultosDaIgreja().filter((t) => (t.diasSemana?.length ?? 0) > 0));
  protected readonly cultosSemDias = computed(() => this.cultosDaIgreja().filter((t) => !(t.diasSemana?.length ?? 0)));
  protected readonly tipo = computed(() => this.cultos().find((t) => t.id === this.tipoCultoId()) ?? null);
  protected readonly meses = computed(() => {
    const hoje = new Date();
    return Array.from({ length: MESES_OFERECIDOS }, (_, delta) => {
      const data = new Date(hoje.getFullYear(), hoje.getMonth() + delta, 1);
      return {
        valor: `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}`,
        rotulo: `${MESES[data.getMonth()]} ${data.getFullYear()}`,
      };
    });
  });
  protected readonly rotuloDoMes = computed(() => this.meses().find((m) => m.valor === this.mes())?.rotulo ?? this.mes());
  protected readonly linhas = computed(() =>
    this.itens().map((item) => ({ item, resumo: item.sugestao ? resumoDaSugestao(item.sugestao) : null })),
  );
  protected readonly selecionadas = computed(() =>
    this.itens().filter((i) => i.incluir && i.sugestao && i.estado !== 'enviada' && i.estado !== 'enviando'),
  );
  protected readonly sugeridas = computed(() => this.itens().filter((i) => !!i.sugestao).length);
  protected readonly resumoConfig = computed(() => {
    const config = this.config();
    if (!config) return '';
    const vagas = Object.values(config.vagas).reduce((soma, n) => soma + n, 0);
    const musicas = Object.values(config.momentos).reduce((soma, n) => soma + n, 0);
    const equipe = ESTRATEGIAS_EQUIPE.find((e) => e.valor === config.estrategiaEquipe)?.rotulo ?? '';
    return `${equipe} · ${plural(vagas, 'vaga', 'vagas')} · ${plural(musicas, 'música', 'músicas')} por escala`;
  });
  protected readonly podeGerar = computed(
    () => !!this.tipo() && !!this.config() && !this.carregandoInfo() && !this.gerando(),
  );

  constructor() {
    // A lista fica salva na sessão: ao voltar do assistente (Revisar), ela continua aqui.
    effect(() => {
      const mes = {
        igrejaId: this.igrejaId(),
        tipoCultoId: this.tipoCultoId(),
        mes: this.mes(),
        config: this.config(),
        itens: this.itens(),
      };
      untracked(() => this.salvarSessao(mes));
    });
  }

  ngOnInit(): void {
    const usuario = this.auth.getUsuarioLogado();
    const igrejas$ =
      usuario?.perfil === 'ADM'
        ? this.igrejaService.getIgrejas().pipe(map((r) => r.data))
        : this.igrejaService.getIgrejasByUsuarioId(usuario?.id ?? 0).pipe(map((r) => r.data));
    forkJoin({ igrejas: igrejas$, tipos: this.tiposCultoService.getAll().pipe(map((r) => r.data)) }).subscribe({
      next: ({ igrejas, tipos }) => {
        this.igrejas.set(igrejas);
        this.todosTipos.set(tipos);
        if (igrejas.length === 1) this.igrejaId.set(igrejas[0].id);
        this.restaurarSessao();
        this.pronto = true;
        this.carregando.set(false);
      },
      error: () => {
        this.erro.set('Não foi possível carregar os dados. Tente novamente.');
        this.carregando.set(false);
      },
    });
  }

  protected escolherIgreja(id: number): void {
    if (this.igrejaId() === id) return;
    this.igrejaId.set(id);
    this.tipoCultoId.set(null);
    this.info.set(null);
    this.config.set(null);
    this.limparLista();
  }

  protected escolherCulto(tipo: TipoCulto): void {
    if (this.tipoCultoId() === tipo.id) return;
    this.tipoCultoId.set(tipo.id);
    this.limparLista();
    this.carregarInfo(tipo);
  }

  protected escolherMes(mes: string): void {
    if (this.mes() === mes) return;
    this.mes.set(mes);
    this.limparLista();
  }

  protected gerar(): void {
    const igrejaId = this.igrejaId();
    const tipo = this.tipo();
    const config = this.config();
    if (!igrejaId || !tipo || !config || this.gerando()) return;
    this.gerando.set(true);
    this.erro.set('');
    this.resultadoEnvio.set('');
    // Salvar o padrão é um extra: se falhar, a geração segue.
    const padrao$ = this.salvarPadrao()
      ? this.geracao.salvarPreferencia(igrejaId, tipo.id, config).pipe(catchError(() => of(null)))
      : of(null);
    padrao$.subscribe(() =>
      this.geracao.sugerirMes({ igrejaId, tipoCultoId: tipo.id, mes: this.mes(), ...config }).subscribe({
        next: (res) => {
          this.itens.set(this.paraItens(res.data));
          this.salvarPadrao.set(false);
          this.gerando.set(false);
        },
        error: (erro) => {
          this.erro.set(this.mensagem(erro));
          this.gerando.set(false);
        },
      }),
    );
  }

  protected alternarInclusao(data: string): void {
    this.itens.update((lista) => lista.map((i) => (i.data === data ? { ...i, incluir: !i.incluir } : i)));
  }

  /** Abre a escala da data no assistente (já na Revisão) para trocar músicas e pessoas. */
  protected revisar(item: ItemDoMes): void {
    const igrejaId = this.igrejaId();
    const tipo = this.tipo();
    if (!item.sugestao || !igrejaId || !tipo) return;
    const rascunhoGerado = rascunhoDeSugestao(item.sugestao, this.base(tipo, igrejaId));
    this.router.navigate(['/repertorios/novo'], { state: { returnUrl: '/repertorios/gerar-mes', rascunhoGerado } });
  }

  /** Cria as escalas marcadas, uma a uma, e mostra o resultado de cada uma. */
  protected enviarSelecionadas(): void {
    const igrejaId = this.igrejaId();
    const tipo = this.tipo();
    if (!igrejaId || !tipo || this.enviando()) return;
    const fila = this.selecionadas();
    if (fila.length === 0) return;
    this.enviando.set(true);
    this.resultadoEnvio.set('');

    const proximo = (indice: number): void => {
      if (indice >= fila.length) {
        this.concluirEnvio(fila.map((item) => item.data));
        return;
      }
      const alvo = fila[indice];
      this.atualizarItem(alvo.data, { estado: 'enviando', erro: '' });
      const rascunho = rascunhoDeSugestao(alvo.sugestao!, this.base(tipo, igrejaId));
      this.repertorioService.createRepertorio(paraRepertorioForm(rascunho)).subscribe({
        next: (res) => {
          this.atualizarItem(alvo.data, { estado: 'enviada', repertorioId: res.data.id, incluir: false });
          proximo(indice + 1);
        },
        error: (erro) => {
          this.atualizarItem(alvo.data, { estado: 'erro', erro: this.mensagem(erro) });
          proximo(indice + 1);
        },
      });
    };
    proximo(0);
  }

  protected refazer(): void {
    this.limparLista();
  }

  protected voltar(): void {
    this.router.navigateByUrl(this.returnUrl);
  }

  protected carregarInfo(tipo: TipoCulto, configSalva?: ConfigGeracao): void {
    const igrejaId = this.igrejaId();
    if (!igrejaId) return;
    const token = ++this.tokenInfo;
    this.carregandoInfo.set(true);
    this.info.set(null);
    if (!configSalva) this.config.set(null);
    this.geracao.getParametros(igrejaId, tipo.id).subscribe({
      next: (res) => {
        if (token !== this.tokenInfo) return;
        this.info.set(res.data);
        this.config.set(configSalva ?? configInicial(res.data));
        this.salvarPadrao.set(false);
        this.carregandoInfo.set(false);
      },
      error: (erro) => {
        if (token !== this.tokenInfo) return;
        this.erro.set(this.mensagem(erro));
        this.carregandoInfo.set(false);
      },
    });
  }

  private concluirEnvio(datas: string[]): void {
    const doEnvio = this.itens().filter((i) => datas.includes(i.data));
    const enviadas = doEnvio.filter((i) => i.estado === 'enviada').length;
    const falhas = doEnvio.filter((i) => i.estado === 'erro').length;
    const texto = `${plural(enviadas, 'escala enviada', 'escalas enviadas')} para a aprovação do pastor`;
    this.resultadoEnvio.set(
      falhas > 0 ? `${texto}; ${plural(falhas, 'não pôde ser enviada', 'não puderam ser enviadas')}.` : `${texto}.`,
    );
    this.enviando.set(false);
  }

  private cultosDaIgreja(): TipoCulto[] {
    const igrejaId = this.igrejaId();
    return this.todosTipos().filter((t) => !t.igrejaId || t.igrejaId === igrejaId);
  }

  private base(tipo: TipoCulto, igrejaId: number): BaseDaSugestao {
    return {
      igrejaId,
      tipoCultoId: tipo.id,
      tipoCultoNome: tipo.nome,
      horario: tipo.horario,
      horarioFim: tipo.horarioFim ?? '',
      pedirConfirmacao: true,
    };
  }

  private atualizarItem(data: string, mudanca: Partial<ItemDoMes>): void {
    this.itens.update((lista) => lista.map((i) => (i.data === data ? { ...i, ...mudanca } : i)));
  }

  private limparLista(): void {
    this.itens.set([]);
    this.resultadoEnvio.set('');
    this.erro.set('');
  }

  private paraItens(mes: SugestaoDoMes): ItemDoMes[] {
    const hoje = hojeIso();
    return mes.escalas.map((e) => {
      const passada = !!e.passada || e.data < hoje;
      const jaExiste = e.jaExiste ?? null;
      return {
        data: e.data,
        passada,
        jaExiste,
        sugestao: e.sugestao ?? null,
        incluir: !!e.sugestao && !passada && !jaExiste,
        estado: 'pendente' as const,
        erro: '',
        repertorioId: null,
      };
    });
  }

  private mensagem(erro: { error?: { mensagem?: string | string[] } } | null): string {
    const mensagem = erro?.error?.mensagem;
    return Array.isArray(mensagem) ? mensagem.join(' ') : mensagem ?? 'Não foi possível concluir. Tente novamente.';
  }

  private mesAtual(): string {
    const hoje = new Date();
    return `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`;
  }

  // ─── Sessão ────────────────────────────────────────────────────────────────

  private chaveSessao(): string {
    return `${CHAVE_MES}:${this.auth.getUsuarioLogado()?.id ?? 0}`;
  }

  private salvarSessao(mes: {
    igrejaId: number | null;
    tipoCultoId: number | null;
    mes: string;
    config: ConfigGeracao | null;
    itens: ItemDoMes[];
  }): void {
    if (!this.pronto) return;
    try {
      if (!mes.igrejaId || !mes.tipoCultoId || !mes.config || mes.itens.length === 0) {
        sessionStorage.removeItem(this.chaveSessao());
        return;
      }
      sessionStorage.setItem(this.chaveSessao(), JSON.stringify(mes));
    } catch {
      // Sem espaço ou modo privado: a lista só não sobrevive a sair da tela.
    }
  }

  /** Volta a lista que estava aberta antes de ir ao assistente e marca as que já foram enviadas por lá. */
  private restaurarSessao(): void {
    let salvo: MesSalvo | null = null;
    try {
      const bruto = sessionStorage.getItem(this.chaveSessao());
      salvo = bruto ? (JSON.parse(bruto) as MesSalvo) : null;
    } catch {
      salvo = null;
    }
    const tipo = this.todosTipos().find((t) => t.id === salvo?.tipoCultoId);
    if (!salvo || !tipo || !this.igrejas().some((i) => i.id === salvo.igrejaId)) return;

    this.igrejaId.set(salvo.igrejaId);
    this.tipoCultoId.set(tipo.id);
    this.mes.set(salvo.mes);
    this.config.set(salvo.config);
    // A lista pode ter ficado guardada de outro dia: datas que já passaram saem da seleção.
    const hoje = hojeIso();
    this.itens.set(
      salvo.itens.map((item) => {
        const passada = item.passada || item.data < hoje;
        return { ...item, passada, incluir: item.incluir && !passada };
      }),
    );
    this.carregarInfo(tipo, salvo.config);
    this.marcarJaEnviadas(salvo.igrejaId, tipo);
  }

  private marcarJaEnviadas(igrejaId: number, tipo: TipoCulto): void {
    this.repertorioService.getRepertorios().subscribe({
      next: (res) => {
        const existentes = res.data.conteudo.filter((r) => r.igrejaId === igrejaId && r.tipoCulto === tipo.nome);
        this.itens.update((lista) =>
          lista.map((item) => {
            if (item.estado === 'enviada' || item.jaExiste) return item;
            const achada = existentes.find((r) => brParaIso(r.dataCulto) === item.data);
            return achada ? { ...item, estado: 'enviada' as const, repertorioId: achada.id, incluir: false } : item;
          }),
        );
      },
      error: () => undefined,
    });
  }
}
