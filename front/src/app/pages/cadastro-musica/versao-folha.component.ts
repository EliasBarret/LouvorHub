import { ChangeDetectionStrategy, Component, OnInit, computed, input, output, signal } from '@angular/core';
import { ReferenciaMusica, SugestaoBpm, TipoMusica, VersaoMusicaForm } from '../../models';
import { FolhaComponent } from '../nova-escala/folhas/folha.component';
import { formatarDuracao, lerDuracao, normalizar, TIPOS_MUSICA } from '../biblioteca/biblioteca.util';

const MAX_REFERENCIAS = 10;
const NOMES_RAPIDOS = ['Original', 'Acústico', 'Ao vivo', 'Tom feminino', 'Tom masculino'];

/** Edita uma versão (arranjo) da música: nome, tons, BPM, duração, momentos do culto e links. */
@Component({
  selector: 'app-versao-folha',
  imports: [FolhaComponent],
  templateUrl: './versao-folha.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VersaoFolhaComponent implements OnInit {
  readonly versao = input.required<VersaoMusicaForm>();
  readonly titulo = input('Versão');
  readonly tons = input<string[]>([]);
  /** Nomes das outras versões (o nome não pode repetir). */
  readonly nomesUsados = input<string[]>([]);
  readonly sugestao = input<SugestaoBpm | null>(null);

  readonly salvar = output<VersaoMusicaForm>();
  readonly fechar = output<void>();

  protected readonly tipos = TIPOS_MUSICA;
  protected readonly nomesRapidos = NOMES_RAPIDOS;
  protected readonly maxReferencias = MAX_REFERENCIAS;

  protected readonly nome = signal('');
  protected readonly tom = signal('');
  protected readonly tomFeminino = signal('');
  protected readonly bpm = signal('');
  protected readonly duracao = signal('');
  protected readonly tiposMarcados = signal<TipoMusica[]>([]);
  protected readonly linkYoutube = signal('');
  protected readonly linkSpotify = signal('');
  protected readonly linkCifra = signal('');
  protected readonly referencias = signal<ReferenciaMusica[]>([]);
  protected readonly observacoes = signal('');
  protected readonly tentouSalvar = signal(false);

  protected readonly erroNome = computed(() => {
    const nome = this.nome().trim();
    if (!nome) return 'Dê um nome à versão (ex.: Original, Acústico).';
    if (nome.length > 60) return 'Use até 60 caracteres.';
    if (this.nomesUsados().some((n) => normalizar(n) === normalizar(nome))) return 'Já existe uma versão com esse nome.';
    return '';
  });
  protected readonly erroBpm = computed(() => {
    const texto = this.bpm().trim();
    if (!texto) return '';
    const valor = Number(texto);
    return Number.isInteger(valor) && valor >= 0 && valor <= 300 ? '' : 'BPM entre 0 e 300.';
  });
  protected readonly erroDuracao = computed(() => {
    const texto = this.duracao().trim();
    if (!texto) return '';
    const segundos = lerDuracao(texto);
    return segundos !== undefined && segundos <= 7200 ? '' : 'Use minutos:segundos, ex.: 4:05.';
  });
  protected readonly erroReferencias = computed(() =>
    this.referencias().some((r) => r.url.trim() && !/^https?:\/\/\S+$/i.test(r.url.trim()))
      ? 'Os links das referências começam com http:// ou https://.'
      : '',
  );
  protected readonly valido = computed(
    () => !this.erroNome() && !this.erroBpm() && !this.erroDuracao() && !this.erroReferencias(),
  );

  ngOnInit(): void {
    const v = this.versao();
    this.nome.set(v.nome);
    this.tom.set(v.tom ?? '');
    this.tomFeminino.set(v.tomFeminino ?? '');
    this.bpm.set(v.bpm ? String(v.bpm) : '');
    this.duracao.set(formatarDuracao(v.duracaoSeg));
    this.tiposMarcados.set([...(v.tipos ?? [])]);
    this.linkYoutube.set(v.linkYoutube ?? '');
    this.linkSpotify.set(v.linkSpotify ?? '');
    this.linkCifra.set(v.linkCifra ?? '');
    this.referencias.set((v.referencias ?? []).map((r) => ({ ...r })));
    this.observacoes.set(v.observacoes ?? '');
  }

  protected texto(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  protected alternarTipo(tipo: TipoMusica): void {
    this.tiposMarcados.update((lista) => (lista.includes(tipo) ? lista.filter((t) => t !== tipo) : [...lista, tipo]));
  }

  protected adicionarReferencia(): void {
    if (this.referencias().length >= MAX_REFERENCIAS) return;
    this.referencias.update((lista) => [...lista, { descricao: '', url: '' }]);
  }

  protected editarReferencia(indice: number, campo: keyof ReferenciaMusica, evento: Event): void {
    const valor = this.texto(evento);
    this.referencias.update((lista) => lista.map((r, i) => (i === indice ? { ...r, [campo]: valor } : r)));
  }

  protected removerReferencia(indice: number): void {
    this.referencias.update((lista) => lista.filter((_, i) => i !== indice));
  }

  protected usarSugestao(): void {
    const s = this.sugestao();
    if (!s) return;
    if (s.bpm) this.bpm.set(String(s.bpm));
    if (s.tom) this.tom.set(s.tom);
  }

  protected confirmar(): void {
    this.tentouSalvar.set(true);
    if (!this.valido()) return;
    const v = this.versao();
    const bpm = this.bpm().trim() ? Number(this.bpm()) : undefined;
    const duracaoSeg = lerDuracao(this.duracao());
    this.salvar.emit({
      ...(v.id ? { id: v.id } : {}),
      nome: this.nome().trim(),
      principal: v.principal,
      tom: this.tom(),
      tomFeminino: this.tomFeminino(),
      ...(bpm !== undefined ? { bpm } : {}),
      ...(duracaoSeg !== undefined ? { duracaoSeg } : {}),
      tipos: this.tiposMarcados(),
      linkYoutube: this.linkYoutube().trim(),
      linkSpotify: this.linkSpotify().trim(),
      linkCifra: this.linkCifra().trim(),
      referencias: this.referencias()
        .filter((r) => r.url.trim())
        .map((r) => ({ descricao: r.descricao.trim(), url: r.url.trim() })),
      observacoes: this.observacoes().trim(),
    });
  }
}
