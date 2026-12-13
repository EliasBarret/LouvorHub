import { MusicaRepertorio, Repertorio } from '../models';
import { nomeDaCor } from '../pages/nova-escala/nova-escala.dominio';

export type FormatoImagem = 'story' | 'quadrado' | 'vertical';
export type EstiloImagem = 'classico' | 'cartaz' | 'faixa';
export type TemaImagem = 'claro' | 'escuro';
export type ConteudoEscala = 'musicas' | 'tons' | 'musicos' | 'roteiro' | 'observacoes' | 'paleta';

export interface OpcoesCompartilhamento {
  formato: FormatoImagem;
  estilo: EstiloImagem;
  tema: TemaImagem;
  incluir: readonly ConteudoEscala[];
}

export interface MusicaCompartilhada {
  titulo: string;
  artista: string;
  tom: string | null;
  equipe: string[];
}

export interface BlocoCompartilhado {
  nome: string | null;
  descricao: string | null;
  musicas: MusicaCompartilhada[];
}

export interface CorCompartilhada {
  hex: string;
  nome: string;
}

export interface PaletaCompartilhada {
  descricao: string;
  cores: CorCompartilhada[];
}

export interface EscalaCompartilhada {
  nome: string;
  dataCulto: string;
  horario: string | null;
  local: string | null;
  observacoes: string | null;
  paleta: PaletaCompartilhada[];
  blocos: BlocoCompartilhado[];
}

export type ItemRoteiro =
  | { tipo: 'bloco'; nome: string; descricao: string | null }
  | { tipo: 'musica'; numero: number; titulo: string; artista: string; tom: string | null; equipe: string[] };

export interface PartesDataCulto {
  dia: string;
  mesAbreviado: string;
  mesNome: string;
  diaSemana: string;
}

export const OPCOES_PADRAO: OpcoesCompartilhamento = {
  formato: 'story',
  estilo: 'classico',
  tema: 'claro',
  incluir: ['musicas', 'tons'],
};

function primeiroNome(nome: string): string {
  return nome.trim().split(/\s+/)[0] ?? '';
}

function capitalizar(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

const COR_HEX = /^#[0-9a-f]{6}$/i;

function montarPaleta(repertorio: Repertorio): PaletaCompartilhada[] {
  return (repertorio.paletaCores ?? []).flatMap(item => {
    const cores = item.cores
      .filter(hex => COR_HEX.test(hex))
      .map(hex => ({ hex, nome: nomeDaCor(hex, item.nomes) }));
    return cores.length ? [{ descricao: item.descricao.trim(), cores }] : [];
  });
}

/** 'Camisa: azul, rosa' (ou só 'azul, rosa' quando a vestimenta não tem descrição). */
export function rotuloPaleta(item: PaletaCompartilhada): string {
  const nomes = item.cores.map(cor => cor.nome).join(', ');
  return item.descricao ? `${item.descricao}: ${nomes}` : nomes;
}

/** A paleta entra por padrão quando a escala tem uma. */
export function incluirPadrao(escala: EscalaCompartilhada): readonly ConteudoEscala[] {
  return escala.paleta.length ? [...OPCOES_PADRAO.incluir, 'paleta'] : OPCOES_PADRAO.incluir;
}

export function montarEscalaCompartilhada(repertorio: Repertorio): EscalaCompartilhada {
  const paraMusica = (musica: MusicaRepertorio): MusicaCompartilhada => ({
    titulo: musica.titulo,
    artista: musica.artista,
    tom: (musica.tomOverride ?? musica.tom) || null,
    // Quem conduz vem primeiro, no lugar do papel de cantor/instrumento.
    equipe: [
      ...(musica.conducao ? [`Condução: ${primeiroNome(musica.conducao.nome)}`] : []),
      ...musica.cantores
        .filter(cantor => cantor.id !== musica.conducao?.id)
        .map(cantor => `Cantor: ${primeiroNome(cantor.nome)}`),
      ...musica.musicos
        .filter(musico => musico.id !== musica.conducao?.id)
        .map(musico => `${capitalizar(musico.instrumento)}: ${primeiroNome(musico.nome)}`),
    ],
  });

  const blocos: BlocoCompartilhado[] = repertorio.blocos?.length
    ? repertorio.blocos.map(bloco => ({
        nome: bloco.nome,
        descricao: bloco.descricao,
        musicas: bloco.musicas.map(paraMusica),
      }))
    : [{ nome: null, descricao: null, musicas: (repertorio.musicas ?? []).map(paraMusica) }];

  return {
    nome: repertorio.nome,
    dataCulto: repertorio.dataCulto,
    horario: repertorio.horario || null,
    local: repertorio.localCulto || null,
    observacoes: repertorio.aviso?.trim() || null,
    paleta: montarPaleta(repertorio),
    blocos,
  };
}

export function montarItensRoteiro(
  escala: EscalaCompartilhada,
  incluir: readonly ConteudoEscala[],
): ItemRoteiro[] {
  const mostrarMusicas = incluir.includes('musicas');
  const mostrarTons = incluir.includes('tons');
  const mostrarMusicos = incluir.includes('musicos');
  const mostrarRoteiro = incluir.includes('roteiro');
  const itens: ItemRoteiro[] = [];
  let numero = 0;

  for (const bloco of escala.blocos) {
    if (mostrarRoteiro && bloco.nome) {
      itens.push({ tipo: 'bloco', nome: bloco.nome, descricao: bloco.descricao });
    }
    if (!mostrarMusicas) continue;

    for (const musica of bloco.musicas) {
      numero += 1;
      itens.push({
        tipo: 'musica',
        numero,
        titulo: musica.titulo,
        artista: musica.artista,
        tom: mostrarTons ? musica.tom : null,
        equipe: mostrarMusicos ? musica.equipe : [],
      });
    }
  }

  return itens;
}

export function partesDataCulto(dataCulto: string): PartesDataCulto | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(dataCulto.trim());
  if (!match) return null;

  const [, dia, mes, ano] = match;
  const data = new Date(Date.UTC(Number(ano), Number(mes) - 1, Number(dia)));
  if (Number.isNaN(data.getTime())) return null;

  const diaSemana = data.toLocaleDateString('pt-BR', { weekday: 'long', timeZone: 'UTC' });
  return {
    dia: String(Number(dia)),
    mesAbreviado: data.toLocaleDateString('pt-BR', { month: 'short', timeZone: 'UTC' }).replace('.', '').toUpperCase(),
    mesNome: data.toLocaleDateString('pt-BR', { month: 'long', timeZone: 'UTC' }).toUpperCase(),
    diaSemana: diaSemana.charAt(0).toUpperCase() + diaSemana.slice(1),
  };
}

export function textoDataHorario(escala: EscalaCompartilhada): string {
  return [escala.dataCulto, escala.horario].filter(Boolean).join(' · ');
}

export function gerarTextoEscala(escala: EscalaCompartilhada, incluir: readonly ConteudoEscala[]): string {
  const cabecalho = [escala.nome, textoDataHorario(escala)];
  if (escala.local) cabecalho.push(escala.local);
  if (incluir.includes('paleta') && escala.paleta.length) {
    cabecalho.push(`Paleta: ${escala.paleta.map(rotuloPaleta).join(' · ')}`);
  }

  const corpo: string[] = [];
  for (const item of montarItensRoteiro(escala, incluir)) {
    if (item.tipo === 'bloco') {
      if (corpo.length) corpo.push('');
      const nome = item.nome.toUpperCase();
      corpo.push(item.descricao ? `${nome} — ${item.descricao}` : nome);
    } else {
      const artista = item.artista ? ` - ${item.artista}` : '';
      const tom = item.tom ? ` (Tom: ${item.tom})` : '';
      corpo.push(`${item.numero}. ${item.titulo}${artista}${tom}`);
      if (item.equipe.length) corpo.push(`   ${item.equipe.join(' · ')}`);
    }
  }

  const linhas = [...cabecalho];
  if (corpo.length) linhas.push('', ...corpo);
  if (incluir.includes('observacoes') && escala.observacoes) {
    linhas.push('', 'Observações:', escala.observacoes);
  }
  return linhas.join('\n');
}

export function nomeArquivoEscala(escala: EscalaCompartilhada): string {
  const slug = (texto: string) =>
    texto
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  const data = escala.dataCulto.replace(/\//g, '-');
  return `escala-${slug(escala.nome) || 'culto'}-${data}.png`;
}
