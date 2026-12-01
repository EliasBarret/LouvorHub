'use strict';
/* Folhas inferiores (bottom sheets) e diálogos de confirmação. */

function sheetBase(titulo, corpo, rodape, opcoes = {}) {
  return `<div class="fundo ${opcoes.anim ? 'anim' : ''}" data-a="fecharSheet">
    <div class="sheet ${opcoes.alto ? 'alto' : ''}" data-a="noop" role="dialog" aria-modal="true" aria-label="${esc(titulo)}">
      <div class="alca"></div>
      <div class="sheet-cab"><h2>${esc(titulo)}</h2><button class="icon-btn" data-a="fecharSheet" aria-label="Fechar">${mi('close')}</button></div>
      <div class="sheet-corpo" id="sheet-corpo">${corpo}</div>
      ${rodape ? `<div class="sheet-rodape">${rodape}</div>` : ''}
    </div></div>`;
}
function folha(anim) {
  const folhas = {
    comecar: sheetComecar, copiar: sheetCopiar, paleta: sheetPaleta, buscarMusicas: sheetBuscarMusicas,
    equipeMusica: sheetEquipeMusica, recusa: sheetRecusa, substituir: sheetSubstituir, novaIndisp: sheetNovaIndisp,
    trocar: sheetTrocar, criterios: sheetCriterios,
  };
  const render = folhas[S.sheet.tipo];
  return render ? render(anim) : '';
}

// ── Como começar / copiar ──────────────────────────────────────────
function sheetComecar(anim) {
  const opcao = (acao, icone, titulo, texto) =>
    `<button class="opcao" data-a="${acao}">${iconeLinha(icone)}<span class="linha-txt"><b>${titulo}</b><small>${texto}</small></span>${mi('chevron_right', 'muted')}</button>`;
  const corpo = `<p class="dica">Como você quer montar a escala?</p>
    ${opcao('comecarZero', 'edit_note', 'Começar do zero', 'Detalhes, músicas e equipe em 4 passos')}
    ${opcao('comecarCopia', 'content_copy', 'Copiar uma escala anterior', 'Reaproveita equipe, paleta, horários e, se quiser, as músicas')}
    ${opcao('comecarAuto', 'auto_awesome', 'Gerar automaticamente <span class="badge info">Fase 2</span>', 'Sugere músicas e equipe pelo histórico; você revisa antes de enviar')}`;
  return sheetBase('Nova escala', corpo, '', { anim });
}
function sheetCopiar(anim) {
  const cp = S.copiar;
  const itens = [['equipe', 'Equipe', 'groups'], ['musicas', 'Músicas', 'library_music'], ['paleta', 'Paleta de cores', 'checkroom'], ['detalhes', 'Culto, horários e observações', 'event']];
  const corpo = `<div class="secao primeira">De qual escala?</div>
    ${ANTERIORES.map(a => {
      const pessoas = new Set(a.equipe.map(e => e.u)).size;
      return `<button class="opcao ${cp.id === a.id ? 'on' : ''}" data-a="escolherAnterior" data-id="${a.id}"><span class="radio ${cp.id === a.id ? 'on' : ''}"></span>
        <span class="linha-txt"><b>${esc(culto(a.cultoId).nome)}</b><small>${fmtChip(a.data)} · ${plural(a.musicas.length, 'música', 'músicas')} · ${plural(pessoas, 'pessoa', 'pessoas')} · ${a.modo === 'mesma' ? 'mesma equipe' : 'equipe por música'}</small></span></button>`;
    }).join('')}
    <div class="secao">O que copiar?</div>
    <div class="card lista">${itens.map(([chave, rotulo, icone]) => `<button class="linha" data-a="alternarCopia" data-k="${chave}">${iconeLinha(icone)}<span class="linha-txt"><b>${rotulo}</b></span><span class="caixa ${cp[chave] ? 'on' : ''}">${cp[chave] ? mi('check') : ''}</span></button>`).join('')}</div>
    <p class="dica">A data vem sugerida com a próxima ocorrência do culto. Quem estiver indisponível aparece na revisão.</p>`;
  return sheetBase('Copiar escala', corpo, `<button class="btn btn-pri cheio" data-a="confirmarCopia">${mi('content_copy')} Copiar e revisar</button>`, { anim });
}

// ── Paleta de cores ────────────────────────────────────────────────
function sheetPaleta(anim) {
  const paleta = S.w.paleta;
  const corpo = `<div class="secao primeira">Começar de</div>
    <div class="chips">${PALETAS.map((p, i) => `<button class="chip" data-a="usarPaleta" data-i="${i}">${pontosPaleta(p.itens)} ${esc(p.nome)}</button>`).join('')}
      ${paleta.length ? `<button class="chip" data-a="limparPaleta">${mi('block', 'xs')} Nenhuma</button>` : ''}</div>
    <div class="secao-linha"><div class="secao">Vestimentas <span class="muted">${paleta.length}</span></div><button class="btn-link" data-a="addVestimenta">${mi('add')} Adicionar</button></div>
    ${paleta.length ? '' : '<p class="vazio">Nenhuma vestimenta. Adicione uma (camisa, calça, vestido…).</p>'}
    ${paleta.map((v, i) => `<div class="card pad">
      <div class="vest-top"><label class="campo cheio"><span>Descrição</span><input class="input" id="in-vest-${i}" data-in="vestDesc" data-i="${i}" value="${esc(v.descricao)}" placeholder="Ex.: Camisa"></label>
        <button class="icon-btn perigo" data-a="removerVestimenta" data-i="${i}" aria-label="Remover vestimenta">${mi('delete')}</button></div>
      <div class="cores">${v.cores.map((cor, j) => `<span class="cor" style="background:${cor}" title="${esc(nomeCor(cor))}"><button class="cor-x" data-a="removerCor" data-i="${i}" data-j="${j}" aria-label="Remover ${esc(nomeCor(cor))}">${mi('close')}</button></span>`).join('')}
        <button class="cor cor-add ${S.paletaAberta === i ? 'on' : ''}" data-a="abrirCores" data-i="${i}" aria-label="Adicionar cor">${mi('add')}</button></div>
      ${S.paletaAberta === i ? `<div class="swatches">${SWATCHES.map(([cor, nome]) => `<button class="sw" style="background:${cor}" data-a="addCor" data-i="${i}" data-cor="${cor}" title="${nome}" aria-label="${nome}"></button>`).join('')}</div>` : ''}
    </div>`).join('')}`;
  return sheetBase('Paleta de cores', corpo, `<button class="btn btn-pri cheio" data-a="fecharSheet">${mi('check')} Salvar paleta</button>`, { anim, alto: true });
}

// ── Adicionar músicas ──────────────────────────────────────────────
function sheetBuscarMusicas(anim) {
  const termo = S.buscaMusica.trim().toLowerCase();
  let lista = MUSICAS.slice();
  if (termo) lista = lista.filter(m => `${m.titulo} ${m.artista}`.toLowerCase().includes(termo));
  else if (S.abaMusicas === 'sugestoes') lista = lista.filter(m => m.semanas === null || m.semanas >= 3).sort((a, b) => (b.semanas ?? 0) - (a.semanas ?? 0));
  else if (S.abaMusicas === 'recentes') lista = lista.filter(m => m.semanas !== null && m.semanas <= 4).sort((a, b) => a.semanas - b.semanas);
  else lista.sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR'));
  const escolhidas = new Set(S.w.musicas.map(m => m.id));
  const dicas = { sugestoes: 'Não tocadas há mais tempo.', recentes: 'Tocadas nas últimas 4 semanas: cuidado com repetição.', todas: 'Catálogo completo.' };
  const corpo = `
    <div class="busca">${mi('search')}<input id="in-busca" data-in="busca" value="${esc(S.buscaMusica)}" placeholder="Buscar música ou artista" aria-label="Buscar música"></div>
    ${termo ? '' : `<div class="abas">${[['sugestoes', 'Sugestões'], ['recentes', 'Recentes'], ['todas', 'Todas']].map(([k, rotulo]) => `<button class="aba ${S.abaMusicas === k ? 'on' : ''}" data-a="abaMusicas" data-k="${k}">${rotulo}</button>`).join('')}</div>
      <p class="dica">${dicas[S.abaMusicas]}</p>`}
    ${lista.length ? `<div class="card lista">${lista.map(m => {
      const sel = escolhidas.has(m.id);
      return `<button class="linha" data-a="toggleMusica" data-id="${m.id}" aria-pressed="${sel}">
        <span class="row-ic ${sel ? 'on' : ''}">${mi(sel ? 'check' : 'music_note')}</span>
        <span class="linha-txt"><b>${esc(m.titulo)}</b><small>${esc(m.artista)} · Tom ${m.tom} · ${esc(m.tipos.join(', '))}</small><small>${badgeUso(m)}</small></span>
        ${mi(sel ? 'remove_circle_outline' : 'add_circle_outline', 'acao-ic')}</button>`;
    }).join('')}</div>` : '<p class="vazio">Nenhuma música encontrada.</p>'}`;
  const n = S.w.musicas.length;
  return sheetBase('Adicionar músicas', corpo, `<button class="btn btn-pri cheio" data-a="fecharSheet">${mi('check')} Concluir · ${plural(n, 'música', 'músicas')}</button>`, { anim, alto: true });
}

// ── Equipe de uma música (modo "por música") ───────────────────────
function sheetEquipeMusica(anim) {
  const w = S.w;
  const id = S.sheet.id;
  const i = w.musicas.findIndex(ms => ms.id === id);
  const eq = w.porMusica[id] || [];
  const corpo = `<div class="chips">
      <button class="chip sm" data-a="copiarAnterior" ${i === 0 ? 'disabled' : ''}>${mi('content_copy', 'xs')} Copiar da anterior</button>
      <button class="chip sm" data-a="aplicarProximas" ${i === w.musicas.length - 1 ? 'disabled' : ''}>${mi('playlist_add_check', 'xs')} Aplicar às próximas</button>
    </div>
    ${resumoEquipe(eq, 'membroMusica', false)}
    ${seletorMembros(eq, 'membroMusica')}`;
  return sheetBase(`${i + 1}. ${musica(id).titulo}`, corpo, `<button class="btn btn-pri cheio" data-a="fecharSheet">${mi('check')} Concluir</button>`, { anim, alto: true });
}

// ── Músico recusa ──────────────────────────────────────────────────
function sheetRecusa(anim) {
  const motivos = ['Viagem', 'Trabalho', 'Saúde', 'Compromisso familiar', 'Outro'];
  const corpo = `<p class="dica">${MINISTRO} será avisado e poderá chamar um substituto. O motivo é opcional.</p>
    <div class="chips">${motivos.map(m => `<button class="chip ${S.musico.motivo === m ? 'on' : ''}" data-a="motivoRecusa" data-v="${m}">${m}</button>`).join('')}</div>
    <label class="campo"><span>Quer explicar? (opcional)</span><textarea class="input area" id="in-obs-recusa" data-in="obsRecusa" placeholder="Ex.: plantão no hospital">${esc(S.musico.obs)}</textarea></label>`;
  return sheetBase('Não poderá participar?', corpo, `<button class="btn btn-perigo cheio" data-a="confirmarRecusa">${mi('send')} Enviar resposta</button>`, { anim });
}

// ── Ministro substitui quem recusou ────────────────────────────────
function sheetSubstituir(anim) {
  const x = S.conf[S.sheet.i];
  const sai = membro(x.u);
  const candidatos = MEMBROS
    .filter(m => m.funcoes.includes(x.f) && !S.conf.some(c => c.u === m.id))
    .map(m => ({ m, st: statusMembro(m, EXEMPLO.data) }))
    .sort((a, b) => (a.st.tipo === 'ok' ? 0 : 1) - (b.st.tipo === 'ok' ? 0 : 1) || a.m.vezes - b.m.vezes);
  const linha = ({ m, st }) => st.tipo === 'ok'
    ? `<button class="linha" data-a="substituir" data-u="${m.id}">${avatar(m)}<span class="linha-txt"><b>${esc(m.nome)}</b><small><span class="badge ok">Disponível</span> ${plural(m.vezes, 'escala', 'escalas')} em 3 meses</small></span>${mi('chevron_right', 'muted')}</button>`
    : `<div class="linha membro apagado">${avatar(m)}<span class="linha-txt"><b>${esc(m.nome)}</b><small><span class="badge ${st.tipo === 'indisp' ? 'perigo' : 'warn'}">${esc(st.texto)}</span></small></span></div>`;
  const corpo = `<p class="dica">Quem toca <b>${esc(x.f)}</b>, disponíveis primeiro. A pessoa escolhida entra em todas as músicas de ${esc(primeiroNome(sai.nome))} e recebe o pedido de presença.</p>
    ${candidatos.length ? `<div class="card lista">${candidatos.map(linha).join('')}</div>` : '<p class="vazio">Ninguém mais toca este instrumento.</p>'}`;
  return sheetBase(`Substituir ${primeiroNome(sai.nome)}`, corpo, '', { anim });
}

// ── Nova indisponibilidade ─────────────────────────────────────────
function sheetNovaIndisp(anim) {
  const n = S.novaIndisp;
  const corpo = `<div class="grid2">
      <label class="campo primeira"><span>De</span><input class="input" type="date" id="in-de" data-ch="indDe" value="${n.de}"></label>
      <label class="campo primeira"><span>Até</span><input class="input" type="date" id="in-ate" data-ch="indAte" value="${n.ate}"></label>
    </div>
    <div class="secao">Motivo (opcional)</div>
    <div class="chips">${['Férias', 'Viagem', 'Trabalho', 'Saúde', 'Outro'].map(m => `<button class="chip ${n.motivo === m ? 'on' : ''}" data-a="motivoIndisp" data-v="${m}">${m}</button>`).join('')}</div>
    <p class="dica">O motivo aparece só para ministro e pastor.</p>`;
  return sheetBase('Não poderei tocar', corpo, `<button class="btn btn-pri cheio" data-a="salvarIndisp">${mi('check')} Salvar período</button>`, { anim });
}

// ── Fase 2: trocar item sugerido e critérios ───────────────────────
function sheetTrocar(anim) {
  const { item, id } = S.sheet;
  const w = S.w;
  const g = S.gerar;
  if (item === 'musica') {
    const ms = w.musicas.find(x => x.id === id);
    if (!ms) return '';
    const usadas = new Set(w.musicas.map(x => x.id));
    const alternativas = MUSICAS
      .filter(m => !usadas.has(m.id) && m.tipos.includes(ms.momento))
      .map(m => ({ m, nota: pontuarMusica(m, g) }))
      .sort((a, b) => b.nota - a.nota).slice(0, 4);
    const corpo = `<p class="dica">Momento <b>${esc(ms.momento)}</b>. Atual: <b>${esc(musica(id).titulo)}</b>.</p>
      <div class="secao">Próximas melhores opções</div>
      ${alternativas.length ? `<div class="card lista">${alternativas.map(({ m }) => `<button class="linha" data-a="escolherAlternativa" data-id="${m.id}">${iconeLinha('music_note')}
        <span class="linha-txt"><b>${esc(m.titulo)}</b><small>${esc(m.artista)} · Tom ${m.tom} ${badgeUso(m)}</small><small class="motivo">${esc(motivosMusica(m, g).join(' · '))}</small></span>${mi('swap_horiz', 'acao-ic')}</button>`).join('')}</div>`
        : '<p class="vazio">Sem outras músicas para este momento.</p>'}`;
    return sheetBase('Trocar música', corpo, '', { anim });
  }
  const e = w.equipe.find(x => x.u === id);
  if (!e) return '';
  const base = equipeBaseDoCulto(w.cultoId);
  const candidatos = MEMBROS
    .filter(m => m.funcoes.includes(e.f) && !w.equipe.some(x => x.u === m.id))
    .map(m => ({ m, st: statusMembro(m, w.data), nota: pontuarMembro(m, g, base) }))
    .sort((a, b) => (a.st.tipo === 'ok' ? 0 : 1) - (b.st.tipo === 'ok' ? 0 : 1) || b.nota - a.nota);
  const corpo = `<p class="dica">${esc(e.f)} · atual: <b>${esc(membro(id).nome)}</b>.</p>
    ${candidatos.length ? `<div class="card lista">${candidatos.map(({ m, st }) => st.tipo === 'ok'
      ? `<button class="linha" data-a="escolherAlternativa" data-id="${m.id}">${avatar(m)}<span class="linha-txt"><b>${esc(m.nome)}</b><small class="motivo">${esc(motivosMembro(m, g).join(' · '))}</small></span>${mi('swap_horiz', 'acao-ic')}</button>`
      : `<div class="linha membro apagado">${avatar(m)}<span class="linha-txt"><b>${esc(m.nome)}</b><small><span class="badge ${st.tipo === 'indisp' ? 'perigo' : 'warn'}">${esc(st.texto)}</span></small></span></div>`).join('')}</div>`
      : '<p class="vazio">Ninguém mais toca este instrumento.</p>'}`;
  return sheetBase(`Trocar ${e.f.toLowerCase()}`, corpo, '', { anim });
}
function sheetCriterios(anim) {
  const g = S.gerar;
  const rotuloEquipe = { equilibrada: 'Equilibrada', rodizio: 'Rodízio', manter: 'Manter base' }[g.estrategiaEquipe];
  const rotuloMusicas = { rodizio: 'Rodízio', populares: 'Mais tocadas', equilibrio: 'Equilíbrio' }[g.estrategiaMusicas];
  const corpo = `<div class="card lista">
      <div class="linha">${iconeLinha('history')}<span class="linha-txt"><b>Histórico</b><small>Últimos ${plural(g.periodo, 'mês', 'meses')} de escalas desta igreja</small></span></div>
      <div class="linha">${iconeLinha('library_music')}<span class="linha-txt"><b>Músicas · ${rotuloMusicas}</b><small>Por momento, sem repetir as tocadas nas últimas ${g.evitarSemanas} semanas, com bônus para as que a equipe marcou "conheço"</small></span></div>
      <div class="linha">${iconeLinha('groups')}<span class="linha-txt"><b>Equipe · ${rotuloEquipe}</b><small>Por vaga; ignora indisponíveis e quem já está em outro culto no dia; considera escalas e recusas no período</small></span></div>
    </div>
    <p class="dica">Pontuação simples e explicável, calculada no servidor. Nenhum dado vai para serviços externos.</p>`;
  return sheetBase('Critérios usados', corpo, `<button class="btn btn-sec cheio" data-a="irPara" data-id="gerar">${mi('tune')} Ajustar parâmetros</button>`, { anim });
}

// ── Diálogos ───────────────────────────────────────────────────────
function dialogo(anim) {
  const d = S.dialog;
  let html = '';
  if (d.tipo === 'indisp') {
    const m = membro(d.u);
    const st = statusMembro(m, S.w.data);
    html = `<div class="dialogo-ic">${mi('event_busy')}</div><h3>${esc(primeiroNome(m.nome))} está indisponível</h3>
      <p>${esc(m.nome)} informou: <b>${esc(st.texto.replace('Indisponível · ', ''))}</b>. Escalar mesmo assim? Pode ter sido combinado fora do app.</p>
      <div class="acoes"><button class="btn btn-sec sm" data-a="fecharDialogo">Cancelar</button><button class="btn btn-pri sm" data-a="confirmarIndisp">Escalar mesmo assim</button></div>`;
  } else if (d.tipo === 'enviarComAlertas') {
    html = `<div class="dialogo-ic">${mi('report')}</div><h3>Enviar com ${plural(d.n, 'pendência', 'pendências')}?</h3>
      <p>Há itens importantes na revisão, como pessoa indisponível ou música sem equipe. O pastor verá os mesmos avisos.</p>
      <div class="acoes"><button class="btn btn-sec sm" data-a="fecharDialogo">Revisar</button><button class="btn btn-pri sm" data-a="enviarMesmoAssim">Enviar mesmo assim</button></div>`;
  } else if (d.tipo === 'sair') {
    html = `<div class="dialogo-ic">${mi('save')}</div><h3>Sair da nova escala?</h3>
      <p>O rascunho fica salvo neste aparelho. Você pode continuar depois pelo botão "Nova escala".</p>
      <div class="acoes"><button class="btn btn-sec sm" data-a="fecharDialogo">Continuar editando</button><button class="btn btn-pri sm" data-a="confirmarSaida">Sair</button></div>`;
  }
  return `<div class="fundo centro ${anim ? 'anim' : ''}" data-a="fecharDialogo"><div class="dialogo" data-a="noop" role="alertdialog" aria-modal="true">${html}</div></div>`;
}
