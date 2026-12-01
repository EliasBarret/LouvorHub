import { Musica, UsoMusica } from '../../../models';
import { descreverIntervalo, diasEntre, rotuloDiaMes } from '../nova-escala.dominio';

/** Até quantos dias depois de tocada a música ainda conta como repetição. */
export const DIAS_REPETICAO = 14;
/** Janela da aba "Recentes". */
export const DIAS_RECENTES = 28;

export interface SeloUso {
  texto: string;
  tom: 'info' | 'aviso' | 'neutro';
}

const porTitulo = (a: Musica, b: Musica): number => a.titulo.localeCompare(b.titulo, 'pt-BR');

/** Dias desde a última vez tocada até a data da escala; `null` se nunca foi tocada. */
const diasDesdeUltimaVez = (uso: UsoMusica | undefined, dataEscala: string): number | null =>
  uso?.ultimaVez ? diasEntre(uso.ultimaVez, dataEscala) : null;

/** Já há outro culto agendado com a música a até duas semanas da data da escala. */
function agendadaPerto(uso: UsoMusica | undefined, dataEscala: string): boolean {
  if (!uso?.proximaVez) return false;
  const dias = Math.abs(diasEntre(uso.proximaVez, dataEscala));
  return dias > 0 && dias <= DIAS_REPETICAO;
}

/** Quando a música foi tocada em relação à data da escala; repetição recente vem em destaque. */
export function selosDeUso(uso: UsoMusica | undefined, dataEscala: string): SeloUso[] {
  if (!uso || (!uso.ultimaVez && !uso.proximaVez)) return [{ texto: 'nunca tocada nesta igreja', tom: 'info' }];

  const selos: SeloUso[] = [];
  if (uso.ultimaVez) {
    const dias = diasEntre(uso.ultimaVez, dataEscala);
    if (dias < 0) selos.push({ texto: `tocada em ${rotuloDiaMes(uso.ultimaVez)}`, tom: 'neutro' });
    else if (dias === 0) selos.push({ texto: 'tocada no mesmo dia', tom: 'aviso' });
    else if (dias <= DIAS_REPETICAO) selos.push({ texto: `tocada há ${descreverIntervalo(dias)}`, tom: 'aviso' });
    else selos.push({ texto: `há ${descreverIntervalo(dias)}`, tom: 'neutro' });
  }
  if (uso.proximaVez) {
    selos.push({
      texto: `já na escala de ${rotuloDiaMes(uso.proximaVez)}`,
      tom: agendadaPerto(uso, dataEscala) ? 'aviso' : 'neutro',
    });
  }
  return selos;
}

const espera = (dias: number | null): number => (dias !== null && dias > DIAS_REPETICAO ? dias : -1);

/** As que estão há mais tempo sem tocar; as nunca tocadas vêm depois, por título. */
export function sugestoes(musicas: Musica[], uso: Map<number, UsoMusica>, dataEscala: string): Musica[] {
  return musicas
    .map((musica) => ({
      musica,
      dias: diasDesdeUltimaVez(uso.get(musica.id), dataEscala),
      perto: agendadaPerto(uso.get(musica.id), dataEscala),
    }))
    .filter(({ dias, perto }) => !perto && (dias === null || dias < 0 || dias > DIAS_REPETICAO))
    .sort((a, b) => espera(b.dias) - espera(a.dias) || porTitulo(a.musica, b.musica))
    .map(({ musica }) => musica);
}

/** Tocadas nas últimas quatro semanas, das mais recentes para as mais antigas. */
export function recentes(musicas: Musica[], uso: Map<number, UsoMusica>, dataEscala: string): Musica[] {
  return musicas
    .map((musica) => ({ musica, dias: diasDesdeUltimaVez(uso.get(musica.id), dataEscala) }))
    .filter((item): item is { musica: Musica; dias: number } => item.dias !== null && item.dias >= 0 && item.dias <= DIAS_RECENTES)
    .sort((a, b) => a.dias - b.dias || porTitulo(a.musica, b.musica))
    .map(({ musica }) => musica);
}

export const emOrdemAlfabetica = (musicas: Musica[]): Musica[] => [...musicas].sort(porTitulo);
