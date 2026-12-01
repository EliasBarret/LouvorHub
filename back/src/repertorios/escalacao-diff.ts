/**
 * Diferenças entre a equipe gravada de uma escala e a que o ministro acabou de montar.
 * Serve para editar sem apagar tudo: quem não mudou mantém suas respostas ("conheço",
 * presença) e só os afetados são avisados.
 */

/** Pessoa numa música. O vocal é gravado com o instrumento 'Cantor'. */
export interface ParEscalacao {
  usuarioId: number;
  musicaId: number;
  instrumento: string;
}

export interface MusicaComEquipe {
  musicaId: number;
  cantores?: number[];
  musicos?: { usuarioId: number; instrumento: string }[];
}

export interface DiffEscalacoes {
  /** Pessoa escalada numa música em que ainda não estava. */
  criar: ParEscalacao[];
  /** Mesma pessoa e música, mas com outro instrumento (a resposta "conheço" é mantida). */
  trocarInstrumento: ParEscalacao[];
  /** Pessoa que deixou de tocar uma música. */
  remover: ParEscalacao[];
  /** Pessoas que não tinham nenhuma música e passaram a ter. */
  entraram: number[];
  /** Pessoas que tinham músicas e ficaram sem nenhuma. */
  sairam: number[];
  /** Continuam escaladas, mas com músicas ou instrumentos diferentes. */
  alteradas: number[];
}

const chave = (par: { usuarioId: number; musicaId: number }) =>
  `${par.usuarioId}:${par.musicaId}`;

/**
 * Converte a equipe de cada música em pares. Cantores entram primeiro e músicos depois;
 * se a mesma pessoa aparecer duas vezes na música, vale a última (como no upsert antigo).
 */
export function resolverPares(musicas: MusicaComEquipe[]): ParEscalacao[] {
  const pares = new Map<string, ParEscalacao>();
  for (const musica of musicas) {
    for (const usuarioId of musica.cantores ?? []) {
      pares.set(chave({ usuarioId, musicaId: musica.musicaId }), {
        usuarioId,
        musicaId: musica.musicaId,
        instrumento: 'Cantor',
      });
    }
    for (const musico of musica.musicos ?? []) {
      pares.set(
        chave({ usuarioId: musico.usuarioId, musicaId: musica.musicaId }),
        {
          usuarioId: musico.usuarioId,
          musicaId: musica.musicaId,
          instrumento: musico.instrumento,
        },
      );
    }
  }
  return [...pares.values()];
}

export function calcularDiffEscalacoes(
  atuais: ParEscalacao[],
  desejados: ParEscalacao[],
): DiffEscalacoes {
  const antes = new Map(atuais.map((par) => [chave(par), par]));
  const depois = new Map(desejados.map((par) => [chave(par), par]));

  const criar: ParEscalacao[] = [];
  const trocarInstrumento: ParEscalacao[] = [];
  const remover: ParEscalacao[] = [];

  for (const [k, par] of depois) {
    const atual = antes.get(k);
    if (!atual) criar.push(par);
    else if (atual.instrumento !== par.instrumento) trocarInstrumento.push(par);
  }
  for (const [k, par] of antes) {
    if (!depois.has(k)) remover.push(par);
  }

  const usuariosAntes = new Set(atuais.map((par) => par.usuarioId));
  const usuariosDepois = new Set(desejados.map((par) => par.usuarioId));
  const entraram = [...usuariosDepois].filter((id) => !usuariosAntes.has(id));
  const sairam = [...usuariosAntes].filter((id) => !usuariosDepois.has(id));

  const alteradas = new Set<number>();
  for (const par of [...criar, ...trocarInstrumento, ...remover]) {
    if (usuariosAntes.has(par.usuarioId) && usuariosDepois.has(par.usuarioId)) {
      alteradas.add(par.usuarioId);
    }
  }

  return {
    criar,
    trocarInstrumento,
    remover,
    entraram,
    sairam,
    alteradas: [...alteradas],
  };
}
