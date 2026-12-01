'use strict';
/* Telas do fluxo do ministro: lista de repertórios, assistente em 4 etapas e envio. */

const statusBar = () =>
  `<div class="status"><span>20:33</span><span>${mi('signal_cellular_alt')}${mi('wifi')}${mi('battery_full')}</span></div>`;

function tela() {
  const telas = {
    repertorios: telaRepertorios, wizard: telaWizard, enviado: telaEnviado, musico: telaMusico,
    confirmacoes: telaConfirmacoes, indisponibilidades: telaIndisponibilidades, gerar: telaGerar, gerando: telaGerando,
  };
  return (telas[S.tela] || telaRepertorios)();
}

// ── Repertórios (ponto de entrada) ─────────────────────────────────
function cardRepertorio(nome, iso, hora, aprovado, info) {
  const d = paraData(iso);
  const status = aprovado ? '<span class="badge ok">Aprovado</span>' : '<span class="badge warn">Aguardando aprovação</span>';
  return `<div class="card rep"><div class="rep-data"><small>${MESES[d.getMonth()]}</small><b>${d.getDate()}</b></div>
    <span class="linha-txt"><b>${esc(nome)}</b><small>${DIAS[d.getDay()]} · ${hora} · ${info}</small><small>${status}</small></span>${mi('chevron_right', 'muted')}</div>`;
}
function telaRepertorios() {
  return `${statusBar()}
    <div class="appbar"><h1 class="appbar-titulo grande">Repertórios</h1><span class="spacer"></span><button class="icon-btn" aria-label="Buscar">${mi('search')}</button></div>
    <div class="conteudo" id="conteudo">
      <div class="secao primeira">Próximos</div>
      ${cardRepertorio('Culto da Manhã', '2026-12-06', '10:00', false, '4 músicas · 5 pessoas')}
      <div class="secao">Recentes</div>
      ${cardRepertorio('Culto de Domingo — Noite', '2026-11-29', '18:00', true, '4 músicas · 6 pessoas')}
      ${cardRepertorio('Culto Jovem', '2026-11-28', '19:30', true, '3 músicas · 5 pessoas')}
      ${cardRepertorio('Culto de Domingo — Noite', '2026-11-22', '18:00', true, '5 músicas · 7 pessoas')}
      <div style="height:90px"></div>
    </div>
    <button class="fab" data-a="abrirSheet" data-tipo="comecar">${mi('add')} Nova escala</button>`;
}

// ── Assistente ─────────────────────────────────────────────────────
function telaWizard() {
  const etapas = [etapaDetalhes, etapaMusicas, etapaEquipe, etapaRevisao];
  return `${statusBar()}
    <div class="appbar">
      <button class="icon-btn" data-a="sairWizard" aria-label="Fechar">${mi('close')}</button>
      <h1 class="appbar-titulo">Nova escala</h1><span class="spacer"></span>
      <span class="rascunho">${mi('cloud_done', 'xs')} Rascunho salvo</span>
    </div>
    ${S.w.origem === 'auto' ? `<div class="banner auto">${mi('auto_awesome')}<span>Escala gerada automaticamente. Revise antes de enviar.</span><button class="btn-link" data-a="abrirSheet" data-tipo="criterios">Critérios</button></div>` : ''}
    ${stepper()}
    <div class="conteudo" id="conteudo">${etapas[S.etapa]()}</div>
    ${barraWizard()}`;
}
function stepper() {
  const w = S.w;
  const itens = [
    [detalhesOk(w) ? 'check_circle' : 'info', 'Detalhes', ''],
    ['music_note', 'Músicas', w.musicas.length],
    ['groups', 'Equipe', equipeUniao(w).length],
    ['fact_check', 'Revisão', ''],
  ];
  return `<div class="stepper" role="tablist">${itens.map(([icone, rotulo, n], i) => `
    <button class="step ${S.etapa === i ? 'on' : ''} ${i === 0 && detalhesOk(w) ? 'ok' : ''}" role="tab" aria-selected="${S.etapa === i}" data-a="irEtapa" data-i="${i}">
      <span class="step-top">${mi(icone)}${n !== '' ? `<b>${n}</b>` : ''}</span><span>${rotulo}</span>
    </button>`).join('')}</div>`;
}
function barraWizard() {
  const voltar = S.etapa > 0 ? `<button class="btn btn-sec" data-a="etapaAnterior" aria-label="Voltar">${mi('arrow_back')}</button>` : '';
  if (S.etapa === 3) return `<div class="barra">${voltar}<button class="btn btn-pri cheio" data-a="enviar">${mi('send')} Enviar para aprovação</button></div>`;
  const proxima = ['Músicas', 'Equipe', 'Revisão'][S.etapa];
  return `<div class="barra">${voltar}<button class="btn btn-pri cheio" data-a="proximaEtapa">Próximo: ${proxima} ${mi('arrow_forward')}</button></div>`;
}

// Etapa 1 — Detalhes
function etapaDetalhes() {
  const w = S.w;
  const c = culto(w.cultoId);
  const datas = c ? proximasDatas(c, 3) : [];
  const outraData = w.data && !datas.includes(w.data);
  const duplicada = ESCALAS_EXISTENTES.find(e => e.cultoId === w.cultoId && e.data === w.data);
  return `
    ${w.copiadaDe ? `<div class="banner neutro">${mi('content_copy')}<span>Copiada de <b>${esc(w.copiadaDe)}</b>. Confira a data e siga.</span></div>` : ''}
    <div class="igreja-pill">${mi('church', 'xs')} ${IGREJA} <span class="muted">· automática</span></div>
    <div class="secao">Qual culto? <span class="obrig">*</span></div>
    <div class="chips">${CULTOS.map(cc => `<button class="chip ${w.cultoId === cc.id ? 'on' : ''}" data-a="escolherCulto" data-id="${cc.id}">${esc(cc.nome)}<span class="chip-sub">${cc.horario}</span></button>`).join('')}</div>
    <div class="secao">Quando? <span class="obrig">*</span></div>
    ${c ? `<div class="chips">
        ${datas.map(d => `<button class="chip ${w.data === d ? 'on' : ''}" data-a="escolherData" data-d="${d}">${fmtChip(d)}</button>`).join('')}
        <label class="chip ${outraData ? 'on' : ''}">${mi('calendar_month', 'xs')} ${outraData ? fmtChip(w.data) : 'Outra data'}<input type="date" class="data-oculta" data-ch="data" value="${w.data || ''}" aria-label="Escolher outra data"></label>
      </div>` : '<p class="dica">Escolha o culto: as próximas datas dele aparecem aqui.</p>'}
    ${duplicada ? `<div class="aviso warn">${mi('warning_amber', 'xs')} Já existe uma escala deste culto em ${fmtCurta(w.data)} (${duplicada.status}).</div>` : ''}
    <div class="grid2">
      <label class="campo"><span>Início</span><input class="input" type="time" id="in-hi" data-ch="horario" value="${w.horario}"></label>
      <label class="campo"><span>Término</span><input class="input" type="time" id="in-hf" data-ch="horarioFim" value="${w.horarioFim}"></label>
    </div>
    <div class="card lista">
      <button class="linha" data-a="abrirSheet" data-tipo="paleta">${iconeLinha('checkroom')}<span class="linha-txt"><b>Paleta de cores</b><small>${w.paleta.length ? esc(resumoPaleta(w.paleta)) : 'Nenhuma'}</small></span>${pontosPaleta(w.paleta)}${mi('chevron_right', 'muted')}</button>
      <div class="linha inicio">${iconeLinha('notes')}<label class="campo cheio"><span>Observações</span><textarea class="input area" id="in-aviso" data-in="aviso" maxlength="500" placeholder="Ex.: ensaio no sábado às 16h">${esc(w.aviso)}</textarea><small class="contador">${w.aviso.length}/500</small></label></div>
    </div>
    <div class="card lista">
      <div class="linha">${iconeLinha('thumbs_up_down')}<span class="linha-txt"><b>Pedir confirmação de presença</b><small>Os escalados confirmam se poderão participar</small></span>${toggle(w.pedirConfirmacao, 'togglePresenca')}</div>
    </div>
    <button class="link-mais" data-a="toggleMais">${mi(S.maisOpcoes ? 'expand_less' : 'expand_more')} Mais opções: nome e local</button>
    ${S.maisOpcoes ? `<div class="card pad">
      <label class="campo primeira"><span>Nome da escala</span><input class="input" id="in-nome" data-in="nome" value="${esc(w.nome)}" placeholder="${esc(c ? c.nome : 'Usa o nome do culto')}"></label>
      <label class="campo"><span>Local</span><input class="input" id="in-local" data-in="local" value="${esc(w.local)}" placeholder="Templo principal"></label>
    </div>` : ''}`;
}

// Etapa 2 — Músicas
function etapaMusicas() {
  const w = S.w;
  if (!w.musicas.length) {
    return `<div class="vazio-grande">${mi('library_music')}<b>Nenhuma música ainda</b>
      <span>Adicione as músicas na ordem do culto. O momento (Abertura, Adorações…) é sugerido automaticamente.</span>
      <button class="btn btn-pri" data-a="abrirSheet" data-tipo="buscarMusicas">${mi('add')} Adicionar músicas</button></div>`;
  }
  let numero = 0;
  const html = blocos(w).map(b => `
    <div class="bloco-tit">${mi('label')} ${esc(b.nome)}</div>
    <div class="card lista">${b.musicas.map(ms => {
      const i = w.musicas.indexOf(ms);
      const m = musica(ms.id);
      numero++;
      return `<div class="linha musica-linha">
        <span class="ordem">${numero}</span>
        <span class="linha-txt"><b>${esc(m.titulo)}</b><small>${esc(m.artista)} ${badgeUso(m)}</small>
          <span class="musica-ctrl">
            <select class="mini-select" data-ch="momento" data-i="${i}" aria-label="Momento">${MOMENTOS.map(mo => `<option ${mo === ms.momento ? 'selected' : ''}>${mo}</option>`).join('')}</select>
            <label class="tom">Tom <input class="tom-in" id="in-tom-${i}" data-in="tom" data-i="${i}" value="${esc(ms.tom)}" maxlength="4"></label>
          </span>
        </span>
        <span class="ord-btns">
          <button class="icon-btn sm" data-a="moverMusica" data-i="${i}" data-d="-1" ${i === 0 ? 'disabled' : ''} aria-label="Subir">${mi('keyboard_arrow_up')}</button>
          <button class="icon-btn sm" data-a="moverMusica" data-i="${i}" data-d="1" ${i === w.musicas.length - 1 ? 'disabled' : ''} aria-label="Descer">${mi('keyboard_arrow_down')}</button>
        </span>
        <button class="icon-btn sm" data-a="removerMusica" data-i="${i}" aria-label="Remover">${mi('close')}</button>
      </div>`;
    }).join('')}</div>`).join('');
  return `<p class="dica">Músicas seguidas com o mesmo momento viram um bloco.</p>${html}
    <button class="btn btn-sec cheio mt" data-a="abrirSheet" data-tipo="buscarMusicas">${mi('add')} Adicionar músicas</button>`;
}

// Etapa 3 — Equipe
function etapaEquipe() {
  const w = S.w;
  const topo = `<div class="card lista"><div class="linha">${iconeLinha('repeat')}
    <span class="linha-txt"><b>Mesma equipe em todas as músicas</b><small>${w.modo === 'mesma' ? 'Escolha a equipe uma vez.' : 'Equipe definida música a música.'}</small></span>
    ${toggle(w.modo === 'mesma', 'toggleModo')}</div></div>`;
  const sonoplastia = `<div class="card lista"><div class="linha">${iconeLinha('graphic_eq')}<span class="linha-txt"><b>Sonoplastia</b><small>${SONOPLASTAS.join(', ')} · escalado automaticamente</small></span></div></div>`;
  if (w.modo === 'mesma') return topo + resumoEquipe(w.equipe, 'membroEquipe', true) + seletorMembros(w.equipe, 'membroEquipe') + sonoplastia;
  return topo + listaPorMusica() + sonoplastia;
}
function resumoEquipe(lista, acao, comLimpar) {
  if (!lista.length) return '<p class="dica">Toque nas pessoas para escalar. Quem toca mais de um instrumento aparece em cada grupo.</p>';
  return `<div class="secao-linha"><div class="secao">Escalados <span class="muted">${lista.length}</span></div>${comLimpar ? '<button class="btn-link" data-a="limparEquipe">Limpar</button>' : ''}</div>
    <div class="chips">${lista.map(e => {
      const m = membro(e.u);
      return `<span class="chip pessoa">${avatar(m, 24)} ${esc(primeiroNome(m.nome))} <small>${e.f}</small><button class="chip-x" data-a="${acao}" data-u="${e.u}" data-f="${e.f}" aria-label="Remover ${esc(m.nome)}">${mi('close')}</button></span>`;
    }).join('')}</div>`;
}
function seletorMembros(lista, acao) {
  const funcoes = S.filtroFuncao === 'Todos' ? FUNCOES : [S.filtroFuncao];
  const filtro = `<div class="chips filtro">${['Todos', ...FUNCOES].map(f => `<button class="chip sm ${S.filtroFuncao === f ? 'on' : ''}" data-a="filtroFuncao" data-f="${f}">${f}</button>`).join('')}</div>`;
  return filtro + funcoes.map(f => `
    <div class="secao">${mi(ICONE_FUNCAO[f], 'sm')} ${f}</div>
    <div class="card lista">${MEMBROS.filter(m => m.funcoes.includes(f)).map(m => linhaMembro(m, f, lista, acao)).join('')}</div>`).join('');
}
function linhaMembro(m, f, lista, acao) {
  const escalado = lista.find(e => e.u === m.id);
  const selecionado = escalado && escalado.f === f;
  const st = statusMembro(m, S.w.data);
  const detalhes = [];
  if (m.funcoes.length > 1) detalhes.push(esc(m.funcoes.join(' · ')));
  if (escalado && !selecionado) detalhes.push(`<span class="badge neutro">escalado no ${esc(escalado.f)}</span>`);
  if (st.tipo === 'indisp') detalhes.push(`<span class="badge perigo">${mi('event_busy', 'xs')} ${esc(st.texto)}</span>`);
  if (st.tipo === 'conflito') detalhes.push(`<span class="badge warn">${mi('warning_amber', 'xs')} ${esc(st.texto)}</span>`);
  return `<button class="linha membro ${selecionado ? 'sel' : ''} ${st.tipo === 'indisp' ? 'apagado' : ''}" data-a="${acao}" data-u="${m.id}" data-f="${f}" aria-pressed="${!!selecionado}">
    ${avatar(m)}<span class="linha-txt"><b>${esc(m.nome)}</b>${detalhes.length ? `<small>${detalhes.join(' ')}</small>` : ''}</span>
    <span class="check ${selecionado ? 'on' : ''}">${mi(selecionado ? 'check' : 'add')}</span></button>`;
}
function listaPorMusica() {
  const w = S.w;
  if (!w.musicas.length) return '<p class="dica">Adicione músicas na etapa anterior.</p>';
  return '<p class="dica">Cada música começa com a mesma equipe. Edite só onde mudar.</p>' + w.musicas.map((ms, i) => {
    const m = musica(ms.id);
    const eq = w.porMusica[ms.id] || [];
    const anterior = i > 0 ? w.porMusica[w.musicas[i - 1].id] || [] : null;
    const selo = anterior === null ? '' : mesmaEquipe(eq, anterior) ? '<span class="badge neutro">= anterior</span>' : '<span class="badge info">muda</span>';
    return `<div class="card pm">
      <div class="pm-top"><span class="ordem">${i + 1}</span><span class="linha-txt"><b>${esc(m.titulo)}</b><small>${esc(ms.momento)} ${selo}</small></span>
        <button class="btn btn-sec sm" data-a="editarEquipeMusica" data-id="${ms.id}">${mi('edit')} Equipe</button></div>
      <div class="chips">${eq.length ? eq.map(e => `<span class="chip pessoa xs">${avatar(membro(e.u), 20)} ${esc(primeiroNome(membro(e.u).nome))} <small>${e.f}</small></span>`).join('') : '<span class="badge perigo">Sem equipe</span>'}</div>
    </div>`;
  }).join('');
}

// Etapa 4 — Revisão
function etapaRevisao() {
  const w = S.w;
  const c = culto(w.cultoId);
  const lista = alertas(w);
  const uniao = equipeUniao(w);
  const auto = w.origem === 'auto';
  const porFuncao = FUNCOES.flatMap(f => uniao.filter(e => e.f === f));
  return `
    ${auto ? `<div class="chips"><button class="chip sm" data-a="gerarNovamente">${mi('refresh', 'xs')} Gerar outra sugestão</button><button class="chip sm" data-a="irPara" data-id="gerar">${mi('tune', 'xs')} Ajustar parâmetros</button></div>` : ''}
    <div class="card pad">
      <div class="rev-cab"><div><div class="eyebrow">${w.data ? fmtLonga(w.data).toUpperCase() : 'SEM DATA'} · ${w.horario}${w.horarioFim ? '–' + w.horarioFim : ''}</div>
        <h2>${esc(w.nome || (c ? c.nome : 'Culto não escolhido'))}</h2></div><button class="btn-link" data-a="irEtapa" data-i="0">Editar</button></div>
      ${w.paleta.length ? `<div class="rev-linha">${pontosPaleta(w.paleta)}<span>${esc(resumoPaleta(w.paleta))}</span></div>` : ''}
      ${w.aviso ? `<div class="rev-linha">${mi('notes', 'sm')}<span>${esc(w.aviso)}</span></div>` : ''}
    </div>
    ${lista.length
      ? `<div class="card lista"><div class="linha">${mi('report', 'warn-ic')}<b>Atenção (${lista.length})</b></div>${lista.map(a => `
          <button class="linha alerta ${a.tipo}" data-a="irEtapa" data-i="${a.etapa}">${mi(a.tipo === 'danger' ? 'error_outline' : 'warning_amber')}<span class="linha-txt"><small>${esc(a.texto)}</small></span>${mi('chevron_right', 'muted')}</button>`).join('')}</div>`
      : `<div class="ok-card">${mi('verified')} Tudo certo: nenhum conflito encontrado.</div>`}
    <div class="secao-linha"><div class="secao">Músicas <span class="muted">${w.musicas.length}</span></div><button class="btn-link" data-a="irEtapa" data-i="1">Editar</button></div>
    ${blocos(w).map(b => `<div class="bloco-tit">${mi('label')} ${esc(b.nome)}</div><div class="card lista">${b.musicas.map(linhaRevisaoMusica).join('')}</div>`).join('')}
    <div class="secao-linha"><div class="secao">Equipe <span class="muted">${uniao.length}</span></div><button class="btn-link" data-a="irEtapa" data-i="2">Editar</button></div>
    <p class="dica">${w.modo === 'mesma' ? 'Mesma equipe em todas as músicas.' : `Equipe por música · ${plural(musicasComEquipeDiferente(w), 'música diferente', 'músicas diferentes')} do padrão.`}</p>
    <div class="card lista">${porFuncao.map(linhaRevisaoMembro).join('')}
      <div class="linha">${iconeLinha('graphic_eq')}<span class="linha-txt"><b>Sonoplastia</b><small>${SONOPLASTAS.join(', ')} · automático</small></span></div></div>
    <div class="card lista"><div class="linha">${iconeLinha('thumbs_up_down')}<span class="linha-txt"><b>Pedir confirmação de presença</b>
      <small>${w.pedirConfirmacao ? `${plural(uniao.length, 'pessoa vai', 'pessoas vão')} receber o pedido ao enviar` : 'Desligado: os escalados recebem só o aviso'}</small></span>${toggle(w.pedirConfirmacao, 'togglePresenca')}</div></div>
    <p class="dica centro">${mi('info', 'xs')} ${PASTOR} recebe a escala para aprovar. Publicar continua sendo a aprovação dele.</p>`;
}
function linhaRevisaoMusica(ms) {
  const m = musica(ms.id);
  const auto = S.w.origem === 'auto';
  const motivos = S.w.motivos.musicas[ms.id];
  return `<div class="linha">${iconeLinha('music_note')}<span class="linha-txt"><b>${esc(m.titulo)}</b><small>${esc(m.artista)} · Tom ${esc(ms.tom)}</small>
    ${auto && motivos ? `<small class="motivo">${mi('auto_awesome', 'xs')} ${esc(motivos.slice(0, 2).join(' · '))}</small>` : ''}</span>
    ${auto ? `<button class="btn btn-sec sm" data-a="trocar" data-item="musica" data-id="${ms.id}">${mi('swap_horiz')} Trocar</button>` : ''}</div>`;
}
function linhaRevisaoMembro(e) {
  const m = membro(e.u);
  const st = statusMembro(m, S.w.data);
  const podeTrocar = S.w.origem === 'auto' && S.w.modo === 'mesma';
  const motivos = S.w.motivos.equipe[e.u];
  return `<div class="linha">${avatar(m)}<span class="linha-txt"><b>${esc(m.nome)}</b><small>${e.f}
    ${st.tipo === 'indisp' ? `<span class="badge perigo">${esc(st.texto)}</span>` : ''}${st.tipo === 'conflito' ? `<span class="badge warn">${esc(st.texto)}</span>` : ''}</small>
    ${podeTrocar && motivos ? `<small class="motivo">${mi('auto_awesome', 'xs')} ${esc(motivos[0])}</small>` : ''}</span>
    ${podeTrocar ? `<button class="btn btn-sec sm" data-a="trocar" data-item="membro" data-id="${e.u}">${mi('swap_horiz')} Trocar</button>` : ''}</div>`;
}

// ── Enviada ────────────────────────────────────────────────────────
function telaEnviado() {
  const w = S.w;
  const c = culto(w.cultoId);
  const n = equipeUniao(w).length;
  return `${statusBar()}
    <div class="conteudo" id="conteudo">
      <div class="sucesso-ic">${mi('task_alt')}</div>
      <h2 class="titulo-c">Escala enviada para aprovação</h2>
      <p class="sub-c">${esc(w.nome || (c ? c.nome : ''))}${w.data ? ` · ${fmtLonga(w.data)}` : ''}</p>
      <div class="card lista">
        <div class="linha">${iconeLinha('how_to_reg')}<span class="linha-txt"><b>${PASTOR} foi avisado</b><small>Ele aprova (publica) a escala, como hoje</small></span></div>
        <div class="linha">${iconeLinha(w.pedirConfirmacao ? 'thumbs_up_down' : 'notifications')}<span class="linha-txt"><b>${w.pedirConfirmacao ? `${plural(n, 'pessoa recebeu', 'pessoas receberam')} o pedido de presença` : `${plural(n, 'pessoa foi avisada', 'pessoas foram avisadas')}`}</b><small>${w.pedirConfirmacao ? 'Você acompanha as respostas no painel' : 'Sem pedido de confirmação'}</small></span></div>
        <div class="linha">${iconeLinha('graphic_eq')}<span class="linha-txt"><b>Sonoplastia escalada</b><small>${SONOPLASTAS.join(', ')} · automático</small></span></div>
      </div>
      <div class="empilhado">
        <button class="btn btn-pri cheio" data-a="irPara" data-id="confirmacoes">${mi('fact_check')} Acompanhar presença</button>
        <button class="btn btn-sec cheio" data-a="irPara" data-id="musico">${mi('smartphone')} Ver como o músico recebe</button>
        <button class="btn-link" style="align-self:center" data-a="irPara" data-id="repertorios">Voltar aos repertórios</button>
      </div>
    </div>`;
}
