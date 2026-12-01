import {
  EscalaCompartilhada,
  EstiloImagem,
  FormatoImagem,
  ItemRoteiro,
  OpcoesCompartilhamento,
  PaletaCompartilhada,
  TemaImagem,
  montarItensRoteiro,
  partesDataCulto,
  rotuloPaleta,
  textoDataHorario,
} from './escala-compartilhar';

export const DIMENSOES_FORMATO: Record<FormatoImagem, { largura: number; altura: number }> = {
  story: { largura: 1080, altura: 1920 },
  quadrado: { largura: 1080, altura: 1080 },
  vertical: { largura: 1080, altura: 1350 },
};

interface Paleta {
  fundo: string;
  painel: string;
  texto: string;
  secundario: string;
  acento: string;
  acentoTexto: string;
  destaque: string;
  borda: string;
}

const PALETAS: Record<TemaImagem, Paleta> = {
  claro: {
    fundo: '#FAF7F3',
    painel: '#FFFFFF',
    texto: '#211A16',
    secundario: '#665C55',
    acento: '#08090C',
    acentoTexto: '#F4E7DC',
    destaque: '#80624E',
    borda: '#E8DED5',
  },
  escuro: {
    fundo: '#10100F',
    painel: '#191715',
    texto: '#F4E7DC',
    secundario: '#C7B9AE',
    acento: '#F4E7DC',
    acentoTexto: '#08090C',
    destaque: '#D6B79E',
    borda: '#3B332E',
  },
};

const FONTE = "Inter, -apple-system, 'Segoe UI', Roboto, sans-serif";
const MARCA = 'RecPlay';
const MARGEM_PAINEL = 72;
const PADDING_PAINEL = 64;
const MARGEM_LATERAL = 96;
const TAMANHOS_LISTA = [44, 40, 36, 32, 30, 28, 26];
const PADDING_BLOCO = 36;
const PONTO_PALETA = 34;
const SOBREPOSICAO_PONTOS = 10;
const ALTURA_LINHA_PALETA = 46;
const MAX_LINHAS_PALETA = 4;

interface Cena {
  ctx: CanvasRenderingContext2D;
  largura: number;
  altura: number;
  cores: Paleta;
  escala: EscalaCompartilhada;
  itens: ItemRoteiro[];
  observacoes: string | null;
  paleta: PaletaCompartilhada[];
}

interface Area {
  x: number;
  largura: number;
  topo: number;
}

interface EntradaPaleta {
  item: PaletaCompartilhada;
  rotulo: string;
  x: number;
  larguraPontos: number;
}

interface PaletaLayout {
  linhas: EntradaPaleta[][];
  omitidas: number;
  altura: number;
}

interface LinhaRoteiro {
  item: ItemRoteiro;
  y: number;
  altura: number;
  titulo: string[];
  subtitulos: string[];
  colNumero: number;
  larguraTitulo: number;
  larguraTom: number;
}

interface ListaLayout {
  tamanho: number;
  linhas: LinhaRoteiro[];
  altura: number;
  omitidas: number;
}

function fonte(tamanho: number, peso = 400): string {
  return `${peso} ${Math.round(tamanho)}px ${FONTE}`;
}

export function carregarFontesEscala(): Promise<void> {
  if (!('fonts' in document)) return Promise.resolve();
  return Promise.all([400, 500, 700, 800].map(peso => document.fonts.load(fonte(40, peso))))
    .then(() => undefined, () => undefined);
}

function caminhoRetangulo(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function preencherRetangulo(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  cor: string,
  alpha = 1,
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  caminhoRetangulo(ctx, x, y, w, h, r);
  ctx.fillStyle = cor;
  ctx.fill();
  ctx.restore();
}

function truncar(ctx: CanvasRenderingContext2D, texto: string, largura: number): string {
  if (ctx.measureText(texto).width <= largura) return texto;
  let corte = texto;
  while (corte.length > 1 && ctx.measureText(`${corte}…`).width > largura) {
    corte = corte.slice(0, -1);
  }
  return `${corte.trimEnd()}…`;
}

function quebrarTexto(
  ctx: CanvasRenderingContext2D,
  texto: string,
  largura: number,
  maxLinhas = Number.POSITIVE_INFINITY,
): string[] {
  const linhas: string[] = [];
  let atual = '';
  for (const palavra of texto.split(/\s+/).filter(Boolean)) {
    const candidata = atual ? `${atual} ${palavra}` : palavra;
    if (!atual || ctx.measureText(candidata).width <= largura) {
      atual = candidata;
    } else {
      linhas.push(atual);
      atual = palavra;
    }
  }
  if (atual) linhas.push(atual);
  if (linhas.length <= maxLinhas) return linhas;

  const cortadas = linhas.slice(0, maxLinhas);
  cortadas[maxLinhas - 1] = truncar(ctx, linhas.slice(maxLinhas - 1).join(' '), largura);
  return cortadas;
}

function escreverLinhas(ctx: CanvasRenderingContext2D, linhas: string[], x: number, y: number, entrelinhas: number): number {
  linhas.forEach((linha, i) => ctx.fillText(linha, x, y + i * entrelinhas));
  return y + linhas.length * entrelinhas;
}

function cenaClassico(cena: Cena): Area {
  const { ctx, largura, altura, cores, escala } = cena;
  const xPainel = MARGEM_PAINEL + PADDING_PAINEL;
  const larguraUtil = largura - 2 * xPainel;
  const topo = MARGEM_PAINEL + PADDING_PAINEL;
  const badge = 200;
  const data = partesDataCulto(escala.dataCulto);

  caminhoRetangulo(ctx, MARGEM_PAINEL, MARGEM_PAINEL, largura - 2 * MARGEM_PAINEL, altura - 2 * MARGEM_PAINEL, 48);
  ctx.fillStyle = cores.painel;
  ctx.fill();
  ctx.strokeStyle = cores.borda;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textBaseline = 'top';
  let xTexto = xPainel;
  if (data) {
    xTexto = xPainel + badge + 56;
    preencherRetangulo(ctx, xPainel, topo, badge, badge, 36, cores.acento);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = cores.acentoTexto;
    ctx.font = fonte(104, 800);
    ctx.fillText(data.dia, xPainel + badge / 2, topo + badge * 0.44);
    ctx.font = fonte(30, 700);
    ctx.fillText(data.mesAbreviado, xPainel + badge / 2, topo + badge * 0.8);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
  }

  const larguraTexto = largura - xTexto - xPainel;
  ctx.fillStyle = cores.texto;
  ctx.font = fonte(72, 800);
  let y = escreverLinhas(ctx, quebrarTexto(ctx, escala.nome, larguraTexto, 2), xTexto, topo + 6, 82);
  ctx.fillStyle = cores.secundario;
  ctx.font = fonte(36, 500);
  y = escreverLinhas(ctx, [textoDataHorario(escala)], xTexto, y + 14, 44);
  if (escala.local) {
    ctx.font = fonte(30, 400);
    y = escreverLinhas(ctx, quebrarTexto(ctx, escala.local, larguraTexto, 1), xTexto, y + 4, 40);
  }

  const fimCabecalho = Math.max(y, data ? topo + badge : y);
  preencherRetangulo(ctx, xPainel, fimCabecalho + 40, 96, 8, 4, cores.acento);
  return { x: xPainel, largura: larguraUtil, topo: fimCabecalho + 96 };
}

function cenaCartaz(cena: Cena): Area {
  const { ctx, largura, altura, cores, escala } = cena;
  const x = MARGEM_LATERAL;
  const larguraUtil = largura - 2 * x;
  const data = partesDataCulto(escala.dataCulto);

  ctx.save();
  ctx.globalAlpha = 0.12;
  ctx.beginPath();
  ctx.arc(largura - 120, 240, 440, 0, Math.PI * 2);
  ctx.fillStyle = cores.destaque;
  ctx.fill();
  ctx.restore();

  ctx.textBaseline = 'top';
  let y = MARGEM_LATERAL;
  if (data) {
    const tamanhoDia = Math.round(Math.min(380, altura * 0.19));
    ctx.font = fonte(tamanhoDia, 800);
    ctx.fillStyle = cores.acento;
    ctx.fillText(data.dia, x - 8, y);
    const xInfo = x + ctx.measureText(data.dia).width + 40;
    ctx.font = fonte(56, 700);
    ctx.fillStyle = cores.destaque;
    ctx.fillText(data.mesNome, xInfo, y + tamanhoDia * 0.2);
    ctx.font = fonte(38, 500);
    ctx.fillStyle = cores.secundario;
    ctx.fillText([data.diaSemana, escala.horario].filter(Boolean).join(' · '), xInfo, y + tamanhoDia * 0.2 + 70);
    y += tamanhoDia * 0.95;
  }

  ctx.font = fonte(96, 800);
  ctx.fillStyle = cores.texto;
  y = escreverLinhas(ctx, quebrarTexto(ctx, escala.nome, larguraUtil, 2), x, y + 24, 104);
  if (!data) {
    ctx.font = fonte(38, 500);
    ctx.fillStyle = cores.secundario;
    y = escreverLinhas(ctx, [textoDataHorario(escala)], x, y + 12, 50);
  }
  if (escala.local) {
    ctx.font = fonte(34, 400);
    ctx.fillStyle = cores.secundario;
    y = escreverLinhas(ctx, quebrarTexto(ctx, escala.local, larguraUtil, 1), x, y + 8, 44);
  }

  preencherRetangulo(ctx, x, y + 40, 96, 8, 4, cores.destaque);
  return { x, largura: larguraUtil, topo: y + 96 };
}

function cenaFaixa(cena: Cena): Area {
  const { ctx, largura, cores, escala } = cena;
  const x = MARGEM_LATERAL;
  const larguraUtil = largura - 2 * x;

  ctx.font = fonte(76, 800);
  const titulo = quebrarTexto(ctx, escala.nome, larguraUtil, 2);
  const temLocal = Boolean(escala.local);
  const alturaFaixa = Math.max(
    300,
    MARGEM_LATERAL + titulo.length * 86 + 14 + 50 + (temLocal ? 52 : 0) + MARGEM_LATERAL,
  );

  ctx.fillStyle = cores.acento;
  ctx.fillRect(0, 0, largura, alturaFaixa);
  preencherRetangulo(ctx, 0, alturaFaixa, largura, 10, 0, cores.destaque);

  ctx.textBaseline = 'top';
  ctx.fillStyle = cores.acentoTexto;
  let y = escreverLinhas(ctx, titulo, x, MARGEM_LATERAL, 86);
  ctx.font = fonte(38, 500);
  y = escreverLinhas(ctx, [textoDataHorario(escala)], x, y + 14, 50);
  if (escala.local) {
    ctx.font = fonte(32, 400);
    escreverLinhas(ctx, quebrarTexto(ctx, escala.local, larguraUtil, 1), x, y + 4, 44);
  }

  return { x, largura: larguraUtil, topo: alturaFaixa + 10 + 64 };
}

const ESTILOS: Record<EstiloImagem, (cena: Cena) => Area> = {
  classico: cenaClassico,
  cartaz: cenaCartaz,
  faixa: cenaFaixa,
};

function medirObservacoes(ctx: CanvasRenderingContext2D, texto: string, largura: number): { linhas: string[]; altura: number } {
  const padding = 36;
  ctx.font = fonte(34, 500);
  const linhas = quebrarTexto(ctx, texto, largura - padding * 2, 6);
  return { linhas, altura: padding + 30 + 16 + linhas.length * 46 + padding };
}

function desenharObservacoes(cena: Cena, texto: string, area: Area, y: number): void {
  const { ctx, cores } = cena;
  const { linhas, altura } = medirObservacoes(ctx, texto, area.largura);
  const padding = 36;
  preencherRetangulo(ctx, area.x, y, area.largura, altura, 24, cores.destaque, 0.1);

  ctx.textBaseline = 'top';
  ctx.fillStyle = cores.destaque;
  ctx.font = fonte(26, 800);
  ctx.fillText('OBSERVAÇÕES', area.x + padding, y + padding);
  ctx.fillStyle = cores.texto;
  ctx.font = fonte(34, 500);
  escreverLinhas(ctx, linhas, area.x + padding, y + padding + 46, 46);
}

function medirPaleta(ctx: CanvasRenderingContext2D, paleta: PaletaCompartilhada[], largura: number): PaletaLayout {
  const util = largura - PADDING_BLOCO * 2;
  const passoPonto = PONTO_PALETA - SOBREPOSICAO_PONTOS;
  ctx.font = fonte(32, 600);

  const linhas: EntradaPaleta[][] = [[]];
  let x = 0;
  let omitidas = 0;
  for (const item of paleta) {
    if (omitidas > 0) {
      omitidas++;
      continue;
    }
    const larguraPontos = PONTO_PALETA + (item.cores.length - 1) * passoPonto;
    const rotulo = truncar(ctx, rotuloPaleta(item), util - larguraPontos - 16);
    const larguraEntrada = larguraPontos + 16 + ctx.measureText(rotulo).width;
    let linha = linhas[linhas.length - 1];
    if (linha.length > 0 && x + larguraEntrada > util) {
      if (linhas.length === MAX_LINHAS_PALETA) {
        omitidas++;
        continue;
      }
      linha = [];
      linhas.push(linha);
      x = 0;
    }
    linha.push({ item, rotulo, x, larguraPontos });
    x += larguraEntrada + 40;
  }

  const altura = PADDING_BLOCO * 2 + 30 + 18 + linhas.length * ALTURA_LINHA_PALETA + (linhas.length - 1) * 10;
  return { linhas, omitidas, altura };
}

function desenharPaleta(cena: Cena, layout: PaletaLayout, area: Area, y: number): void {
  const { ctx, cores } = cena;
  const xBloco = area.x + PADDING_BLOCO;
  preencherRetangulo(ctx, area.x, y, area.largura, layout.altura, 24, cores.destaque, 0.1);

  ctx.save();
  ctx.textBaseline = 'top';
  ctx.fillStyle = cores.destaque;
  ctx.font = fonte(26, 800);
  ctx.fillText('PALETA DE CORES', xBloco, y + PADDING_BLOCO);
  if (layout.omitidas > 0) {
    ctx.textAlign = 'right';
    ctx.fillText(`+ ${layout.omitidas}`, area.x + area.largura - PADDING_BLOCO, y + PADDING_BLOCO);
    ctx.textAlign = 'left';
  }

  let yLinha = y + PADDING_BLOCO + 30 + 18;
  for (const linha of layout.linhas) {
    const centro = yLinha + ALTURA_LINHA_PALETA / 2;
    for (const entrada of linha) {
      const x0 = xBloco + entrada.x;
      entrada.item.cores.forEach((cor, i) => {
        ctx.beginPath();
        ctx.arc(x0 + PONTO_PALETA / 2 + i * (PONTO_PALETA - SOBREPOSICAO_PONTOS), centro, PONTO_PALETA / 2, 0, Math.PI * 2);
        ctx.fillStyle = cor.hex;
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = cores.secundario;
        ctx.stroke();
      });
      ctx.textBaseline = 'middle';
      ctx.fillStyle = cores.texto;
      ctx.font = fonte(32, 600);
      ctx.fillText(entrada.rotulo, x0 + entrada.larguraPontos + 16, centro);
    }
    yLinha += ALTURA_LINHA_PALETA + 10;
  }
  ctx.restore();
}

function medirPilula(ctx: CanvasRenderingContext2D, texto: string, tamanho: number): number {
  ctx.font = fonte(tamanho * 0.7, 700);
  return ctx.measureText(texto).width + tamanho * 0.9;
}

function layoutarItens(ctx: CanvasRenderingContext2D, itens: ItemRoteiro[], largura: number, s: number): { linhas: LinhaRoteiro[]; altura: number } {
  const linhas: LinhaRoteiro[] = [];
  let y = 0;

  itens.forEach((item, i) => {
    if (item.tipo === 'bloco') {
      if (i > 0) y += s * 0.9;
      const altura = s * 1.3;
      linhas.push({ item, y, altura, titulo: [], subtitulos: [], colNumero: 0, larguraTitulo: largura, larguraTom: 0 });
      y += altura + s * 0.4;
      return;
    }

    const larguraTom = item.tom ? medirPilula(ctx, item.tom, s) : 0;
    const colNumero = s * 1.9;
    const larguraTitulo = largura - colNumero - (larguraTom ? larguraTom + s * 0.6 : 0);
    ctx.font = fonte(s, 700);
    const titulo = quebrarTexto(ctx, item.titulo, larguraTitulo, 2);
    ctx.font = fonte(s * 0.72, 500);
    const subtitulos = [
      ...(item.artista ? [truncar(ctx, item.artista, larguraTitulo)] : []),
      ...(item.equipe.length ? quebrarTexto(ctx, item.equipe.join(' · '), larguraTitulo, 2) : []),
    ];
    const altura = titulo.length * s * 1.22 + subtitulos.length * s * 0.82;
    linhas.push({ item, y, altura, titulo, subtitulos, colNumero, larguraTitulo, larguraTom });
    y += altura + s * 0.6;
  });

  return { linhas, altura: y };
}

function ajustarLista(ctx: CanvasRenderingContext2D, itens: ItemRoteiro[], largura: number, alturaMax: number): ListaLayout {
  for (const tamanho of TAMANHOS_LISTA) {
    const layout = layoutarItens(ctx, itens, largura, tamanho);
    if (layout.altura <= alturaMax) return { ...layout, tamanho, omitidas: 0 };
  }

  const menor = TAMANHOS_LISTA[TAMANHOS_LISTA.length - 1];
  const alturaResumo = menor * 1.8;
  for (let quantidade = itens.length; quantidade > 0; quantidade--) {
    if (itens[quantidade - 1].tipo === 'bloco') continue;
    const layout = layoutarItens(ctx, itens.slice(0, quantidade), largura, menor);
    if (layout.altura + alturaResumo <= alturaMax) {
      const omitidas = itens.slice(quantidade).filter(item => item.tipo === 'musica').length;
      return { ...layout, tamanho: menor, omitidas };
    }
  }

  return {
    linhas: [],
    altura: 0,
    tamanho: menor,
    omitidas: itens.filter(item => item.tipo === 'musica').length,
  };
}

function desenharBloco(cena: Cena, linha: LinhaRoteiro, area: Area, y: number, s: number): void {
  const { ctx, cores } = cena;
  const item = linha.item as Extract<ItemRoteiro, { tipo: 'bloco' }>;

  ctx.font = fonte(s * 0.95, 800);
  ctx.fillStyle = cores.destaque;
  const nome = item.nome.toUpperCase();
  ctx.fillText(nome, area.x, y);
  if (item.descricao) {
    const xDescricao = area.x + ctx.measureText(nome).width + s * 0.4;
    ctx.font = fonte(s * 0.8, 500);
    ctx.fillStyle = cores.secundario;
    ctx.fillText(truncar(ctx, `— ${item.descricao}`, area.largura - (xDescricao - area.x)), xDescricao, y + s * 0.1);
  }
  preencherRetangulo(ctx, area.x, y + s * 1.35, area.largura, 2, 1, cores.borda);
}

function desenharMusica(cena: Cena, linha: LinhaRoteiro, area: Area, y: number, s: number): void {
  const { ctx, cores } = cena;
  const item = linha.item as Extract<ItemRoteiro, { tipo: 'musica' }>;
  const xTitulo = area.x + linha.colNumero;

  ctx.font = fonte(s * 0.9, 500);
  ctx.fillStyle = cores.secundario;
  ctx.fillText(`${item.numero}.`, area.x, y + s * 0.05);

  ctx.font = fonte(s, 700);
  ctx.fillStyle = cores.texto;
  escreverLinhas(ctx, linha.titulo, xTitulo, y, s * 1.22);

  if (linha.subtitulos.length) {
    ctx.font = fonte(s * 0.72, 500);
    ctx.fillStyle = cores.secundario;
    linha.subtitulos.forEach((texto, i) => {
      ctx.fillText(texto, xTitulo, y + linha.titulo.length * s * 1.22 + i * s * 0.82);
    });
  }

  if (linha.larguraTom) {
    const alturaPilula = s * 0.95;
    const xPilula = area.x + area.largura - linha.larguraTom;
    const yPilula = y + s * 0.08;
    preencherRetangulo(ctx, xPilula, yPilula, linha.larguraTom, alturaPilula, alturaPilula / 2, cores.destaque, 0.16);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = fonte(s * 0.7, 700);
    ctx.fillStyle = cores.destaque;
    ctx.fillText(item.tom ?? '', xPilula + linha.larguraTom / 2, yPilula + alturaPilula / 2);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
  }
}

function desenharLista(cena: Cena, lista: ListaLayout, area: Area, y0: number): void {
  const { ctx, cores } = cena;
  const s = lista.tamanho;

  lista.linhas.forEach((linha, i) => {
    const y = y0 + linha.y;
    if (linha.item.tipo === 'bloco') {
      desenharBloco(cena, linha, area, y, s);
      return;
    }
    desenharMusica(cena, linha, area, y, s);
    const proximo = lista.linhas[i + 1];
    if (proximo?.item.tipo === 'musica') {
      preencherRetangulo(ctx, area.x, y + linha.altura + s * 0.3, area.largura, 2, 1, cores.borda);
    }
  });

  if (lista.omitidas > 0) {
    const plural = lista.omitidas === 1 ? 'música' : 'músicas';
    ctx.textBaseline = 'top';
    ctx.font = fonte(s * 0.85, 600);
    ctx.fillStyle = cores.destaque;
    ctx.fillText(`+ ${lista.omitidas} ${plural}`, area.x, y0 + lista.altura + s * 0.2);
  }
}

function desenharRodape(cena: Cena): void {
  const { ctx, altura, cores } = cena;
  const x = MARGEM_LATERAL;
  const y = altura - 120;

  preencherRetangulo(ctx, x, y - 26, 52, 52, 14, cores.acento);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = fonte(30, 800);
  ctx.fillStyle = cores.acentoTexto;
  ctx.fillText('R', x + 26, y);

  ctx.textAlign = 'left';
  ctx.font = fonte(32, 800);
  ctx.fillStyle = cores.texto;
  ctx.fillText(MARCA, x + 70, y);
}

export function desenharEscala(
  canvas: HTMLCanvasElement,
  escala: EscalaCompartilhada,
  opcoes: OpcoesCompartilhamento,
): void {
  const { largura, altura } = DIMENSOES_FORMATO[opcoes.formato];
  canvas.width = largura;
  canvas.height = altura;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const cores = PALETAS[opcoes.tema];
  ctx.fillStyle = cores.fundo;
  ctx.fillRect(0, 0, largura, altura);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  const cena: Cena = {
    ctx,
    largura,
    altura,
    cores,
    escala,
    itens: montarItensRoteiro(escala, opcoes.incluir),
    observacoes: opcoes.incluir.includes('observacoes') ? escala.observacoes : null,
    paleta: opcoes.incluir.includes('paleta') ? escala.paleta : [],
  };

  const area = ESTILOS[opcoes.estilo](cena);
  const limiteConteudo = altura - 200;
  let topoBlocos = limiteConteudo;

  if (cena.paleta.length) {
    const layout = medirPaleta(ctx, cena.paleta, area.largura);
    topoBlocos -= layout.altura;
    desenharPaleta(cena, layout, area, topoBlocos);
  }

  if (cena.observacoes) {
    const { altura: alturaObs } = medirObservacoes(ctx, cena.observacoes, area.largura);
    topoBlocos -= alturaObs + (topoBlocos < limiteConteudo ? 24 : 0);
    desenharObservacoes(cena, cena.observacoes, area, topoBlocos);
  }

  const limiteLista = topoBlocos < limiteConteudo ? topoBlocos - 48 : limiteConteudo;
  const lista = ajustarLista(ctx, cena.itens, area.largura, limiteLista - area.topo);
  desenharLista(cena, lista, area, area.topo);
  desenharRodape(cena);
}

export function canvasParaPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('Falha ao gerar PNG'))), 'image/png');
  });
}
