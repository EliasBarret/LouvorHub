import { EstrategiaEquipe, EstrategiaMusicas } from '../../../models';

export const ESTRATEGIAS_EQUIPE: { valor: EstrategiaEquipe; rotulo: string; dica: string }[] = [
  { valor: 'equilibrada', rotulo: 'Equilibrada', dica: 'Distribui as escalas: prioriza quem tocou menos no período.' },
  { valor: 'rodizio', rotulo: 'Rodízio', dica: 'Prioriza quem está há mais tempo sem tocar.' },
  { valor: 'manter_base', rotulo: 'Manter base', dica: 'Usa a equipe da última escala deste culto e só troca quem estiver indisponível.' },
];

export const ESTRATEGIAS_MUSICAS: { valor: EstrategiaMusicas; rotulo: string; dica: string }[] = [
  { valor: 'rodizio', rotulo: 'Rodízio', dica: 'Evita repetição: prioriza músicas que não são tocadas há mais tempo.' },
  { valor: 'mais_tocadas', rotulo: 'Mais tocadas', dica: 'Prioriza as músicas que a igreja mais canta.' },
  { valor: 'equilibrio', rotulo: 'Equilíbrio', dica: 'Mistura músicas conhecidas com outras que não aparecem há algum tempo.' },
];
