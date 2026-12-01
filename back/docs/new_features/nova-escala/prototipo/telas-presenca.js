'use strict';
/* Telas de confirmação de presença (Fase 1.2/1.3) e de geração automática (Fase 2). */

// ── Músico: pedido de presença + "conheço / não conheço" ───────────
function telaMusico() {
  const e = EXEMPLO;
  const st = S.musico;
  let rsvp;
  if (st.presenca === 'pendente') {
    rsvp = `<div class="card pad rsvp">
      <div class="rsvp-cab">${mi('event_available')}<div><b>Você pode participar?</b><small>${MINISTRO} escalou você no <b>Violão</b>. Responda até sábado para ele se organizar.</small></div></div>
      <div class="grid2"><button class="btn btn-ok" data-a="presenca" data-v="confirmado">${mi('check')} Vou participar</button>
        <button class="btn btn-sec perigo-txt" data-a="abrirSheet" data-tipo="recusa">${mi('close')} Não poderei</button></div>
    </div>`;
  } else if (st.presenca === 'confirmado') {
    rsvp = `<div class="card pad rsvp ok">${mi('check_circle')}<span class="linha-txt"><b>Presença confirmada</b><small>O ministro já sabe que você vai.</small></span><button class="btn-link" data-a="presenca" data-v="pendente">Alterar</button></div>`;
  } else {
    rsvp = `<div class="card pad rsvp nao">${mi('cancel')}<span class="linha-txt"><b>Você não poderá participar</b><small>${st.motivo ? `Motivo: ${esc(st.motivo)}${st.obs ? ` · ${esc(st.obs)}` : ''}` : 'Sem motivo informado'} · o ministro foi avisado</small></span><button class="btn-link" data-a="presenca" data-v="pendente">Alterar</button></div>`;
  }
  const musicas = st.presenca === 'recusado'
    ? '<p class="dica">As músicas ficam ocultas porque você não vai participar.</p>'
    : `<div class="secao">Suas músicas · Violão</div><p class="dica">Você conhece estas músicas? (já existe hoje)</p>
      <div class="card lista">${e.musicas.map(id => {
        const m = musica(id);
        const v = st.conhece[id];
        return `<div class="linha col"><span class="linha-txt"><b>${esc(m.titulo)}</b><small>${esc(m.artista)} · Tom ${m.tom}</small></span>
          <div class="grid2 mini">
            <button class="btn sm ${v === 'conhece' ? 'btn-ok' : 'btn-sec'}" data-a="conhece" data-id="${id}" data-v="conhece">${mi('check_circle')} Conheço</button>
            <button class="btn sm ${v === 'nao_conhece' ? 'btn-perigo' : 'btn-sec'}" data-a="conhece" data-id="${id}" data-v="nao_conhece">${mi('help_outline')} Não conheço</button>
          </div></div>`;
      }).join('')}</div>`;
  return `${statusBar()}
    <div class="appbar"><button class="icon-btn" data-a="irPara" data-id="repertorios" aria-label="Voltar">${mi('arrow_back')}</button><span class="spacer"></span>
      <button class="icon-btn" data-a="irPara" data-id="indisponibilidades" aria-label="Minhas indisponibilidades">${mi('event_busy')}</button><button class="icon-btn" aria-label="Compartilhar">${mi('share')}</button></div>
    <div class="conteudo" id="conteudo">
      <div class="eyebrow">${mi('nights_stay', 'xs')} DOMINGO · 18:00 · 06 DEZ 2026</div>
      <h1 class="titulo-escala">${esc(culto(e.cultoId).nome)}</h1>
      <p class="muted">Em ${diasAte(e.data)} dias · Você está escalado(a)</p>
      ${rsvp}
      <div class="card lista">
        <div class="linha">${iconeLinha('checkroom')}<span class="linha-txt"><b>Paleta de cores</b><small>${esc(resumoPaleta(e.paleta))}</small></span>${pontosPaleta(e.paleta)}</div>
        <div class="linha">${iconeLinha('campaign')}<span class="linha-txt"><b>Observações</b><small>${esc(e.aviso)}</small></span></div>
      </div>
      ${musicas}
    </div>`;
}

// ── Ministro: painel de presença ───────────────────────────────────
function linhaConfirmacao(x, i) {
  const m = membro(x.u);
  const badge = {
    confirmado: `<span class="badge ok">${mi('check', 'xs')} Vai</span>`,
    pendente: `<span class="badge neutro">${mi('schedule', 'xs')} Pendente</span>`,
    recusado: `<span class="badge perigo">${mi('close', 'xs')} Não pode</span>`,
  }[x.presenca];
  let acao = '';
  if (x.presenca === 'recusado') {
    acao = `<div class="acao-box"><small>${mi('format_quote', 'xs')} ${esc(x.motivo || 'Sem motivo')}</small><button class="btn btn-pri sm" data-a="abrirSheet" data-tipo="substituir" data-i="${i}">${mi('swap_horiz')} Substituir</button></div>`;
  } else if (x.presenca === 'pendente') {
    acao = `<div class="acao-box"><small>${x.novo ? 'Substituto · aguardando resposta' : 'Ainda não respondeu'}</small>
      <button class="btn btn-sec sm" data-a="lembrar" data-i="${i}" ${x.lembrado ? 'disabled' : ''}>${mi(x.lembrado ? 'done' : 'notifications_active')} ${x.lembrado ? 'Lembrado' : 'Lembrar'}</button></div>`;
  }
  const info = x.presenca === 'recusado' ? x.f : `${x.f} · conhece ${x.conhece} músicas`;
  return `<div class="linha col"><div class="linha-in">${avatar(m)}<span class="linha-txt"><b>${esc(m.nome)}</b><small>${info}</small></span>${badge}</div>${acao}</div>`;
}
function telaConfirmacoes() {
  const lista = S.conf;
  const total = lista.length;
  const conta = s => lista.filter(x => x.presenca === s).length;
  const [ok, pend, nao] = [conta('confirmado'), conta('pendente'), conta('recusado')];
  const pct = n => `${(n / total) * 100}%`;
  return `${statusBar()}
    <div class="appbar"><button class="icon-btn" data-a="irPara" data-id="repertorios" aria-label="Voltar">${mi('arrow_back')}</button><h1 class="appbar-titulo">Confirmações</h1></div>
    <div class="conteudo" id="conteudo">
      <div class="eyebrow">DOMINGO · 06 DEZ · 18:00</div>
      <h2 class="titulo-escala sm">${esc(culto(EXEMPLO.cultoId).nome)}</h2>
      <div class="resumo3">
        <div class="r-ok"><b>${ok}</b><small>Confirmados</small></div>
        <div class="r-pend"><b>${pend}</b><small>Pendentes</small></div>
        <div class="r-nao"><b>${nao}</b><small>Não podem</small></div>
      </div>
      <div class="prog" aria-hidden="true"><i style="width:${pct(ok)};background:var(--ok)"></i><i style="width:${pct(pend)};background:var(--border-color)"></i><i style="width:${pct(nao)};background:var(--danger)"></i></div>
      <div class="secao">Presença da equipe</div>
      <div class="card lista">${lista.map(linhaConfirmacao).join('')}</div>
      <div class="secao">Por música</div>
      <p class="dica">A visão "conheço / não conheço" por música continua como hoje, logo abaixo.</p>
    </div>`;
}

// ── Músico: indisponibilidades ─────────────────────────────────────
function telaIndisponibilidades() {
  const pedro = membro(5);
  const exemplo = S.indisp[0];
  return `${statusBar()}
    <div class="appbar"><button class="icon-btn" data-a="irPara" data-id="musico" aria-label="Voltar">${mi('arrow_back')}</button><h1 class="appbar-titulo">Minhas indisponibilidades</h1></div>
    <div class="conteudo" id="conteudo">
      <div class="banner info">${mi('info')}<span>Informe só os dias em que <b>não</b> poderá tocar. Nos outros, você aparece como disponível para o ministro.</span></div>
      <div class="secao">Próximos períodos</div>
      ${S.indisp.length
        ? `<div class="card lista">${S.indisp.map((p, i) => `<div class="linha">${iconeLinha('event_busy')}<span class="linha-txt"><b>${fmtChip(p.de)} → ${fmtChip(p.ate)}</b><small>${esc(p.motivo || 'Sem motivo')}</small></span>
            <button class="icon-btn sm perigo" data-a="removerIndisp" data-i="${i}" aria-label="Remover período">${mi('delete')}</button></div>`).join('')}</div>`
        : '<p class="vazio">Nenhum período cadastrado. Você está disponível em todas as datas.</p>'}
      <button class="btn btn-sec cheio mt" data-a="abrirSheet" data-tipo="novaIndisp">${mi('add')} Adicionar período</button>
      ${exemplo ? `<div class="secao">Como o ministro vê em ${fmtCurta(exemplo.de)}</div>
      <div class="card lista"><div class="linha membro apagado">${avatar(pedro)}<span class="linha-txt"><b>${esc(pedro.nome)}</b>
        <small><span class="badge perigo">${mi('event_busy', 'xs')} Indisponível · ${esc(exemplo.motivo || 'sem motivo')}</span></small></span><span class="check">${mi('add')}</span></div></div>
      <p class="dica">Se o ministro tentar escalar você nesses dias, ele recebe um aviso (não é bloqueio).</p>` : ''}
    </div>`;
}

// ── Fase 2: parâmetros da geração automática ───────────────────────
function numero(rotulo, valor, grupo, chave, min, max) {
  const botao = (delta, icone, rotuloBotao) =>
    `<button data-a="gNum" data-grupo="${grupo}" data-k="${chave}" data-d="${delta}" data-min="${min}" data-max="${max}" aria-label="${rotuloBotao}">${mi(icone)}</button>`;
  return `<div class="stepper-n"><span>${rotulo}</span><span class="num">${botao(-1, 'remove', 'Menos')}<b>${valor}</b>${botao(1, 'add', 'Mais')}</span></div>`;
}
function telaGerar() {
  const g = S.gerar;
  const c = culto(g.cultoId);
  const vagas = FUNCOES.reduce((soma, f) => soma + (g.vagas[f] || 0), 0);
  const qtdMusicas = Object.values(g.momentos).reduce((soma, n) => soma + n, 0);
  const estrategiasEquipe = [
    ['equilibrada', 'Equilibrada', 'Distribui as escalas: prioriza quem tocou menos no período.'],
    ['rodizio', 'Rodízio', 'Prioriza quem está há mais tempo sem tocar.'],
    ['manter', 'Manter base', 'Usa a equipe da última escala deste culto e só troca quem estiver indisponível.'],
  ];
  const estrategiasMusicas = [
    ['rodizio', 'Rodízio', 'Evita repetição: prioriza músicas que não são tocadas há mais tempo.'],
    ['populares', 'Mais tocadas', 'Prioriza as músicas que a igreja mais canta.'],
    ['equilibrio', 'Equilíbrio', 'Mistura músicas conhecidas com outras que não aparecem há algum tempo.'],
  ];
  const eq = estrategiasEquipe.find(x => x[0] === g.estrategiaEquipe);
  const mu = estrategiasMusicas.find(x => x[0] === g.estrategiaMusicas);
  const segmento = (lista, chave, atual) =>
    `<div class="seg">${lista.map(([valor, rotulo]) => `<button class="${atual === valor ? 'on' : ''}" data-a="gEstrategia" data-k="${chave}" data-v="${valor}">${rotulo}</button>`).join('')}</div>`;
  return `${statusBar()}
    <div class="appbar"><button class="icon-btn" data-a="irPara" data-id="repertorios" aria-label="Voltar">${mi('arrow_back')}</button><h1 class="appbar-titulo">Gerar escala automática</h1></div>
    <div class="conteudo" id="conteudo">
      <div class="secao primeira">Culto</div>
      <div class="chips">${CULTOS.map(cc => `<button class="chip ${g.cultoId === cc.id ? 'on' : ''}" data-a="gCulto" data-id="${cc.id}">${esc(cc.nome)}</button>`).join('')}</div>
      <div class="secao">Data</div>
      <div class="chips">${proximasDatas(c, 3).map(d => `<button class="chip ${g.data === d ? 'on' : ''}" data-a="gData" data-d="${d}">${fmtChip(d)}</button>`).join('')}</div>
      <p class="dica">${c.horario}–${c.horarioFim}, do tipo de culto.</p>
      <div class="card lista">
        <button class="exp" data-a="gAbrir" data-k="equipe">${iconeLinha('groups')}<span class="linha-txt"><b>Equipe</b><small>${eq[1]} · ${plural(vagas, 'vaga', 'vagas')}</small></span>${mi(g.abertos.equipe ? 'expand_less' : 'expand_more', 'muted')}</button>
        ${g.abertos.equipe ? `<div class="exp-corpo">${segmento(estrategiasEquipe, 'estrategiaEquipe', g.estrategiaEquipe)}<p class="seg-dica">${eq[2]}</p>
          ${FUNCOES.map(f => numero(`${mi(ICONE_FUNCAO[f], 'sm')} ${f}`, g.vagas[f] || 0, 'vagas', f, 0, 4)).join('')}</div>` : ''}
        <button class="exp" data-a="gAbrir" data-k="musicas">${iconeLinha('library_music')}<span class="linha-txt"><b>Sugerir músicas</b><small>${plural(qtdMusicas, 'música', 'músicas')} · ${mu[1]}</small></span>${mi(g.abertos.musicas ? 'expand_less' : 'expand_more', 'muted')}</button>
        ${g.abertos.musicas ? `<div class="exp-corpo">${segmento(estrategiasMusicas, 'estrategiaMusicas', g.estrategiaMusicas)}<p class="seg-dica">${mu[2]}</p>
          ${Object.keys(g.momentos).map(mo => numero(mo, g.momentos[mo], 'momentos', mo, 0, 5)).join('')}
          ${numero('Não repetir das últimas (semanas)', g.evitarSemanas, '', 'evitarSemanas', 0, 8)}</div>` : ''}
      </div>
      <div class="card lista">
        <div class="linha">${iconeLinha('history')}<span class="linha-txt"><b>Período de análise</b><small>Meses de histórico considerados</small></span>
          <select class="mini-select" data-ch="periodo" aria-label="Período de análise">${[1, 3, 6, 12].map(n => `<option value="${n}" ${g.periodo === n ? 'selected' : ''}>${plural(n, 'mês', 'meses')}</option>`).join('')}</select></div>
        <button class="linha" data-a="gPadrao"><span class="linha-txt"><b>Salvar como padrão do ministério</b><small>Para o ${esc(c.nome)}</small></span><span class="caixa ${g.padrao ? 'on' : ''}">${g.padrao ? mi('check') : ''}</span></button>
      </div>
      <p class="dica">Nada é salvo agora: você revisa e pode trocar tudo antes de enviar para aprovação.</p>
    </div>
    <div class="barra"><button class="btn btn-pri cheio" data-a="gerarEscala">${mi('auto_awesome')} Gerar escala</button></div>`;
}
function telaGerando() {
  const g = S.gerar;
  return `${statusBar()}
    <div class="gerando"><div class="spinner"></div><b>Montando a escala…</b>
      <div class="passos-g">
        <div>${mi('history', 'xs')} Analisando ${plural(g.periodo, 'mês', 'meses')} de histórico</div>
        <div>${mi('event_busy', 'xs')} Tirando indisponíveis e conflitos do dia</div>
        <div>${mi('library_music', 'xs')} Escolhendo músicas por momento</div>
        <div>${mi('groups', 'xs')} Distribuindo a equipe</div>
      </div>
    </div>`;
}
