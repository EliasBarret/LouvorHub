import { Component, ElementRef, HostListener, OnDestroy, OnInit, computed, effect, input, output, signal, viewChild } from '@angular/core';
import { Repertorio } from '../../../models';
import {
  ConteudoEscala,
  EstiloImagem,
  FormatoImagem,
  OPCOES_PADRAO,
  OpcoesCompartilhamento,
  TemaImagem,
  gerarTextoEscala,
  incluirPadrao,
  montarEscalaCompartilhada,
  nomeArquivoEscala,
} from '../../../utils/escala-compartilhar';
import {
  DIMENSOES_FORMATO,
  canvasParaPng,
  carregarFontesEscala,
  desenharEscala,
} from '../../../utils/escala-compartilhar-canvas';

type Aba = 'imagem' | 'texto';

interface Aviso {
  tipo: 'sucesso' | 'erro' | 'info';
  texto: string;
}

const FORMATOS: { valor: FormatoImagem; titulo: string; descricao: string; proporcao: string }[] = [
  { valor: 'story', titulo: 'Story / Reels', descricao: 'Stories, Reels e Status', proporcao: '9:16' },
  { valor: 'quadrado', titulo: 'Feed quadrado', descricao: 'Feed e grupos', proporcao: '1:1' },
  { valor: 'vertical', titulo: 'Feed vertical', descricao: 'Feed do Instagram', proporcao: '4:5' },
];

const ESTILOS: { valor: EstiloImagem; titulo: string }[] = [
  { valor: 'classico', titulo: 'Clássico' },
  { valor: 'cartaz', titulo: 'Cartaz' },
  { valor: 'faixa', titulo: 'Faixa' },
];

const TEMAS: { valor: TemaImagem; titulo: string; icone: string }[] = [
  { valor: 'claro', titulo: 'Claro', icone: 'light_mode' },
  { valor: 'escuro', titulo: 'Escuro', icone: 'dark_mode' },
];

const CONTEUDOS: { valor: ConteudoEscala; titulo: string }[] = [
  { valor: 'musicas', titulo: 'Músicas' },
  { valor: 'tons', titulo: 'Tons' },
  { valor: 'musicos', titulo: 'Músicos' },
  { valor: 'roteiro', titulo: 'Roteiro' },
  { valor: 'paleta', titulo: 'Paleta de cores' },
  { valor: 'observacoes', titulo: 'Observações' },
];

@Component({
  selector: 'app-compartilhar-escala',
  templateUrl: './compartilhar-escala.component.html',
  styleUrl: './compartilhar-escala.component.scss',
})
export class CompartilharEscalaComponent implements OnInit, OnDestroy {
  readonly repertorio = input.required<Repertorio>();
  readonly fechar = output<void>();

  readonly aba = signal<Aba>('imagem');
  readonly formato = signal<FormatoImagem>(OPCOES_PADRAO.formato);
  readonly estilo = signal<EstiloImagem>(OPCOES_PADRAO.estilo);
  readonly tema = signal<TemaImagem>(OPCOES_PADRAO.tema);
  readonly incluir = signal<readonly ConteudoEscala[]>(OPCOES_PADRAO.incluir);
  readonly aviso = signal<Aviso | null>(null);

  readonly formatos = FORMATOS;
  readonly estilos = ESTILOS;
  readonly temas = TEMAS;
  readonly conteudos = CONTEUDOS;

  readonly escala = computed(() => montarEscalaCompartilhada(this.repertorio()));
  readonly opcoes = computed<OpcoesCompartilhamento>(() => ({
    formato: this.formato(),
    estilo: this.estilo(),
    tema: this.tema(),
    incluir: this.incluir(),
  }));
  readonly texto = computed(() => gerarTextoEscala(this.escala(), this.incluir()));
  readonly dimensoes = computed(() => DIMENSOES_FORMATO[this.formato()]);

  private readonly previewRef = viewChild<ElementRef<HTMLCanvasElement>>('previewCanvas');
  private readonly fontesProntas = carregarFontesEscala();
  private renderId = 0;
  private overflowAnterior = '';

  constructor() {
    effect(() => {
      const canvas = this.previewRef()?.nativeElement;
      const escala = this.escala();
      const opcoes = this.opcoes();
      if (this.aba() !== 'imagem' || !canvas) return;

      const id = ++this.renderId;
      void this.fontesProntas.then(() => {
        if (id === this.renderId) desenharEscala(canvas, escala, opcoes);
      });
    });
  }

  ngOnInit(): void {
    this.incluir.set(incluirPadrao(this.escala()));
    this.overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }

  ngOnDestroy(): void {
    document.body.style.overflow = this.overflowAnterior;
  }

  @HostListener('document:keydown.escape')
  aoPressionarEscape(): void {
    this.fechar.emit();
  }

  alternarConteudo(conteudo: ConteudoEscala): void {
    this.incluir.update(atual =>
      atual.includes(conteudo) ? atual.filter(item => item !== conteudo) : [...atual, conteudo],
    );
  }

  estaDesabilitado(conteudo: ConteudoEscala): boolean {
    if (conteudo === 'tons' || conteudo === 'musicos') return !this.incluir().includes('musicas');
    if (conteudo === 'observacoes') return !this.escala().observacoes;
    if (conteudo === 'paleta') return this.escala().paleta.length === 0;
    return false;
  }

  restaurarPadrao(): void {
    this.formato.set(OPCOES_PADRAO.formato);
    this.estilo.set(OPCOES_PADRAO.estilo);
    this.tema.set(OPCOES_PADRAO.tema);
    this.incluir.set(incluirPadrao(this.escala()));
    this.aviso.set(null);
  }

  async salvarImagem(): Promise<void> {
    try {
      this.baixar(await this.gerarImagem());
      this.informar('sucesso', 'Imagem salva.');
    } catch {
      this.informar('erro', 'Não foi possível gerar a imagem.');
    }
  }

  async compartilharImagem(): Promise<void> {
    try {
      const blob = await this.gerarImagem();
      const arquivo = new File([blob], nomeArquivoEscala(this.escala()), { type: 'image/png' });
      if (navigator.canShare?.({ files: [arquivo] })) {
        await navigator.share({ files: [arquivo], title: this.escala().nome });
        return;
      }
      this.baixar(blob);
      this.informar('info', 'Este navegador não compartilha imagens. A imagem foi baixada.');
    } catch (erro) {
      if (!this.foiCancelado(erro)) this.informar('erro', 'Não foi possível compartilhar a imagem.');
    }
  }

  async copiarTexto(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.texto());
      this.informar('sucesso', 'Texto copiado.');
    } catch {
      this.informar('erro', 'Não foi possível copiar o texto.');
    }
  }

  async compartilharTexto(): Promise<void> {
    if (!navigator.share) {
      await this.copiarTexto();
      return;
    }
    try {
      await navigator.share({ title: this.escala().nome, text: this.texto() });
    } catch (erro) {
      if (!this.foiCancelado(erro)) await this.copiarTexto();
    }
  }

  private async gerarImagem(): Promise<Blob> {
    await this.fontesProntas;
    const canvas = document.createElement('canvas');
    desenharEscala(canvas, this.escala(), this.opcoes());
    return canvasParaPng(canvas);
  }

  private baixar(blob: Blob): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = nomeArquivoEscala(this.escala());
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  private informar(tipo: Aviso['tipo'], texto: string): void {
    this.aviso.set({ tipo, texto });
  }

  private foiCancelado(erro: unknown): boolean {
    return erro instanceof DOMException && erro.name === 'AbortError';
  }
}
