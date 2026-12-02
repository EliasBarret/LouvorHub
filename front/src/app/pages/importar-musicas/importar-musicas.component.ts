import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { CatalogoService } from '../../services/catalogo.service';
import { LinhaImportacao, RelatorioImportacao, StatusLinhaImportacao } from '../../models';
import { mensagemDeErro } from '../biblioteca/biblioteca.util';
import { EscalaEmAndamentoService } from '../nova-escala/escala-em-andamento.service';

const TAMANHO_MAXIMO = 2 * 1024 * 1024;
const POR_PAGINA = 100;

type Estado = 'escolher' | 'simulando' | 'revisar' | 'importando' | 'concluido';
type Filtro = 'todas' | StatusLinhaImportacao;

const ROTULO_STATUS: Record<StatusLinhaImportacao, { texto: string; classe: string }> = {
  ok: { texto: 'Pronta', classe: 'ok' },
  duplicada: { texto: 'Já existe', classe: 'aviso' },
  erro: { texto: 'Erro', classe: 'perigo' },
};

/** Importação de planilha .xlsx: baixar o modelo → enviar → conferir a simulação linha a linha → confirmar. */
@Component({
  selector: 'app-importar-musicas',
  imports: [RouterLink],
  templateUrl: './importar-musicas.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ImportarMusicasComponent {
  private readonly catalogo = inject(CatalogoService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly escalaEmAndamento = inject(EscalaEmAndamentoService);

  protected readonly rotuloStatus = ROTULO_STATUS;
  /** Importação aberta a partir de uma escala (as músicas importadas não entram nela sozinhas). */
  protected readonly escala = this.escalaEmAndamento.ler();

  protected readonly estado = signal<Estado>('escolher');
  protected readonly arquivo = signal<File | null>(null);
  protected readonly relatorio = signal<RelatorioImportacao | null>(null);
  protected readonly erro = signal('');
  protected readonly baixandoModelo = signal(false);
  protected readonly erroModelo = signal('');
  protected readonly filtro = signal<Filtro>('todas');
  protected readonly limite = signal(POR_PAGINA);

  protected readonly resumo = computed(() => this.relatorio()?.resumo ?? null);
  protected readonly prontas = computed(() => this.relatorio()?.linhas.filter((l) => l.status === 'ok').length ?? 0);
  /** Músicas e medleys que serão criados (várias linhas podem ser versões da mesma música). */
  protected readonly aCriar = computed(() => {
    const r = this.resumo();
    return r ? r.musicas + r.medleys : 0;
  });

  protected readonly filtros = computed(() => {
    const r = this.resumo();
    return [
      { id: 'todas' as Filtro, rotulo: 'Todas', total: r?.linhas ?? 0 },
      { id: 'erro' as Filtro, rotulo: 'Com erro', total: r?.erros ?? 0 },
      { id: 'duplicada' as Filtro, rotulo: 'Já existem', total: r?.duplicadas ?? 0 },
      { id: 'ok' as Filtro, rotulo: 'Prontas', total: this.prontas() },
    ].filter((f) => f.id === 'todas' || f.total > 0);
  });

  private readonly linhasFiltradas = computed<LinhaImportacao[]>(() => {
    const linhas = this.relatorio()?.linhas ?? [];
    const filtro = this.filtro();
    return filtro === 'todas' ? linhas : linhas.filter((l) => l.status === filtro);
  });
  protected readonly linhasVisiveis = computed(() => this.linhasFiltradas().slice(0, this.limite()));
  protected readonly restantes = computed(() => Math.max(0, this.linhasFiltradas().length - this.limite()));

  protected baixarModelo(): void {
    if (this.baixandoModelo()) return;
    this.baixandoModelo.set(true);
    this.erroModelo.set('');
    this.catalogo
      .baixarModelo()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => {
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = 'modelo-musicas.xlsx';
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          this.baixandoModelo.set(false);
        },
        error: () => {
          this.baixandoModelo.set(false);
          this.erroModelo.set('Não foi possível baixar o modelo. Tente de novo.');
        },
      });
  }

  protected escolherArquivo(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    const arquivo = campo.files?.[0] ?? null;
    campo.value = '';
    if (!arquivo) return;

    this.erro.set('');
    if (!/\.xlsx$/i.test(arquivo.name)) {
      this.erro.set('Envie uma planilha do Excel (.xlsx). Se estiver no Google Planilhas, use Arquivo › Fazer download › .xlsx.');
      return;
    }
    if (arquivo.size > TAMANHO_MAXIMO) {
      this.erro.set('A planilha passa de 2 MB. Divida em arquivos menores.');
      return;
    }
    this.arquivo.set(arquivo);
    this.simular();
  }

  protected simular(): void {
    const arquivo = this.arquivo();
    if (!arquivo) return;
    this.estado.set('simulando');
    this.relatorio.set(null);
    this.filtro.set('todas');
    this.limite.set(POR_PAGINA);
    this.catalogo
      .importar(arquivo, true)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.relatorio.set(res.data);
          this.filtro.set(res.data.resumo.erros > 0 ? 'erro' : 'todas');
          this.estado.set('revisar');
        },
        error: (erro: unknown) => {
          this.arquivo.set(null);
          this.estado.set('escolher');
          this.erro.set(mensagemDeErro(erro, 'Não foi possível ler a planilha. Confira se ela segue o modelo.'));
        },
      });
  }

  protected confirmar(): void {
    const arquivo = this.arquivo();
    if (!arquivo || this.aCriar() === 0 || this.estado() !== 'revisar') return;
    this.estado.set('importando');
    this.erro.set('');
    this.catalogo
      .importar(arquivo, false)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.relatorio.set(res.data);
          this.estado.set('concluido');
          document.querySelector('.content-area')?.scrollTo({ top: 0, behavior: 'smooth' });
        },
        error: (erro: unknown) => {
          this.estado.set('revisar');
          this.erro.set(mensagemDeErro(erro, 'A importação falhou e nada foi gravado. Tente de novo.'));
        },
      });
  }

  protected recomecar(): void {
    this.arquivo.set(null);
    this.relatorio.set(null);
    this.erro.set('');
    this.estado.set('escolher');
  }

  protected escolherFiltro(filtro: Filtro): void {
    this.filtro.set(filtro);
    this.limite.set(POR_PAGINA);
  }

  protected mostrarMais(): void {
    this.limite.update((n) => n + POR_PAGINA);
  }

  protected voltarParaEscala(): void {
    if (this.escala) this.escalaEmAndamento.voltar(this.escala);
  }

  protected tamanho(arquivo: File): string {
    return arquivo.size < 1024 * 1024 ? `${Math.max(1, Math.round(arquivo.size / 1024))} KB` : `${(arquivo.size / 1024 / 1024).toFixed(1)} MB`;
  }
}
