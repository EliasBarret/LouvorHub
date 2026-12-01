'use strict';
/* Ações, navegação, renderização e eventos do protótipo. */

let toastTimer;
function toast(mensagem) {
  S.toast = mensagem;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { S.toast = null; render(); }, 2800);
}

// Escalar alguém indisponível pede confirmação; conflito no mesmo dia só avisa.
function escalar(alvo, u, f) {
  const lista = alvo === 'equipe' ? S.w.equipe : S.w.porMusica[alvo] || [];
  const jaEscalado = lista.some(e => e.u === u && e.f === f);
  const st = statusMembro(membro(u), S.w.data);
  if (!jaEscalado && st.tipo === 'indisp') { S.dialog = { tipo: 'indisp', alvo, u, f }; return; }
  if (!jaEscalado && st.tipo === 'conflito') toast(`${primeiroNome(membro(u).nome)}: ${st.texto}.`);
  aplicarEscala(alvo, u, f);
}
function aplicarEscala(alvo, u, f) {
  if (alvo === 'equipe') S.w.equipe = alternar(S.w.equipe, u, f);
  else S.w.porMusica[alvo] = alternar(S.w.porMusica[alvo] || [], u, f);
}
// O músico do protótipo (Pedro) também aparece no painel do ministro.
function sincronizarPainel(presenca, motivo) {
  const pedro = S.conf.find(x => x.u === 5);
  if (pedro) Object.assign(pedro, { presenca, motivo });
}
function iniciarGeracao() {
  S.tela = 'gerando';
  S.sheet = null;
  setTimeout(() => {
    if (S.tela !== 'gerando') return;
    S.w = gerarEscala();
    S.tela = 'wizard';
    S.etapa = 3;
    render();
  }, 1300);
}

const A = {
  tema() { S.tema = S.tema === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = S.tema; },
  reiniciar() { const tema = S.tema; S = estadoInicial(); S.tema = tema; },
  irPara(d) { irPara(d.id); },
  abrirSheet(d) {
    S.sheet = { tipo: d.tipo };
    if (d.i !== undefined) S.sheet.i = Number(d.i);
    if (d.tipo === 'buscarMusicas') S.buscaMusica = '';
    if (d.tipo === 'novaIndisp') S.novaIndisp = { de: '2027-01-10', ate: '2027-01-17', motivo: 'Férias' };
    if (d.tipo === 'recusa') { S.musico.motivo = ''; S.musico.obs = ''; }
  },
  fecharSheet() { S.sheet = null; S.paletaAberta = null; },
  fecharDialogo() { S.dialog = null; },

  // Como começar
  comecarZero() { S.w = rascunhoVazio(); S.tela = 'wizard'; S.etapa = 0; S.sheet = null; },
  comecarCopia() { S.sheet = { tipo: 'copiar' }; },
  comecarAuto() { S.sheet = null; S.tela = 'gerar'; },
  escolherAnterior(d) { S.copiar.id = Number(d.id); },
  alternarCopia(d) { S.copiar[d.k] = !S.copiar[d.k]; },
  confirmarCopia() {
    const a = ANTERIORES.find(x => x.id === S.copiar.id);
    const cp = S.copiar;
    const c = culto(a.cultoId);
    const w = rascunhoVazio();
    w.origem = 'copia';
    w.copiadaDe = `${c.nome} · ${fmtChip(a.data)}`;
    if (cp.detalhes) Object.assign(w, { cultoId: c.id, horario: c.horario, horarioFim: c.horarioFim, data: proximasDatas(c, 1)[0], aviso: a.aviso || '' });
    if (cp.paleta && a.paleta !== null) w.paleta = clone(PALETAS[a.paleta].itens);
    if (cp.musicas) a.musicas.forEach(id => { const m = musica(id); w.musicas.push({ id, momento: momentoSugerido(m, w), tom: m.tom }); });
    if (cp.equipe) {
      w.modo = a.modo;
      w.equipe = clone(a.equipe);
      if (a.modo === 'por_musica') w.musicas.forEach(ms => { w.porMusica[ms.id] = clone((a.excecoes && a.excecoes[ms.id]) || a.equipe); });
    }
    Object.assign(S, { w, sheet: null, tela: 'wizard', etapa: 0 });
    toast('Escala copiada. Confira a data e siga os passos.');
  },

  // Navegação do assistente
  sairWizard() { S.dialog = { tipo: 'sair' }; },
  confirmarSaida() { S.dialog = null; S.tela = 'repertorios'; toast('Rascunho salvo neste aparelho.'); },
  irEtapa(d) {
    const i = Number(d.i);
    if (i > 0 && !detalhesOk(S.w)) { S.etapa = 0; toast('Escolha o culto e a data primeiro.'); return; }
    S.etapa = i;
  },
  proximaEtapa() { A.irEtapa({ i: S.etapa + 1 }); },
  etapaAnterior() { S.etapa = Math.max(0, S.etapa - 1); },

  // Etapa 1
  escolherCulto(d) {
    const c = culto(Number(d.id));
    const w = S.w;
    Object.assign(w, { cultoId: c.id, horario: c.horario, horarioFim: c.horarioFim });
    if (!w.data || !c.dias.includes(paraData(w.data).getDay())) w.data = proximasDatas(c, 1)[0];
  },
  escolherData(d) { S.w.data = d.d; },
  togglePresenca() { S.w.pedirConfirmacao = !S.w.pedirConfirmacao; },
  toggleMais() { S.maisOpcoes = !S.maisOpcoes; },
  usarPaleta(d) { S.w.paleta = clone(PALETAS[Number(d.i)].itens); S.paletaAberta = null; },
  limparPaleta() { S.w.paleta = []; S.paletaAberta = null; },
  addVestimenta() { S.w.paleta.push({ descricao: '', cores: [] }); S.paletaAberta = S.w.paleta.length - 1; },
  removerVestimenta(d) { S.w.paleta.splice(Number(d.i), 1); S.paletaAberta = null; },
  abrirCores(d) { const i = Number(d.i); S.paletaAberta = S.paletaAberta === i ? null : i; },
  addCor(d) { const v = S.w.paleta[Number(d.i)]; if (!v.cores.includes(d.cor)) v.cores.push(d.cor); },
  removerCor(d) { S.w.paleta[Number(d.i)].cores.splice(Number(d.j), 1); },

  // Etapa 2
  abaMusicas(d) { S.abaMusicas = d.k; },
  toggleMusica(d) {
    const w = S.w;
    const id = Number(d.id);
    const i = w.musicas.findIndex(x => x.id === id);
    if (i >= 0) { w.musicas.splice(i, 1); delete w.porMusica[id]; return; }
    const m = musica(id);
    w.musicas.push({ id, momento: momentoSugerido(m, w), tom: m.tom });
    if (w.modo === 'por_musica') {
      const anterior = w.musicas[w.musicas.length - 2];
      w.porMusica[id] = clone(anterior ? w.porMusica[anterior.id] || [] : w.equipe);
    }
  },
  moverMusica(d) {
    const lista = S.w.musicas;
    const i = Number(d.i);
    const j = i + Number(d.d);
    if (j < 0 || j >= lista.length) return;
    [lista[i], lista[j]] = [lista[j], lista[i]];
  },
  removerMusica(d) { const [removida] = S.w.musicas.splice(Number(d.i), 1); delete S.w.porMusica[removida.id]; },

  // Etapa 3
  toggleModo() {
    const w = S.w;
    if (w.modo === 'mesma') {
      w.modo = 'por_musica';
      w.musicas.forEach(ms => { w.porMusica[ms.id] = clone(w.equipe); });
      return;
    }
    const uniao = clone(equipeUniao(w));
    const diferentes = musicasComEquipeDiferente(w);
    Object.assign(w, { modo: 'mesma', equipe: uniao, porMusica: {} });
    if (diferentes) toast('Equipes unificadas: todos passam a tocar todas as músicas.');
  },
  filtroFuncao(d) { S.filtroFuncao = d.f; },
  membroEquipe(d) { escalar('equipe', Number(d.u), d.f); },
  membroMusica(d) { escalar(S.sheet.id, Number(d.u), d.f); },
  limparEquipe() { S.w.equipe = []; },
  editarEquipeMusica(d) { S.sheet = { tipo: 'equipeMusica', id: Number(d.id) }; S.filtroFuncao = 'Todos'; },
  copiarAnterior() {
    const w = S.w;
    const i = w.musicas.findIndex(ms => ms.id === S.sheet.id);
    if (i > 0) w.porMusica[S.sheet.id] = clone(w.porMusica[w.musicas[i - 1].id] || []);
  },
  aplicarProximas() {
    const w = S.w;
    const i = w.musicas.findIndex(ms => ms.id === S.sheet.id);
    const seguintes = w.musicas.slice(i + 1);
    seguintes.forEach(ms => { w.porMusica[ms.id] = clone(w.porMusica[S.sheet.id] || []); });
    toast(`Equipe aplicada a ${plural(seguintes.length, 'música seguinte', 'músicas seguintes')}.`);
  },
  confirmarIndisp() { const d = S.dialog; S.dialog = null; aplicarEscala(d.alvo, d.u, d.f); },

  // Etapa 4
  enviar() {
    const w = S.w;
    if (!detalhesOk(w)) { S.etapa = 0; toast('Escolha o culto e a data.'); return; }
    if (!w.musicas.length) { S.etapa = 1; toast('Adicione ao menos uma música.'); return; }
    const graves = alertas(w).filter(a => a.tipo === 'danger');
    if (graves.length) { S.dialog = { tipo: 'enviarComAlertas', n: graves.length }; return; }
    S.tela = 'enviado';
  },
  enviarMesmoAssim() { S.dialog = null; S.tela = 'enviado'; },

  // Fase 2 · revisão da sugestão
  trocar(d) { S.sheet = { tipo: 'trocar', item: d.item, id: Number(d.id) }; },
  escolherAlternativa(d) {
    const { item, id } = S.sheet;
    const w = S.w;
    const novo = Number(d.id);
    if (item === 'musica') {
      const ms = w.musicas.find(x => x.id === id);
      const m = musica(novo);
      Object.assign(ms, { id: novo, tom: m.tom });
      if (w.porMusica[id]) { w.porMusica[novo] = w.porMusica[id]; delete w.porMusica[id]; }
      delete w.motivos.musicas[id];
      w.motivos.musicas[novo] = motivosMusica(m, S.gerar);
      toast(`Trocada por “${m.titulo}”.`);
    } else {
      const m = membro(novo);
      w.equipe = w.equipe.map(e => (e.u === id ? { u: novo, f: e.f } : e));
      delete w.motivos.equipe[id];
      w.motivos.equipe[novo] = motivosMembro(m, S.gerar);
      toast(`${primeiroNome(m.nome)} entrou na escala.`);
    }
    S.sheet = null;
  },
  gerarNovamente() {
    S.gerar.penalizar = { musicas: S.w.musicas.map(m => m.id), membros: S.w.equipe.map(e => e.u) };
    iniciarGeracao();
  },

  // Músico
  presenca(d) {
    S.musico.presenca = d.v;
    if (d.v === 'pendente') { S.musico.motivo = ''; S.musico.obs = ''; }
    if (d.v === 'confirmado') toast('Presença confirmada. O ministro foi avisado.');
    sincronizarPainel(d.v, '');
  },
  motivoRecusa(d) { S.musico.motivo = S.musico.motivo === d.v ? '' : d.v; },
  confirmarRecusa() {
    S.musico.presenca = 'recusado';
    S.sheet = null;
    sincronizarPainel('recusado', [S.musico.motivo, S.musico.obs].filter(Boolean).join(' · '));
    toast('Resposta enviada. O ministro foi avisado.');
  },
  conhece(d) { S.musico.conhece[Number(d.id)] = d.v; },

  // Ministro
  lembrar(d) {
    const x = S.conf[Number(d.i)];
    x.lembrado = true;
    toast(`Lembrete enviado para ${primeiroNome(membro(x.u).nome)}.`);
  },
  substituir(d) {
    const i = S.sheet.i;
    const sai = membro(S.conf[i].u);
    const entra = membro(Number(d.u));
    S.conf[i] = { u: entra.id, f: S.conf[i].f, presenca: 'pendente', conhece: '0/5', novo: true };
    S.sheet = null;
    toast(`${primeiroNome(entra.nome)} entrou no lugar de ${primeiroNome(sai.nome)} e recebeu o pedido.`);
  },

  // Indisponibilidades
  motivoIndisp(d) { S.novaIndisp.motivo = S.novaIndisp.motivo === d.v ? '' : d.v; },
  salvarIndisp() {
    const n = S.novaIndisp;
    if (!n.de || !n.ate || n.ate < n.de) { toast('Confira as datas.'); return; }
    S.indisp.push({ ...n });
    S.indisp.sort((a, b) => a.de.localeCompare(b.de));
    S.sheet = null;
    toast('Período salvo. Nesses dias você aparece como indisponível.');
  },
  removerIndisp(d) { S.indisp.splice(Number(d.i), 1); },

  // Fase 2 · parâmetros
  gCulto(d) { const c = culto(Number(d.id)); S.gerar.cultoId = c.id; S.gerar.data = proximasDatas(c, 1)[0]; },
  gData(d) { S.gerar.data = d.d; },
  gAbrir(d) { S.gerar.abertos[d.k] = !S.gerar.abertos[d.k]; },
  gEstrategia(d) { S.gerar[d.k] = d.v; },
  gNum(d) {
    const alvo = d.grupo ? S.gerar[d.grupo] : S.gerar;
    alvo[d.k] = Math.min(Number(d.max), Math.max(Number(d.min), (alvo[d.k] || 0) + Number(d.d)));
  },
  gPadrao() { S.gerar.padrao = !S.gerar.padrao; },
  gerarEscala() {
    const total = Object.values(S.gerar.momentos).reduce((soma, n) => soma + n, 0);
    if (!total) { toast('Peça ao menos uma música.'); return; }
    S.gerar.penalizar = null;
    iniciarGeracao();
  },
};

const IN = {
  aviso(v) { S.w.aviso = v.slice(0, 500); },
  nome(v) { S.w.nome = v; },
  local(v) { S.w.local = v; },
  vestDesc(v, d) { S.w.paleta[Number(d.i)].descricao = v; },
  tom(v, d) { S.w.musicas[Number(d.i)].tom = v.slice(0, 4); },
  busca(v) { S.buscaMusica = v; },
  obsRecusa(v) { S.musico.obs = v; },
};
const CH = {
  data(v) { if (v) S.w.data = v; },
  horario(v) { S.w.horario = v; },
  horarioFim(v) { S.w.horarioFim = v; },
  momento(v, d) { S.w.musicas[Number(d.i)].momento = v; },
  periodo(v) { S.gerar.periodo = Number(v); },
  indDe(v) { S.novaIndisp.de = v; if (S.novaIndisp.ate < v) S.novaIndisp.ate = v; },
  indAte(v) { S.novaIndisp.ate = v; },
};

// ── Atalhos do painel lateral ──────────────────────────────────────
function irPara(id) {
  S.sheet = null;
  S.dialog = null;
  const assistente = (etapa, nivel) => {
    if (S.w.origem === 'auto') S.w = rascunhoVazio();
    amostra(nivel);
    S.tela = 'wizard';
    S.etapa = etapa;
  };
  switch (id) {
    case 'comecar': S.tela = 'repertorios'; S.sheet = { tipo: 'comecar' }; break;
    case 'detalhes': if (S.w.origem === 'auto') S.w = rascunhoVazio(); S.tela = 'wizard'; S.etapa = 0; break;
    case 'paleta': assistente(0, 0); S.sheet = { tipo: 'paleta' }; break;
    case 'musicas': assistente(1, 1); break;
    case 'equipe': assistente(2, 2); if (S.w.modo !== 'mesma') A.toggleModo(); break;
    case 'equipe-por-musica': assistente(2, 2); if (S.w.modo !== 'por_musica') A.toggleModo(); exemploPorMusica(); break;
    case 'revisao': assistente(3, 2); break;
    case 'enviado': assistente(3, 2); S.tela = 'enviado'; break;
    case 'gerada': S.gerar.penalizar = null; S.w = gerarEscala(); S.tela = 'wizard'; S.etapa = 3; break;
    default: S.tela = id;
  }
}
function navAtual() {
  if (S.tela === 'wizard') {
    if (S.sheet && S.sheet.tipo === 'paleta') return 'paleta';
    if (S.w.origem === 'auto' && S.etapa === 3) return 'gerada';
    return ['detalhes', 'musicas', S.w.modo === 'mesma' ? 'equipe' : 'equipe-por-musica', 'revisao'][S.etapa];
  }
  if (S.tela === 'repertorios' && S.sheet && ['comecar', 'copiar'].includes(S.sheet.tipo)) return 'comecar';
  if (S.tela === 'gerando') return 'gerar';
  return S.tela;
}
function navegacao() {
  const atual = navAtual();
  return NAV.map(g => `<div class="nav-grupo"><h3>${g.grupo}<span class="fase">Fase ${g.fase}</span></h3>
    ${g.itens.map(([id, icone, rotulo]) => `<button class="nav-item ${atual === id ? 'on' : ''}" data-a="irPara" data-id="${id}">${mi(icone, 'sm')} ${rotulo}</button>`).join('')}</div>`).join('')
    + `<p class="nav-dica">${mi('touch_app', 'xs')}<span>Tudo dentro do celular é clicável. Os atalhos pulam direto para cada tela e preenchem dados de exemplo quando preciso.</span></p>`;
}
function notas() {
  const id = navAtual();
  const n = NOTAS[id];
  if (!n) return '';
  let html = `<div class="notas"><span class="fase">Fase ${n.fase}</span><h2>${n.titulo}</h2>`;
  if (n.porque) html += `<h4>Por que assim</h4><ul>${n.porque.map(p => `<li>${p}</li>`).join('')}</ul>`;
  if (n.tecnico) html += `<h4>Impacto técnico</h4><ul>${n.tecnico.map(p => `<li>${p}</li>`).join('')}</ul>`;
  if (id === 'repertorios' || id === 'comecar') {
    html += `<h4>Esforço estimado · 6 músicas e 6 pessoas em todas</h4><div class="comparativo">
      <div><b>~100</b><small>interações na tela atual: buscar e clicar cada pessoa em cada música</small></div>
      <div><b>~20</b><small>no assistente (~15 copiando a escala anterior)</small></div></div>`;
  }
  if (id === 'revisao' || id === 'gerada') html += `<h4>Payload para POST /api/repertorios</h4><pre>${esc(JSON.stringify(toDto(S.w), null, 2))}</pre>`;
  return `${html}</div>`;
}

// ── Renderização (preserva rolagem e foco entre re-renderizações) ───
let chaveAnterior = '';
let sheetAnterior = '';
let dialogoAnterior = '';
let toastAnterior = null;
function render() {
  const conteudo = $('conteudo');
  const corpoSheet = $('sheet-corpo');
  const chave = `${S.tela}:${S.etapa}:${S.w.modo}`;
  const chaveSheet = S.sheet ? `${S.sheet.tipo}:${S.sheet.id ?? S.sheet.i ?? ''}` : '';
  const chaveDialogo = S.dialog ? S.dialog.tipo : '';
  const rolagem = conteudo && chave === chaveAnterior ? conteudo.scrollTop : 0;
  const rolagemSheet = corpoSheet && chaveSheet === sheetAnterior ? corpoSheet.scrollTop : 0;
  const ativo = document.activeElement;
  const foco = ativo && ativo.id && ativo.closest('#phone') ? { id: ativo.id, inicio: ativo.selectionStart, fim: ativo.selectionEnd } : null;

  $('phone').innerHTML = tela()
    + (S.sheet ? folha(chaveSheet !== sheetAnterior) : '')
    + (S.dialog ? dialogo(chaveDialogo !== dialogoAnterior) : '')
    + (S.toast ? `<div class="toast ${S.toast !== toastAnterior ? 'anim' : ''}" role="status">${esc(S.toast)}</div>` : '');
  $('nav').innerHTML = navegacao();
  $('notas').innerHTML = notas();

  const novoConteudo = $('conteudo');
  if (novoConteudo) novoConteudo.scrollTop = rolagem;
  const novoCorpo = $('sheet-corpo');
  if (novoCorpo) novoCorpo.scrollTop = rolagemSheet;
  if (foco) {
    const el = $(foco.id);
    if (el) {
      el.focus({ preventScroll: true });
      try { if (foco.inicio !== null && foco.inicio !== undefined) el.setSelectionRange(foco.inicio, foco.fim); } catch (_) { /* campo sem seleção de texto */ }
    }
  }
  chaveAnterior = chave;
  sheetAnterior = chaveSheet;
  dialogoAnterior = chaveDialogo;
  toastAnterior = S.toast;
  salvar();
}

// ── Persistência local (simula o rascunho salvo no aparelho) ───────
const CHAVE_LOCAL = 'recplay-prototipo-nova-escala-v1';
function salvar() {
  try {
    localStorage.setItem(CHAVE_LOCAL, JSON.stringify({ tela: S.tela === 'gerando' ? 'gerar' : S.tela, etapa: S.etapa, w: S.w, tema: S.tema }));
  } catch (_) { /* armazenamento indisponível */ }
}
function carregar() {
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE_LOCAL) || 'null');
    if (!salvo || !salvo.w) return;
    Object.assign(S, {
      tela: salvo.tela || 'repertorios',
      etapa: Math.min(3, Math.max(0, Number(salvo.etapa) || 0)),
      w: Object.assign(rascunhoVazio(), salvo.w),
      tema: salvo.tema === 'dark' ? 'dark' : 'light',
    });
  } catch (_) { /* estado salvo inválido: começa do zero */ }
}

// ── Eventos ────────────────────────────────────────────────────────
document.addEventListener('click', ev => {
  const alvo = ev.target;
  if (alvo.matches && alvo.matches('input[type="date"], input[type="time"]')) {
    try { alvo.showPicker(); } catch (_) { /* navegador sem showPicker */ }
    return;
  }
  if (alvo.closest('input, select, textarea')) return;
  const el = alvo.closest('[data-a]');
  if (!el || el.disabled || el.dataset.a === 'noop' || !A[el.dataset.a]) return;
  A[el.dataset.a](el.dataset);
  render();
});
document.addEventListener('input', ev => {
  const el = ev.target.closest && ev.target.closest('[data-in]');
  if (!el || !IN[el.dataset.in]) return;
  IN[el.dataset.in](el.value, el.dataset);
  render();
});
document.addEventListener('change', ev => {
  const el = ev.target.closest && ev.target.closest('[data-ch]');
  if (!el || !CH[el.dataset.ch]) return;
  CH[el.dataset.ch](el.value, el.dataset);
  render();
});
document.addEventListener('keydown', ev => {
  if (ev.key !== 'Escape') return;
  if (S.dialog) S.dialog = null;
  else if (S.sheet) S.sheet = null;
  else return;
  render();
});

carregar();
document.documentElement.dataset.theme = S.tema;
render();
