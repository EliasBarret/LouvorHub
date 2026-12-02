import { FormatoMusica, TipoMusica } from '@prisma/client';
import { MIN_PARTES_MEDLEY, tituloSugerido } from '../medley';
import { NOME_VERSAO_PADRAO, VersaoEntrada } from '../versoes';

export const MAX_LINHAS_IMPORTACAO = 2000;
export const MAX_BYTES_IMPORTACAO = 2 * 1024 * 1024;

export type ChaveColuna =
  | 'titulo'
  | 'artista'
  | 'formato'
  | 'versao'
  | 'principal'
  | 'tom'
  | 'tomFeminino'
  | 'bpm'
  | 'momentos'
  | 'partes'
  | 'linkYoutube'
  | 'linkSpotify'
  | 'linkCifra'
  | 'observacoes';

interface Coluna {
  chave: ChaveColuna;
  titulo: string;
  largura: number;
  ajuda: string;
  apelidos?: string[];
}

export const ROTULO_MOMENTO: Record<TipoMusica, string> = {
  Abertura: 'Abertura',
  Adoracao: 'Adoração',
  Ofertorio: 'Ofertório',
  Solo: 'Solo',
  Apelo: 'Apelo',
  DistribuicaoElementos: 'Distribuição dos Elementos',
};

export const COLUNAS: Coluna[] = [
  {
    chave: 'titulo',
    titulo: 'Título',
    largura: 30,
    ajuda:
      'Obrigatório (no medley, vazio = "Música A + Música B"). Repita título e artista em outra linha para cadastrar outra versão.',
    apelidos: ['nome', 'musica'],
  },
  {
    chave: 'artista',
    titulo: 'Artista',
    largura: 24,
    ajuda: 'Ministério, cantor(a) ou banda.',
    apelidos: ['cantor', 'interprete'],
  },
  {
    chave: 'formato',
    titulo: 'Formato',
    largura: 11,
    ajuda: '"música" (padrão) ou "medley".',
  },
  {
    chave: 'versao',
    titulo: 'Versão',
    largura: 16,
    ajuda: `Nome da versão: Original, Acústico, Tom da Ana… Vazio = ${NOME_VERSAO_PADRAO}.`,
    apelidos: ['nome da versao'],
  },
  {
    chave: 'principal',
    titulo: 'Principal',
    largura: 10,
    ajuda:
      '"sim" na versão usada por padrão nas escalas. Vazio = a primeira linha da música.',
  },
  {
    chave: 'tom',
    titulo: 'Tom',
    largura: 8,
    ajuda: 'Ex.: G, F#, Bb, Em.',
    apelidos: ['tom masculino'],
  },
  {
    chave: 'tomFeminino',
    titulo: 'Tom feminino',
    largura: 13,
    ajuda: 'Opcional.',
  },
  { chave: 'bpm', titulo: 'BPM', largura: 7, ajuda: 'Número de 0 a 300.' },
  {
    chave: 'momentos',
    titulo: 'Momentos',
    largura: 26,
    ajuda: `Separados por ";": ${Object.values(ROTULO_MOMENTO).join('; ')}.`,
    apelidos: ['momento', 'tipos', 'tipo'],
  },
  {
    chave: 'partes',
    titulo: 'Partes do medley',
    largura: 44,
    ajuda:
      'Só no medley: os títulos na ordem, separados por ";" — quantos quiser (mínimo 2), pode repetir. ' +
      'Se houver dois títulos iguais na biblioteca, escreva "Título - Artista".',
    apelidos: ['partes', 'musicas do medley'],
  },
  {
    chave: 'linkYoutube',
    titulo: 'YouTube',
    largura: 30,
    ajuda: 'Link do vídeo de referência.',
    apelidos: ['link youtube'],
  },
  {
    chave: 'linkSpotify',
    titulo: 'Spotify',
    largura: 30,
    ajuda: 'Link da faixa.',
    apelidos: ['link spotify'],
  },
  {
    chave: 'linkCifra',
    titulo: 'Cifra',
    largura: 30,
    ajuda: 'Link da cifra.',
    apelidos: ['link cifra'],
  },
  {
    chave: 'observacoes',
    titulo: 'Observações',
    largura: 30,
    ajuda: 'Texto livre.',
    apelidos: ['obs', 'observacao'],
  },
];

export interface LinhaLida {
  numero: number;
  celulas: Partial<Record<ChaveColuna, string>>;
}

export interface MusicaDaBiblioteca {
  id: number;
  titulo: string;
  artista: string;
  formato: FormatoMusica;
}

export type StatusLinha = 'ok' | 'duplicada' | 'erro';

export interface ResultadoLinha {
  linha: number;
  status: StatusLinha;
  titulo: string;
  artista: string;
  versao: string;
  formato: FormatoMusica;
  mensagem?: string;
  musicaId?: number;
}

export type ReferenciaParte = { biblioteca: number } | { planilha: number };

export interface MusicaPlanejada {
  grupo: number;
  titulo: string;
  artista: string;
  formato: FormatoMusica;
  observacoes: string;
  versoes: VersaoEntrada[];
  partes: ReferenciaParte[];
  linhas: number[];
}

export interface PlanoImportacao {
  resultados: ResultadoLinha[];
  musicas: MusicaPlanejada[];
}

/** Sem acento, sem pontuação e com espaços simples: "Jeová  Jireh!" → "jeova jireh". */
export const chaveTexto = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9#]+/g, ' ')
    .trim();

/** Índice da coluna → campo; devolve erro se faltar o título. */
export function mapearCabecalho(cabecalhos: string[]): {
  colunas: (ChaveColuna | null)[];
  erro?: string;
} {
  const porNome = new Map<string, ChaveColuna>();
  for (const coluna of COLUNAS) {
    for (const nome of [
      coluna.titulo,
      coluna.chave,
      ...(coluna.apelidos ?? []),
    ]) {
      porNome.set(chaveTexto(nome).replace(/ /g, ''), coluna.chave);
    }
  }
  const usadas = new Set<ChaveColuna>();
  const colunas = cabecalhos.map((cabecalho) => {
    const chave = porNome.get(chaveTexto(cabecalho ?? '').replace(/ /g, ''));
    if (!chave || usadas.has(chave)) return null;
    usadas.add(chave);
    return chave;
  });
  if (!usadas.has('titulo')) {
    return {
      colunas,
      erro: 'A primeira linha da planilha precisa ter a coluna "Título". Baixe o modelo para ver o formato.',
    };
  }
  return { colunas };
}

const NOTAS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const BEMOL_PARA_SUSTENIDO: Record<string, string> = {
  Db: 'C#',
  Eb: 'D#',
  Gb: 'F#',
  Ab: 'G#',
  Bb: 'A#',
  Cb: 'B',
  Fb: 'E',
};

/** "f#" → "F#", "Bb" → "A#", "em" → "Em"; `null` se não for um tom. */
export function normalizarTom(texto: string): string | null {
  const limpo = texto
    .trim()
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b')
    .replace(/\s+/g, '');
  if (!limpo) return '';
  const partes = /^([A-Ga-g])([#b]?)(m|min|-)?$/.exec(limpo);
  if (!partes) return null;
  let nota = partes[1].toUpperCase() + partes[2];
  nota = BEMOL_PARA_SUSTENIDO[nota] ?? nota;
  if (!NOTAS.includes(nota)) return null;
  return partes[3] ? `${nota}m` : nota;
}

const MOMENTO_POR_CHAVE = new Map<string, TipoMusica>(
  (Object.entries(ROTULO_MOMENTO) as [TipoMusica, string][]).flatMap(
    ([tipo, rotulo]) => [
      [chaveTexto(tipo), tipo],
      [chaveTexto(rotulo), tipo],
    ],
  ),
);
MOMENTO_POR_CHAVE.set('adoracoes', TipoMusica.Adoracao);
MOMENTO_POR_CHAVE.set('distribuicao', TipoMusica.DistribuicaoElementos);
MOMENTO_POR_CHAVE.set('ceia', TipoMusica.DistribuicaoElementos);
MOMENTO_POR_CHAVE.set('oferta', TipoMusica.Ofertorio);

const separarLista = (texto: string) =>
  texto
    .split(/[;\n]+/)
    .map((item) => item.trim())
    .filter(Boolean);

const SIM = new Set(['sim', 's', 'x', '1', 'true', 'verdadeiro', 'yes']);

interface LinhaInterpretada {
  numero: number;
  titulo: string;
  artista: string;
  formatoInformado: FormatoMusica | null;
  versao: VersaoEntrada & { nome: string };
  partes: string[];
  observacoes: string;
  erros: string[];
}

function interpretarLinha(linha: LinhaLida): LinhaInterpretada {
  const valor = (chave: ChaveColuna) => (linha.celulas[chave] ?? '').trim();
  const erros: string[] = [];

  const partes = separarLista(valor('partes'));
  let formatoInformado: FormatoMusica | null = null;
  const formato = chaveTexto(valor('formato'));
  if (formato === 'medley') formatoInformado = FormatoMusica.medley;
  else if (formato === 'musica') formatoInformado = FormatoMusica.musica;
  else if (formato)
    erros.push(
      `Formato "${valor('formato')}" inválido: use "música" ou "medley".`,
    );

  const titulo =
    valor('titulo') || (partes.length ? tituloSugerido(partes) : '');
  if (!titulo) erros.push('Informe o título.');
  else if (titulo.length > 200) erros.push('O título passa de 200 caracteres.');

  const tom = normalizarTom(valor('tom'));
  if (tom === null)
    erros.push(`Tom "${valor('tom')}" não reconhecido (ex.: G, F#, Bb, Em).`);
  const tomFeminino = normalizarTom(valor('tomFeminino'));
  if (tomFeminino === null)
    erros.push(`Tom feminino "${valor('tomFeminino')}" não reconhecido.`);

  let bpm: number | undefined;
  if (valor('bpm')) {
    bpm = Number(valor('bpm').replace(',', '.'));
    if (!Number.isFinite(bpm) || bpm < 0 || bpm > 300) {
      erros.push(`BPM "${valor('bpm')}" inválido: use um número de 0 a 300.`);
      bpm = undefined;
    } else {
      bpm = Math.round(bpm);
    }
  }

  const tipos: TipoMusica[] = [];
  for (const momento of separarLista(valor('momentos').replace(/,/g, ';'))) {
    const tipo = MOMENTO_POR_CHAVE.get(chaveTexto(momento));
    if (!tipo) erros.push(`Momento "${momento}" não reconhecido.`);
    else if (!tipos.includes(tipo)) tipos.push(tipo);
  }

  const links: Partial<
    Record<'linkYoutube' | 'linkSpotify' | 'linkCifra', string>
  > = {};
  for (const chave of ['linkYoutube', 'linkSpotify', 'linkCifra'] as const) {
    const link = valor(chave);
    if (link && !/^https?:\/\/\S+$/i.test(link))
      erros.push(`Link "${link}" inválido: deve começar com http(s)://`);
    else if (link) links[chave] = link;
  }

  const nomeVersao = valor('versao') || NOME_VERSAO_PADRAO;
  if (nomeVersao.length > 60)
    erros.push('O nome da versão passa de 60 caracteres.');

  return {
    numero: linha.numero,
    titulo,
    artista: valor('artista'),
    formatoInformado,
    partes,
    observacoes: valor('observacoes'),
    erros,
    versao: {
      nome: nomeVersao,
      principal: SIM.has(chaveTexto(valor('principal'))),
      tom: tom ?? '',
      tomFeminino: tomFeminino ?? '',
      bpm,
      tipos,
      ...links,
      observacoes: valor('observacoes'),
    },
  };
}

interface Grupo {
  indice: number;
  titulo: string;
  artista: string;
  formato: FormatoMusica;
  linhas: LinhaInterpretada[];
  partes: string[];
  duplicadaDe?: number;
  erroGeral?: string;
  referencias: ReferenciaParte[];
}

/**
 * Linhas → músicas agrupadas por título + artista (uma linha por versão). Medleys
 * resolvem as partes por título na biblioteca e na própria planilha. Nada é gravado aqui.
 */
export function planejarImportacao(
  linhas: LinhaLida[],
  biblioteca: MusicaDaBiblioteca[],
): PlanoImportacao {
  const interpretadas = linhas.map(interpretarLinha);
  const grupos: Grupo[] = [];
  const porChave = new Map<string, Grupo>();
  const semTitulo: LinhaInterpretada[] = [];

  for (const linha of interpretadas) {
    if (!linha.titulo) {
      semTitulo.push(linha);
      continue;
    }
    const chave = `${chaveTexto(linha.titulo)}|${chaveTexto(linha.artista)}`;
    let grupo = porChave.get(chave);
    if (!grupo) {
      grupo = {
        indice: grupos.length,
        titulo: linha.titulo,
        artista: linha.artista,
        formato:
          linha.formatoInformado ??
          (linha.partes.length ? FormatoMusica.medley : FormatoMusica.musica),
        linhas: [],
        partes: [],
        referencias: [],
      };
      porChave.set(chave, grupo);
      grupos.push(grupo);
    }
    grupo.linhas.push(linha);
  }

  const bibliotecaPorChave = new Map<string, MusicaDaBiblioteca>();
  for (const musica of biblioteca) {
    bibliotecaPorChave.set(
      `${chaveTexto(musica.titulo)}|${chaveTexto(musica.artista)}`,
      musica,
    );
  }

  for (const grupo of grupos) {
    const existente = bibliotecaPorChave.get(
      `${chaveTexto(grupo.titulo)}|${chaveTexto(grupo.artista)}`,
    );
    if (existente) grupo.duplicadaDe = existente.id;

    const nomes = new Set<string>();
    for (const linha of grupo.linhas) {
      if (linha.formatoInformado && linha.formatoInformado !== grupo.formato) {
        linha.erros.push(
          'Todas as linhas da mesma música precisam ter o mesmo formato.',
        );
      }
      const nome = chaveTexto(linha.versao.nome);
      if (nomes.has(nome))
        linha.erros.push(
          `A versão "${linha.versao.nome}" está repetida para esta música.`,
        );
      nomes.add(nome);

      if (grupo.formato === FormatoMusica.musica && linha.partes.length) {
        linha.erros.push(
          'Só medley tem "Partes do medley": mude o formato para "medley" ou apague as partes.',
        );
      }
      if (grupo.formato === FormatoMusica.medley && linha.partes.length) {
        if (!grupo.partes.length) grupo.partes = linha.partes;
        else if (
          linha.partes.map(chaveTexto).join(';') !==
          grupo.partes.map(chaveTexto).join(';')
        ) {
          linha.erros.push(
            'As partes do medley devem ser iguais em todas as versões (ou ficar vazias).',
          );
        }
      }
    }
    if (
      grupo.formato === FormatoMusica.medley &&
      grupo.partes.length < MIN_PARTES_MEDLEY
    ) {
      grupo.erroGeral = `Um medley precisa de pelo menos ${MIN_PARTES_MEDLEY} músicas em "Partes do medley".`;
    }
  }

  const valido = (grupo: Grupo) =>
    !grupo.duplicadaDe &&
    !grupo.erroGeral &&
    grupo.linhas.some((linha) => !linha.erros.length);
  resolverPartes(grupos, biblioteca, valido);

  const resultados: ResultadoLinha[] = semTitulo.map((linha) => ({
    linha: linha.numero,
    status: 'erro' as const,
    titulo: '',
    artista: linha.artista,
    versao: linha.versao.nome,
    formato: linha.formatoInformado ?? FormatoMusica.musica,
    mensagem: linha.erros.join(' '),
  }));
  const musicas: MusicaPlanejada[] = [];

  for (const grupo of grupos) {
    for (const linha of grupo.linhas) {
      const base = {
        linha: linha.numero,
        titulo: grupo.titulo,
        artista: grupo.artista,
        versao: linha.versao.nome,
        formato: grupo.formato,
      };
      if (grupo.duplicadaDe) {
        resultados.push({
          ...base,
          status: 'duplicada',
          musicaId: grupo.duplicadaDe,
          mensagem: 'Já está na biblioteca; a linha será pulada.',
        });
      } else if (grupo.erroGeral || linha.erros.length) {
        resultados.push({
          ...base,
          status: 'erro',
          mensagem: [grupo.erroGeral, ...linha.erros].filter(Boolean).join(' '),
        });
      } else {
        resultados.push({ ...base, status: 'ok' });
      }
    }
    if (!valido(grupo)) continue;
    const linhasOk = grupo.linhas.filter((linha) => !linha.erros.length);
    musicas.push({
      grupo: grupo.indice,
      titulo: grupo.titulo,
      artista: grupo.artista,
      formato: grupo.formato,
      observacoes: linhasOk[0].observacoes,
      versoes: linhasOk.map((linha) => linha.versao),
      partes: grupo.referencias,
      linhas: linhasOk.map((linha) => linha.numero),
    });
  }

  resultados.sort((a, b) => a.linha - b.linha);
  return { resultados, musicas };
}

/** Cada título vira uma música da biblioteca ou da planilha; ambíguo/inexistente vira erro no medley. */
function resolverPartes(
  grupos: Grupo[],
  biblioteca: MusicaDaBiblioteca[],
  valido: (grupo: Grupo) => boolean,
) {
  type Candidata = {
    titulo: string;
    artista: string;
    ref: ReferenciaParte;
    grupo?: Grupo;
  };
  const candidatas: Candidata[] = [
    ...biblioteca
      .filter((musica) => musica.formato === FormatoMusica.musica)
      .map((musica) => ({
        titulo: musica.titulo,
        artista: musica.artista,
        ref: { biblioteca: musica.id },
      })),
    ...grupos
      .filter(
        (grupo) => grupo.formato === FormatoMusica.musica && !grupo.duplicadaDe,
      )
      .map((grupo) => ({
        titulo: grupo.titulo,
        artista: grupo.artista,
        ref: { planilha: grupo.indice },
        grupo,
      })),
  ];

  const procurar = (texto: string): Candidata[] => {
    const chave = chaveTexto(texto);
    const exatas = candidatas.filter((c) => chaveTexto(c.titulo) === chave);
    if (exatas.length === 1) return exatas;
    const separador = texto.lastIndexOf(' - ');
    if (separador > 0) {
      const titulo = chaveTexto(texto.slice(0, separador));
      const artista = chaveTexto(texto.slice(separador + 3));
      const comArtista = candidatas.filter(
        (c) =>
          chaveTexto(c.titulo) === titulo && chaveTexto(c.artista) === artista,
      );
      if (comArtista.length) return comArtista;
    }
    // Quem cadastra a música na mesma planilha está falando dela.
    const daPlanilha = exatas.filter((c) => c.grupo);
    return daPlanilha.length === 1 ? daPlanilha : exatas;
  };

  for (const grupo of grupos) {
    if (
      grupo.formato !== FormatoMusica.medley ||
      grupo.duplicadaDe ||
      grupo.erroGeral
    )
      continue;
    const erros: string[] = [];
    for (const parte of grupo.partes) {
      const encontradas = procurar(parte);
      if (!encontradas.length) {
        erros.push(`"${parte}" não está na biblioteca nem na planilha.`);
      } else if (encontradas.length > 1) {
        erros.push(
          `"${parte}" é ambíguo (${encontradas.length} músicas com esse título): escreva "Título - Artista".`,
        );
      } else if (encontradas[0].grupo && !valido(encontradas[0].grupo)) {
        erros.push(`"${parte}" tem erro na planilha e não será importada.`);
      } else {
        grupo.referencias.push(encontradas[0].ref);
      }
    }
    if (erros.length) grupo.erroGeral = [...new Set(erros)].join(' ');
  }
}
