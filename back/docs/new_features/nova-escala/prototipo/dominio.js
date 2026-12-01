'use strict';
/* Utilitários, estado e regras de negócio do protótipo. */

// ── Utilitários ────────────────────────────────────────────────────
const $ = id => document.getElementById(id);
const clone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mi = (nome, cls = '') => `<span class="material-icons-outlined ${cls}" aria-hidden="true">${nome}</span>`;
const iconeLinha = nome => `<span class="row-ic">${mi(nome)}</span>`;
const membro = id => MEMBROS.find(m => m.id === id);
const musica = id => MUSICAS.find(m => m.id === id);
const culto = id => CULTOS.find(c => c.id === id);
const primeiroNome = nome => nome.split(' ')[0];
const iniciais = nome => nome.split(' ').slice(0, 2).map(p => p[0]).join('').toUpperCase();
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const CORES_AVATAR = ['#6941C6', '#067647', '#C11574', '#175CD3', '#B54708', '#B42318', '#0E7090', '#4E5BA6', '#80624E', '#027A48', '#C4320A', '#5925DC', '#3E4784'];
const avatar = (m, t = 36) =>
  `<span class="avatar" style="--c:${CORES_AVATAR[m.id % CORES_AVATAR.length]};width:${t}px;height:${t}px;font-size:${Math.round(t * 0.36)}px">${iniciais(m.nome)}</span>`;
const toggle = (ligado, acao) =>
  `<button class="switch ${ligado ? 'on' : ''}" role="switch" aria-checked="${ligado}" data-a="${acao}"><span></span></button>`;

// ── Datas ──────────────────────────────────────────────────────────
const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const DIAS_LONGOS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const p2 = n => String(n).padStart(2, '0');
const paraData = iso => { const [a, m, d] = iso.split('-').map(Number); return new Date(a, m - 1, d); };
const paraIso = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const fmtCurta = iso => { const d = paraData(iso); return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}`; };
const fmtChip = iso => `${DIAS[paraData(iso).getDay()]} ${fmtCurta(iso)}`;
const fmtLonga = iso => { const d = paraData(iso); return `${DIAS_LONGOS[d.getDay()]}, ${p2(d.getDate())} ${MESES[d.getMonth()]} ${d.getFullYear()}`; };
const diasAte = iso => Math.round((paraData(iso) - paraData(HOJE)) / 86400000);
function proximasDatas(c, quantidade = 3) {
  const datas = [];
  const base = paraData(HOJE);
  for (let i = 0; i < 60 && datas.length < quantidade; i++) {
    const d = new Date(base);
    d.setDate(base.getDate() + i);
    if (c.dias.includes(d.getDay())) datas.push(paraIso(d));
  }
  return datas;
}

// ── Estado ─────────────────────────────────────────────────────────
function rascunhoVazio() {
  return {
    cultoId: null, data: null, horario: '', horarioFim: '', nome: '', local: '', aviso: '',
    paleta: [], pedirConfirmacao: true, musicas: [], modo: 'mesma', equipe: [], porMusica: {},
    origem: 'zero', copiadaDe: '', motivos: { musicas: {}, equipe: {} },
  };
}
function estadoInicial() {
  return {
    tela: 'repertorios', etapa: 0, sheet: null, dialog: null, toast: null, tema: 'light',
    w: rascunhoVazio(), maisOpcoes: false, paletaAberta: null,
    buscaMusica: '', abaMusicas: 'sugestoes', filtroFuncao: 'Todos',
    copiar: { id: 101, equipe: true, musicas: false, paleta: true, detalhes: true },
    musico: { presenca: 'pendente', motivo: '', obs: '', conhece: {} },
    conf: [
      { u: 1, f: 'Vocal', presenca: 'confirmado', conhece: '5/5' },
      { u: 2, f: 'Vocal', presenca: 'confirmado', conhece: '4/5' },
      { u: 5, f: 'Violão', presenca: 'pendente', conhece: '0/5' },
      { u: 7, f: 'Teclado', presenca: 'confirmado', conhece: '5/5' },
      { u: 9, f: 'Baixo', presenca: 'confirmado', conhece: '3/5' },
      { u: 11, f: 'Bateria', presenca: 'recusado', conhece: '0/5', motivo: 'Trabalho · plantão no domingo' },
    ],
    indisp: [{ de: '2026-12-24', ate: '2026-12-27', motivo: 'Viagem de Natal' }],
    novaIndisp: { de: '2027-01-10', ate: '2027-01-17', motivo: 'Férias' },
    gerar: {
      cultoId: 1, data: '2026-12-06', estrategiaEquipe: 'equilibrada', estrategiaMusicas: 'rodizio',
      vagas: { Vocal: 2, 'Violão': 1, Teclado: 1, Guitarra: 0, Baixo: 1, Bateria: 1 },
      momentos: { Abertura: 1, 'Adorações': 3, 'Ofertório': 0, Solo: 0, Apelo: 1 },
      evitarSemanas: 3, periodo: 3, padrao: false, abertos: { equipe: true, musicas: false }, penalizar: null,
    },
  };
}
let S = estadoInicial();

// ── Disponibilidade e equipe ───────────────────────────────────────
function statusMembro(m, data) {
  if (data && m.indisp && data >= m.indisp.de && data <= m.indisp.ate) {
    return { tipo: 'indisp', texto: `Indisponível · ${m.indisp.motivo} (${fmtCurta(m.indisp.de)}–${fmtCurta(m.indisp.ate)})` };
  }
  if (data && m.conflito && m.conflito.data === data) return { tipo: 'conflito', texto: m.conflito.texto };
  return { tipo: 'ok', texto: '' };
}
function equipeUniao(w) {
  if (w.modo === 'mesma') return w.equipe;
  const vistos = new Map();
  w.musicas.forEach(ms => (w.porMusica[ms.id] || []).forEach(e => { if (!vistos.has(e.u)) vistos.set(e.u, e); }));
  return [...vistos.values()];
}
const equipeDaMusica = (w, id) => (w.modo === 'mesma' ? w.equipe : w.porMusica[id] || []);
const chaveEquipe = lista => lista.map(e => `${e.u}:${e.f}`).sort().join('|');
const mesmaEquipe = (a, b) => chaveEquipe(a) === chaveEquipe(b);
// Tocar na pessoa no mesmo grupo remove; em outro grupo, troca o instrumento.
function alternar(lista, u, f) {
  const i = lista.findIndex(e => e.u === u);
  if (i >= 0 && lista[i].f === f) return lista.filter((_, j) => j !== i);
  if (i >= 0) return lista.map((e, j) => (j === i ? { u, f } : e));
  return [...lista, { u, f }];
}
function musicasComEquipeDiferente(w) {
  if (w.modo === 'mesma' || !w.musicas.length) return 0;
  const chaves = w.musicas.map(ms => chaveEquipe(w.porMusica[ms.id] || []));
  const freq = {};
  chaves.forEach(k => { freq[k] = (freq[k] || 0) + 1; });
  return chaves.length - Math.max(...Object.values(freq));
}

// ── Músicas, blocos e paleta ───────────────────────────────────────
// Blocos implícitos: músicas seguidas com o mesmo momento formam um bloco.
function blocos(w) {
  const lista = [];
  w.musicas.forEach(ms => {
    const ultimo = lista[lista.length - 1];
    if (ultimo && ultimo.nome === ms.momento) ultimo.musicas.push(ms);
    else lista.push({ nome: ms.momento, musicas: [ms] });
  });
  return lista;
}
function momentoSugerido(m, w) {
  const tipo = m.tipos.find(t => MOMENTOS.includes(t));
  if (tipo) return tipo;
  return w.musicas.length ? w.musicas[w.musicas.length - 1].momento : 'Adorações';
}
const detalhesOk = w => !!(w.cultoId && w.data);
const nomeCor = c => NOME_COR[c] || c;
const resumoPaleta = p => p.map(v => `${v.descricao || 'Sem nome'}: ${v.cores.length ? v.cores.map(nomeCor).join(', ') : 'sem cor'}`).join(' · ');
function pontosPaleta(p) {
  const cores = p.flatMap(v => v.cores).slice(0, 5);
  return cores.length ? `<span class="pontos">${cores.map(c => `<i style="background:${c}"></i>`).join('')}</span>` : '';
}
function badgeUso(m) {
  if (m.semanas === null) return '<span class="badge info">nunca tocada</span>';
  if (m.semanas <= 2) return `<span class="badge warn">tocada há ${plural(m.semanas, 'semana', 'semanas')}</span>`;
  return `<span class="badge neutro">há ${m.semanas} semanas</span>`;
}

// ── Revisão: checklist automático ──────────────────────────────────
function alertas(w) {
  const lista = [];
  if (w.data && w.data < HOJE) lista.push({ tipo: 'warn', texto: 'A data escolhida já passou.', etapa: 0 });
  if (ESCALAS_EXISTENTES.some(e => e.cultoId === w.cultoId && e.data === w.data)) {
    lista.push({ tipo: 'warn', texto: 'Já existe uma escala deste culto nesta data.', etapa: 0 });
  }
  if (!w.musicas.length) lista.push({ tipo: 'danger', texto: 'Nenhuma música adicionada.', etapa: 1 });
  w.musicas.forEach(ms => {
    const m = musica(ms.id);
    if (m.semanas !== null && m.semanas <= 2) {
      lista.push({ tipo: 'warn', texto: `“${m.titulo}” foi tocada há ${plural(m.semanas, 'semana', 'semanas')}.`, etapa: 1 });
    }
  });
  const uniao = equipeUniao(w);
  if (!uniao.length) lista.push({ tipo: 'warn', texto: 'Ninguém escalado ainda.', etapa: 2 });
  uniao.forEach(e => {
    const m = membro(e.u);
    const st = statusMembro(m, w.data);
    if (st.tipo === 'indisp') lista.push({ tipo: 'danger', texto: `${m.nome}: ${st.texto}.`, etapa: 2 });
    if (st.tipo === 'conflito') lista.push({ tipo: 'warn', texto: `${m.nome}: ${st.texto}.`, etapa: 2 });
  });
  if (w.modo === 'por_musica') {
    w.musicas.forEach(ms => {
      if (!(w.porMusica[ms.id] || []).length) lista.push({ tipo: 'danger', texto: `“${musica(ms.id).titulo}” está sem equipe.`, etapa: 2 });
    });
  }
  return lista;
}

// ── Payload: mesmo formato do CreateRepertorioDto atual ─────────────
function toDto(w) {
  const c = culto(w.cultoId);
  return {
    nome: w.nome || (c ? c.nome : ''),
    dataCulto: w.data,
    horario: w.horario || undefined,
    horarioFim: w.horarioFim || undefined,
    tipoCulto: c ? c.nome : undefined,
    localCulto: w.local || undefined,
    aviso: w.aviso || undefined,
    igrejaId: 1,
    pedirConfirmacao: w.pedirConfirmacao,
    paletaCores: w.paleta.length ? w.paleta : undefined,
    blocos: blocos(w).map(b => ({
      nome: b.nome,
      musicas: b.musicas.map(ms => {
        const eq = equipeDaMusica(w, ms.id);
        return {
          musicaId: ms.id,
          tomOverride: ms.tom && ms.tom !== musica(ms.id).tom ? ms.tom : undefined,
          cantores: eq.filter(e => e.f === 'Vocal').map(e => e.u),
          musicos: eq.filter(e => e.f !== 'Vocal').map(e => ({ usuarioId: e.u, instrumento: e.f })),
        };
      }),
    })),
  };
}

// ── Fase 2: geração automática (pontuação explicável) ──────────────
function pontuarMusica(m, g) {
  const semanas = m.semanas === null ? 0 : m.semanas;
  const base = { rodizio: semanas, populares: m.vezes * 3, equilibrio: semanas * 0.5 + m.vezes * 1.5 }[g.estrategiaMusicas];
  return base + m.conhece * 4;
}
function pontuarMembro(m, g, equipeBase) {
  if (g.estrategiaEquipe === 'rodizio') return m.ultima * 3 - m.vezes * 0.2;
  if (g.estrategiaEquipe === 'manter') return (equipeBase.has(m.id) ? 100 : 0) + (MEDIA_VEZES - m.vezes);
  return (MEDIA_VEZES - m.vezes) * 2 + m.ultima;
}
// "Gerar outra sugestão" penaliza o que veio na sugestão anterior.
const PENALIDADE_REPETIDA = 6;
const penalidade = (lista, id) => (lista && lista.includes(id) ? PENALIDADE_REPETIDA : 0);
function motivosMusica(m, g) {
  const motivos = [m.semanas === null ? 'Ainda não tocada nesta igreja' : `Não tocada há ${plural(m.semanas, 'semana', 'semanas')}`];
  motivos.push(`${Math.round(m.conhece * 100)}% da equipe marcou "conheço"`);
  if (g.estrategiaMusicas !== 'rodizio') motivos.push(`${plural(m.vezes, 'vez', 'vezes')} em ${plural(g.periodo, 'mês', 'meses')}`);
  return motivos;
}
function motivosMembro(m, g) {
  return [
    `${plural(m.vezes, 'escala', 'escalas')} em ${plural(g.periodo, 'mês', 'meses')} (média ${MEDIA_VEZES.toFixed(1).replace('.', ',')})`,
    `Última vez há ${plural(m.ultima, 'semana', 'semanas')}`,
  ];
}
function equipeBaseDoCulto(cultoId) {
  const anterior = ANTERIORES.find(a => a.cultoId === cultoId);
  return new Set((anterior ? anterior.equipe : []).map(e => e.u));
}
function gerarEscala() {
  const g = S.gerar;
  const c = culto(g.cultoId);
  const w = rascunhoVazio();
  Object.assign(w, { cultoId: c.id, data: g.data, horario: c.horario, horarioFim: c.horarioFim, origem: 'auto' });

  const usadas = new Set();
  const anterior = g.penalizar || { musicas: [], membros: [] };
  ['Abertura', 'Adorações', 'Ofertório', 'Solo', 'Apelo'].forEach(momento => {
    MUSICAS
      .filter(m => m.tipos.includes(momento) && !usadas.has(m.id) && m.semanas !== null && m.semanas >= g.evitarSemanas)
      .map(m => ({ m, nota: pontuarMusica(m, g) - penalidade(anterior.musicas, m.id) }))
      .sort((a, b) => b.nota - a.nota)
      .slice(0, g.momentos[momento] || 0)
      .forEach(({ m }) => {
        usadas.add(m.id);
        w.musicas.push({ id: m.id, momento, tom: m.tom });
        w.motivos.musicas[m.id] = motivosMusica(m, g);
      });
  });

  const base = equipeBaseDoCulto(c.id);
  FUNCOES.forEach(f => {
    const vagas = g.vagas[f] || 0;
    const candidatos = MEMBROS
      .filter(m => m.funcoes.includes(f) && !w.equipe.some(e => e.u === m.id) && statusMembro(m, g.data).tipo === 'ok')
      .map(m => ({ m, nota: pontuarMembro(m, g, base) - penalidade(anterior.membros, m.id) }))
      .sort((a, b) => b.nota - a.nota);
    candidatos.slice(0, vagas).forEach(({ m }) => {
      w.equipe.push({ u: m.id, f });
      const unica = candidatos.length <= vagas ? [`Única opção disponível para ${f.toLowerCase()} nesta data`] : [];
      w.motivos.equipe[m.id] = [...unica, ...motivosMembro(m, g)];
    });
  });
  return w;
}

// ── Dados de exemplo ao pular direto para uma etapa ─────────────────
function amostra(nivel) {
  const w = S.w;
  if (!w.cultoId) Object.assign(w, { cultoId: 1, horario: CULTOS[0].horario, horarioFim: CULTOS[0].horarioFim });
  if (!w.data) w.data = '2026-12-06';
  if (nivel >= 1 && !w.musicas.length) {
    [[1, 'Abertura'], [3, 'Adorações'], [4, 'Adorações'], [5, 'Adorações'], [10, 'Solo'], [11, 'Apelo']]
      .forEach(([id, momento]) => w.musicas.push({ id, momento, tom: musica(id).tom }));
  }
  if (nivel >= 2) {
    if (!equipeUniao(w).length) {
      w.equipe = clone(EQUIPE_BASE);
      if (w.modo === 'por_musica') w.musicas.forEach(ms => { w.porMusica[ms.id] = clone(w.equipe); });
    }
    if (!w.paleta.length) w.paleta = clone(PALETAS[0].itens);
    if (!w.aviso) w.aviso = 'Ensaio no sábado (05/12) às 16h.';
  }
}
// No modo "por música", o solo fica só com voz e teclado para ilustrar a exceção.
function exemploPorMusica() {
  const w = S.w;
  const solo = w.musicas.find(ms => ms.momento === 'Solo');
  if (solo && mesmaEquipe(w.porMusica[solo.id] || [], w.equipe)) {
    w.porMusica[solo.id] = [{ u: 2, f: 'Vocal' }, { u: 7, f: 'Teclado' }];
  }
}
