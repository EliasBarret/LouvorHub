import { MedleyParte, MedleyParteForm, Musica, MusicaVersaoResumo } from '../../models';
import { Trecho, TRECHOS } from '../biblioteca/biblioteca.util';

/** Igual ao mínimo do back; não há máximo. */
export const MIN_PARTES_MEDLEY = 2;

/** Parte do medley em edição. A mesma música pode aparecer várias vezes (cada parte tem a própria chave). */
export interface ParteMedley {
  chave: number;
  musicaId: number;
  titulo: string;
  artista: string;
  capaUrl: string | null;
  versoes: MusicaVersaoResumo[];
  versaoId: number | null;
  /** Tom escolhido só para esta parte; vazio usa o da versão. */
  tom: string;
  /** Tom conhecido quando as versões da música não foram carregadas. */
  tomReserva: string;
  trecho: Trecho;
}

let proximaChave = 1;
const novaChave = () => proximaChave++;

function versaoPadrao(versoes: MusicaVersaoResumo[]): MusicaVersaoResumo | undefined {
  return versoes.find((v) => v.principal) ?? versoes[0];
}

function resumoDasVersoes(musica: Musica): MusicaVersaoResumo[] {
  return (musica.versoes ?? []).map(({ id, nome, principal, tom, tomFeminino }) => ({ id, nome, principal, tom, tomFeminino }));
}

/** Tom da versão escolhida para a parte (ou o reserva, sem versões carregadas). */
export function tomPadraoDaParte(parte: ParteMedley): string {
  const versao = parte.versoes.find((v) => v.id === parte.versaoId) ?? versaoPadrao(parte.versoes);
  return versao?.tom || versao?.tomFeminino || parte.tomReserva;
}

export function tomDaParte(parte: ParteMedley): string {
  return parte.tom || tomPadraoDaParte(parte);
}

/**
 * Sempre acrescenta uma parte no fim (não há limite). Se a música já está no medley,
 * a nova parte entra como "Só refrão", o caso comum de voltar ao refrão de uma música anterior.
 */
export function adicionarParte(partes: ParteMedley[], musica: Musica): ParteMedley[] {
  const versoes = resumoDasVersoes(musica);
  const repetida = partes.some((p) => p.musicaId === musica.id);
  const nova: ParteMedley = {
    chave: novaChave(),
    musicaId: musica.id,
    titulo: musica.titulo,
    artista: musica.artista,
    capaUrl: musica.capaUrl ?? null,
    versoes,
    versaoId: versaoPadrao(versoes)?.id ?? null,
    tom: '',
    tomReserva: musica.tom || musica.tomFeminino || '',
    trecho: repetida ? 'Só refrão' : 'Completa',
  };
  return [...partes, nova];
}

export function moverParte(partes: ParteMedley[], indice: number, delta: -1 | 1): ParteMedley[] {
  const destino = indice + delta;
  if (indice < 0 || indice >= partes.length || destino < 0 || destino >= partes.length) return partes;
  const copia = [...partes];
  [copia[indice], copia[destino]] = [copia[destino], copia[indice]];
  return copia;
}

export function removerParte(partes: ParteMedley[], indice: number): ParteMedley[] {
  return partes.filter((_, i) => i !== indice);
}

export function atualizarParte(partes: ParteMedley[], indice: number, mudanca: Partial<ParteMedley>): ParteMedley[] {
  return partes.map((p, i) => (i === indice ? { ...p, ...mudanca } : p));
}

/** "Bondade de Deus + Jeová Jireh": títulos na ordem, sem repetir os que voltam no fim. */
export function tituloSugerido(partes: ParteMedley[]): string {
  const vistos = new Set<number>();
  const titulos: string[] = [];
  for (const parte of partes) {
    if (vistos.has(parte.musicaId)) continue;
    vistos.add(parte.musicaId);
    titulos.push(parte.titulo.trim());
  }
  return titulos.join(' + ').slice(0, 200);
}

/** Tom de cada parte na ordem; '?' quando nem a parte nem a versão têm tom. */
export function sequenciaDeTons(partes: ParteMedley[]): string[] {
  return partes.map((p) => tomDaParte(p) || '?');
}

export function temMudancaDeTom(sequencia: string[]): boolean {
  return sequencia.some((tom, i) => i > 0 && tom !== '?' && sequencia[i - 1] !== '?' && tom !== sequencia[i - 1]);
}

/** Intérprete sugerido: o artista comum a todas as partes, se houver. */
export function artistaSugerido(partes: ParteMedley[]): string {
  const artistas = new Set(partes.map((p) => p.artista.trim()).filter(Boolean));
  return artistas.size === 1 ? [...artistas][0] : '';
}

/** Corpo que o back espera em `partes` (só os campos do DTO). */
export function partesParaEnvio(partes: ParteMedley[]): MedleyParteForm[] {
  return partes.map((p) => ({
    musicaId: p.musicaId,
    ...(p.versaoId ? { versaoId: p.versaoId } : {}),
    ...(p.tom ? { tom: p.tom } : {}),
    trecho: p.trecho,
  }));
}

/** Partes de um medley salvo; `biblioteca` completa as versões de cada música para a troca de versão. */
export function partesDoMedley(salvas: MedleyParte[], biblioteca: Musica[] = []): ParteMedley[] {
  const porId = new Map(biblioteca.map((m) => [m.id, m]));
  return [...salvas]
    .sort((a, b) => a.ordem - b.ordem)
    .map((parte) => {
      const musica = porId.get(parte.musicaId);
      const versoes = musica ? resumoDasVersoes(musica) : [];
      const trecho = (TRECHOS as readonly string[]).includes(parte.trecho ?? '') ? (parte.trecho as Trecho) : 'Completa';
      return {
        chave: novaChave(),
        musicaId: parte.musicaId,
        titulo: parte.titulo,
        artista: parte.artista ?? musica?.artista ?? '',
        capaUrl: parte.capaUrl ?? musica?.capaUrl ?? null,
        versoes,
        versaoId: parte.versaoId ?? null,
        tom: parte.tom ?? '',
        tomReserva: parte.tom ? musica?.tom || musica?.tomFeminino || '' : parte.tomEfetivo ?? '',
        trecho,
      };
    });
}

export function medleyValido(partes: ParteMedley[]): boolean {
  return partes.length >= MIN_PARTES_MEDLEY;
}
