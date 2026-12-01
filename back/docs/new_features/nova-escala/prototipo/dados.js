'use strict';
/* Dados fictícios do protótipo. "Hoje" é segunda-feira, 30/11/2026. */

const HOJE = '2026-11-30';
const IGREJA = 'Igreja Batista Central';
const MINISTRO = 'Davi Martins';
const PASTOR = 'Pr. Ricardo';
const SONOPLASTAS = ['Bruno Silva'];

// TipoCulto. "dias" representa o novo campo opcional diasSemana (0 = domingo).
const CULTOS = [
  { id: 1, nome: 'Culto de Domingo — Noite', horario: '18:00', horarioFim: '20:00', dias: [0] },
  { id: 2, nome: 'Culto da Manhã', horario: '10:00', horarioFim: '11:30', dias: [0] },
  { id: 3, nome: 'Culto de Oração', horario: '19:30', horarioFim: '21:00', dias: [3] },
  { id: 4, nome: 'Culto Jovem', horario: '19:30', horarioFim: '21:30', dias: [6] },
];
const ESCALAS_EXISTENTES = [{ cultoId: 2, data: '2026-12-06', status: 'aguardando aprovação' }];

// Momentos = nomes de bloco já usados em BLOCOS_PREDEFINIDOS (cadastro-repertorio).
const MOMENTOS = ['Abertura', 'Adorações', 'Ofertório', 'Solo', 'Apelo', 'Pós Ceia', 'Encerramento'];
// "Vocal" é gravado como instrumento "Cantor", como já acontece hoje.
const FUNCOES = ['Vocal', 'Violão', 'Teclado', 'Guitarra', 'Baixo', 'Bateria'];
const ICONE_FUNCAO = { Vocal: 'mic', 'Violão': 'music_note', Teclado: 'piano', Guitarra: 'bolt', Baixo: 'graphic_eq', Bateria: 'album' };

// vezes = escalas nos últimos 3 meses; ultima = semanas desde a última escala.
const MEMBROS = [
  { id: 1, nome: 'Ana Beatriz Lopes', funcoes: ['Vocal'], vezes: 9, ultima: 1 },
  { id: 2, nome: 'Larissa Mendes', funcoes: ['Vocal'], vezes: 4, ultima: 2 },
  { id: 3, nome: 'Camila Rocha', funcoes: ['Vocal', 'Teclado'], vezes: 3, ultima: 3 },
  { id: 4, nome: 'Juliana Prado', funcoes: ['Vocal'], vezes: 6, ultima: 1, conflito: { data: '2026-12-06', texto: 'Já escalada no Culto da Manhã (10:00)' } },
  { id: 5, nome: 'Pedro Henrique', funcoes: ['Violão', 'Guitarra'], vezes: 10, ultima: 1 },
  { id: 6, nome: 'Gabriel Costa', funcoes: ['Violão'], vezes: 3, ultima: 4 },
  { id: 7, nome: 'João Vitor', funcoes: ['Teclado'], vezes: 8, ultima: 1 },
  { id: 8, nome: 'Rafael Souza', funcoes: ['Guitarra'], vezes: 2, ultima: 5 },
  { id: 9, nome: 'Lucas Almeida', funcoes: ['Baixo'], vezes: 7, ultima: 1 },
  { id: 10, nome: 'Felipe Nunes', funcoes: ['Baixo'], vezes: 4, ultima: 3 },
  { id: 11, nome: 'Marcos Paulo', funcoes: ['Bateria'], vezes: 6, ultima: 1 },
  { id: 12, nome: 'Thiago Lima', funcoes: ['Bateria'], vezes: 5, ultima: 2, indisp: { de: '2026-12-04', ate: '2026-12-08', motivo: 'Viagem' } },
  { id: 13, nome: 'Daniel Ferreira', funcoes: ['Bateria'], vezes: 2, ultima: 3 },
];
const MEDIA_VEZES = MEMBROS.reduce((soma, m) => soma + m.vezes, 0) / MEMBROS.length;

// semanas = semanas desde a última vez tocada (null = nunca); conhece = fração que marcou "conheço".
const MUSICAS = [
  { id: 1, titulo: 'Grande é o Senhor', artista: 'Adhemar de Campos', tom: 'A', tipos: ['Abertura'], semanas: 6, vezes: 3, conhece: 0.95 },
  { id: 2, titulo: 'Galileu', artista: 'Fernandinho', tom: 'B', tipos: ['Abertura'], semanas: 1, vezes: 5, conhece: 0.85 },
  { id: 3, titulo: 'Bondade de Deus', artista: 'Isaias Saad', tom: 'G', tipos: ['Adorações'], semanas: 3, vezes: 6, conhece: 0.95 },
  { id: 4, titulo: 'Ousado Amor', artista: 'Isaias Saad', tom: 'C', tipos: ['Adorações'], semanas: 1, vezes: 5, conhece: 0.9 },
  { id: 5, titulo: 'Lugar Secreto', artista: 'Gabriela Rocha', tom: 'D', tipos: ['Adorações'], semanas: 9, vezes: 2, conhece: 0.85 },
  { id: 6, titulo: 'Em Teus Braços', artista: 'Laura Souguellis', tom: 'D', tipos: ['Adorações'], semanas: 1, vezes: 3, conhece: 0.7 },
  { id: 7, titulo: 'Me Atraiu', artista: 'Gabriela Rocha', tom: 'E', tipos: ['Adorações'], semanas: 12, vezes: 1, conhece: 0.55 },
  { id: 8, titulo: "Aquieta Minh'alma", artista: 'Ministério Zoe', tom: 'E', tipos: ['Adorações', 'Apelo'], semanas: 12, vezes: 1, conhece: 0.6 },
  { id: 9, titulo: 'Deus de Promessas', artista: 'Davi Sacer', tom: 'F', tipos: ['Ofertório'], semanas: 1, vezes: 2, conhece: 0.8 },
  { id: 10, titulo: 'Raridade', artista: 'Anderson Freire', tom: 'C', tipos: ['Solo'], semanas: 15, vezes: 1, conhece: 0.5 },
  { id: 11, titulo: 'Tua Graça Me Basta', artista: 'Toque no Altar', tom: 'G', tipos: ['Apelo'], semanas: 10, vezes: 2, conhece: 0.8 },
  { id: 12, titulo: 'A Ele a Glória', artista: 'Diante do Trono', tom: 'D', tipos: ['Abertura', 'Encerramento'], semanas: 8, vezes: 2, conhece: 0.75 },
  { id: 13, titulo: 'Atos 2', artista: 'Gabriela Rocha', tom: 'A', tipos: ['Abertura'], semanas: 1, vezes: 1, conhece: 0.4 },
  { id: 14, titulo: 'Ninguém Explica Deus', artista: 'Preto no Branco', tom: 'G', tipos: ['Adorações'], semanas: null, vezes: 0, conhece: 0.3 },
  { id: 15, titulo: 'Deus Cuida de Mim', artista: 'Kleber Lucas', tom: 'D', tipos: ['Ofertório'], semanas: 5, vezes: 2, conhece: 0.9 },
  { id: 16, titulo: 'Aclame ao Senhor', artista: 'Diante do Trono', tom: 'G', tipos: ['Abertura'], semanas: 4, vezes: 3, conhece: 0.9 },
  { id: 17, titulo: 'Sonda-me, Usa-me', artista: 'Aline Barros', tom: 'F', tipos: ['Solo'], semanas: 20, vezes: 1, conhece: 0.6 },
  { id: 18, titulo: 'Ressuscita-me', artista: 'Aline Barros', tom: 'A', tipos: ['Apelo', 'Solo'], semanas: 7, vezes: 2, conhece: 0.7 },
];

const SWATCHES = [
  ['#FFFFFF', 'branco'], ['#F5F0E1', 'off-white'], ['#D7CCC8', 'bege'], ['#9E9E9E', 'cinza'], ['#000000', 'preto'],
  ['#1E3A8A', 'azul-marinho'], ['#2196F3', 'azul'], ['#90CAF9', 'azul-claro'], ['#00897B', 'verde-água'], ['#2E7D32', 'verde'],
  ['#C9A227', 'dourado'], ['#F9A825', 'amarelo'], ['#FF7043', 'laranja'], ['#B71C1C', 'vinho'], ['#D81B60', 'rosa'],
  ['#F48FB1', 'rosa-claro'], ['#7B1FA2', 'roxo'], ['#4E342E', 'marrom'], ['#8D6E63', 'caramelo'], ['#A5D6A7', 'verde-claro'],
];
const NOME_COR = Object.fromEntries(SWATCHES);
const PALETAS = [
  { nome: 'Domingo 29/11', itens: [{ descricao: 'Camisa', cores: ['#2196F3', '#D81B60'] }, { descricao: 'Calça', cores: ['#4E342E'] }] },
  { nome: 'Santa Ceia', itens: [{ descricao: 'Roupa', cores: ['#FFFFFF'] }, { descricao: 'Detalhes', cores: ['#C9A227'] }] },
];

const EQUIPE_BASE = [
  { u: 1, f: 'Vocal' }, { u: 2, f: 'Vocal' }, { u: 5, f: 'Violão' },
  { u: 7, f: 'Teclado' }, { u: 9, f: 'Baixo' }, { u: 11, f: 'Bateria' },
];
const ANTERIORES = [
  { id: 101, cultoId: 1, data: '2026-11-29', modo: 'mesma', musicas: [2, 4, 6, 9], equipe: EQUIPE_BASE, paleta: 0, aviso: 'Ensaio no sábado às 16h.' },
  {
    id: 102, cultoId: 1, data: '2026-11-22', modo: 'por_musica', musicas: [16, 3, 5, 10, 11],
    equipe: [{ u: 1, f: 'Vocal' }, { u: 3, f: 'Vocal' }, { u: 6, f: 'Violão' }, { u: 7, f: 'Teclado' }, { u: 10, f: 'Baixo' }, { u: 12, f: 'Bateria' }, { u: 8, f: 'Guitarra' }],
    excecoes: { 10: [{ u: 3, f: 'Vocal' }, { u: 7, f: 'Teclado' }] }, paleta: null, aviso: '',
  },
  { id: 103, cultoId: 4, data: '2026-11-28', modo: 'mesma', musicas: [13, 2, 4], equipe: [{ u: 4, f: 'Vocal' }, { u: 5, f: 'Guitarra' }, { u: 3, f: 'Teclado' }, { u: 10, f: 'Baixo' }, { u: 13, f: 'Bateria' }], paleta: null, aviso: '' },
];

// Escala usada nas telas do músico e do painel de presença.
const EXEMPLO = { cultoId: 1, data: '2026-12-06', musicas: [1, 3, 5, 8, 11], paleta: PALETAS[0].itens, aviso: 'Ensaio no sábado (05/12) às 16h.' };

const NAV = [
  {
    grupo: 'Criar escala (ministro)', fase: '1.1', itens: [
      ['repertorios', 'list_alt', 'Repertórios'],
      ['comecar', 'add_circle', 'Nova escala: como começar'],
      ['detalhes', 'info', '1 · Detalhes'],
      ['paleta', 'checkroom', '1 · Paleta de cores'],
      ['musicas', 'music_note', '2 · Músicas'],
      ['equipe', 'groups', '3 · Equipe (mesma em todas)'],
      ['equipe-por-musica', 'queue_music', '3 · Equipe por música'],
      ['revisao', 'fact_check', '4 · Revisão e envio'],
      ['enviado', 'task_alt', 'Enviada para aprovação'],
    ],
  },
  {
    grupo: 'Confirmação de presença', fase: '1.2 · 1.3', itens: [
      ['musico', 'event_available', 'Músico: confirmar presença'],
      ['confirmacoes', 'how_to_reg', 'Ministro: painel de presença'],
      ['indisponibilidades', 'event_busy', 'Músico: indisponibilidades'],
    ],
  },
  {
    grupo: 'Geração automática', fase: '2.1', itens: [
      ['gerar', 'auto_awesome', 'Gerar escala automática'],
      ['gerada', 'rule', 'Revisar escala gerada'],
    ],
  },
];

const NOTAS = {
  repertorios: {
    fase: '1.1', titulo: 'Ponto de entrada',
    porque: [
      'O botão "Novo repertório" vira <b>Nova escala</b> e pergunta como começar.',
      '<b>Copiar uma escala anterior</b> cobre o caso mais comum: a mesma banda por várias semanas. Equipe, paleta e horários vêm prontos.',
      '<b>Gerar automaticamente</b> aparece com selo "Fase 2" (ou fica oculto) até ser lançado.',
    ],
    tecnico: [
      'Copiar usa o <code>GET /api/repertorios/:id</code> que já existe; o front monta o rascunho.',
      'O rascunho fica salvo no aparelho (localStorage): se o app fechar, o ministro continua de onde parou.',
    ],
  },
  detalhes: {
    fase: '1.1', titulo: 'Etapa 1 · Detalhes',
    porque: [
      'Só <b>2 escolhas obrigatórias</b>: culto e data. Escolher o culto já sugere a próxima data.',
      'O culto preenche nome e horários (Tipo de culto). O <b>nome deixa de ser obrigatório</b> e vai para "Mais opções".',
      'O campo Igreja some quando o usuário tem só uma.',
      '<b>Paleta de cores</b> e <b>pedir confirmação de presença</b> entram aqui, como no app de referência.',
      'Sem "Publicar escala": publicar continua sendo a aprovação do pastor.',
    ],
    tecnico: [
      'As datas sugeridas usam o novo campo opcional <code>TipoCulto.diasSemana</code>. Sem ele, sugerimos os próximos 7 dias.',
      'Novas colunas em <code>repertorios</code>: <code>paleta_cores</code> (JSON) e <code>pedir_confirmacao</code> (boolean).',
      'Aviso de escala duplicada (mesmo culto e data).',
    ],
  },
  paleta: {
    fase: '1.1', titulo: 'Paleta de cores',
    porque: [
      'Mesmo modelo do app de referência: <b>vestimentas</b> (camisa, calça…) com uma ou mais cores.',
      'Atalhos reaproveitam a paleta da última escala do culto ou paletas recorrentes (ex.: Santa Ceia).',
      'A paleta aparece para o músico na escala e pode entrar na imagem de compartilhamento.',
    ],
    tecnico: ['<code>paleta_cores</code> (JSON): <code>[{ descricao, cores: ["#RRGGBB"] }]</code>, validado no DTO.'],
  },
  musicas: {
    fase: '1.1', titulo: 'Etapa 2 · Músicas',
    porque: [
      '<b>Sem criar blocos antes</b>: cada música recebe um "momento" sugerido pelo tipo dela (Abertura, Adorações, Ofertório…).',
      'Músicas seguidas com o mesmo momento formam um bloco. O que é salvo continua com blocos, como hoje.',
      'A busca mostra <b>há quanto tempo</b> a música não é tocada e avisa repetição recente.',
      'Abas Sugestões e Recentes evitam digitar.',
    ],
    tecnico: [
      '<code>Musica.ultimoUso</code> existe no schema, mas o backend nunca o atualiza. "Há X semanas" deve vir de <code>repertorios_musicas</code> + <code>data_culto</code>.',
      'A busca de músicas passa a devolver <code>ultimaVez</code> e <code>vezesNoPeriodo</code>.',
    ],
  },
  equipe: {
    fase: '1.1', titulo: 'Etapa 3 · Equipe (mesma em todas)',
    porque: [
      'Padrão: <b>mesma equipe em todas as músicas</b>, com 1 toque por pessoa. Hoje é preciso buscar e clicar cada pessoa em cada música.',
      'Pessoas agrupadas por instrumento: tocar no grupo já define o instrumento.',
      'Avisos de disponibilidade: indisponível na data e já escalado no mesmo dia. Dá para escalar mesmo assim, com confirmação.',
      'Sonoplastia continua automática.',
    ],
    tecnico: [
      'Sem mudança no contrato: o front expande a equipe para <code>cantores</code>/<code>musicos</code> de cada música (DTO atual).',
      'Disponibilidade por data: <code>GET /api/igrejas/:id/disponibilidade?data=</code> (Fase 1.3).',
    ],
  },
  'equipe-por-musica': {
    fase: '1.1', titulo: 'Etapa 3 · Equipe por música',
    porque: [
      'Desligar o interruptor copia a equipe para cada música: o ministro <b>só mexe nas exceções</b> (ex.: solo só com voz e teclado).',
      'Atalhos por música: copiar da anterior e aplicar às próximas.',
      'O selo "= anterior" mostra onde a equipe muda.',
    ],
    tecnico: ['Ao editar, o modo é deduzido: se todas as músicas têm a mesma equipe, abre em "mesma equipe". Não precisa de coluna nova.'],
  },
  revisao: {
    fase: '1.1', titulo: 'Etapa 4 · Revisão e envio',
    porque: [
      '<b>Checklist automático</b>: indisponíveis, conflitos no dia, música repetida, música sem equipe, data passada.',
      'Botão final = <b>Enviar para aprovação</b> (fluxo do pastor que já existe).',
      'Mostra quantas pessoas vão receber o pedido de presença.',
    ],
    tecnico: [
      'Abaixo está o payload que o front enviaria. Só <code>paletaCores</code> e <code>pedirConfirmacao</code> são novos.',
      'Na edição, o <code>PUT</code> passa a ser incremental: mantém as confirmações de quem não mudou e só avisa quem foi afetado (hoje apaga e recria tudo e avisa todos).',
    ],
  },
  enviado: {
    fase: '1.1', titulo: 'Escala enviada',
    porque: ['Deixa claro o que aconteceu e quem foi avisado.', 'Atalhos para acompanhar as respostas.'],
  },
  musico: {
    fase: '1.2', titulo: 'Músico · Confirmar presença',
    porque: [
      '<b>Pedido de presença em destaque</b>, antes das músicas: 1 toque para responder.',
      'Ao recusar, o motivo é opcional (chips); ministro e pastor são avisados.',
      'O "Conheço / Não conheço" que já existe continua, por música.',
      'Dá para mudar a resposta até o culto.',
    ],
    tecnico: [
      'Novos campos em <code>escalacoes_musicos</code>: <code>status_presenca</code>, <code>motivo_recusa</code>, <code>respondido_em</code>.',
      '<code>PATCH /api/escalacoes/:repertorioId/presenca</code>, feito pelo próprio músico.',
      'O lembrete das 08h (scheduler atual) passa a cobrar a presença pendente também.',
    ],
  },
  confirmacoes: {
    fase: '1.2', titulo: 'Ministro · Painel de presença',
    porque: [
      'O painel de confirmações ganha a <b>presença</b> de cada pessoa.',
      '<b>Substituir</b> sugere quem toca o mesmo instrumento, disponíveis primeiro, e troca a pessoa em todas as músicas de uma vez.',
      '<b>Lembrar</b> reenvia o pedido para quem não respondeu.',
      'O pastor vê o resumo de presença na tela de aprovação.',
    ],
    tecnico: [
      '<code>POST /api/escalacoes/:repertorioId/substituir</code> com <code>{ deUsuarioId, paraUsuarioId }</code>.',
      'Novos tipos de notificação: <code>presenca_recusada</code> e <code>lembrete_presenca</code>.',
    ],
  },
  indisponibilidades: {
    fase: '1.3', titulo: 'Músico · Minhas indisponibilidades',
    porque: [
      'Alternativa mais leve à "Disponibilidade semanal" (doc existente): o músico <b>só informa exceções</b>, como férias, viagens e plantões.',
      'Padrão = disponível. Evita que "não informado" esconda metade da equipe.',
      'O ministro vê o aviso ao montar a equipe e a geração automática ignora essas pessoas.',
    ],
    tecnico: ['Nova tabela <code>indisponibilidades_musicos</code> (<code>usuario_id</code>, <code>data_inicio</code>, <code>data_fim</code>, <code>motivo</code>).'],
  },
  gerar: {
    fase: '2.1', titulo: 'Gerar escala automática',
    porque: [
      'Mesmos parâmetros do app de referência, mais <b>vagas por função</b> e <b>momentos</b>, pré-preenchidos com a última escala do culto.',
      'O <b>período de análise</b> define quanto histórico entra no cálculo.',
      '"Salvar como padrão" grava a configuração por igreja e tipo de culto.',
    ],
    tecnico: [
      '<code>POST /api/escalas/sugestao</code> não grava nada: devolve rascunho, motivos e alternativas.',
      'Pontuação simples e explicável no backend, sem IA externa. Nenhum dado sai do servidor.',
    ],
  },
  gerada: {
    fase: '2.1', titulo: 'Revisão da escala gerada',
    porque: [
      'Abre o <b>mesmo assistente da Fase 1</b>, com o aviso "gerada automaticamente".',
      'Cada escolha mostra o <b>motivo</b> e tem <b>Trocar</b> com as próximas melhores opções.',
      'Nada é salvo até o ministro enviar para aprovação.',
    ],
    tecnico: ['A Fase 2 reaproveita todo o assistente: a sugestão é só um rascunho pré-preenchido.'],
  },
};
NOTAS.comecar = { ...NOTAS.repertorios, titulo: 'Nova escala · como começar' };
