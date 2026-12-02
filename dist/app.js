'use strict';

const events = [
  { id: 'ceramica', name: 'Cerâmica sem pressa', type: 'Cultura', place: 'atelie', image: 'clay', date: 'Sáb., 5 dez. · 10h', audience: 'Adultos · até 10 pessoas · gratuito', tags: ['Entrada sem degrau', 'Ambiente tranquilo', 'Instruções escritas'], description: 'Encontro para experimentar a modelagem em argila, com instruções em etapas e liberdade para fazer pausas.', session: 'Sem música durante a oficina. A atividade pode ser feita sentada. Instruções escritas disponíveis.', group: 'criativos' },
  { id: 'esporte', name: 'Esporte no parque', type: 'Esporte', place: 'quadra', image: 'sport', date: 'Dom., 6 dez. · 9h', audience: 'A partir de 16 anos · gratuito', tags: ['Entrada sem degrau', 'Banheiro acessível'], description: 'Uma manhã de jogos cooperativos com regras ajustáveis e rodadas curtas. A equipe combina as adaptações com o grupo antes de cada jogo.', session: 'Quadra aberta, com som da rua e pausas entre as rodadas. Familiares podem acompanhar.', group: 'movimento' },
  { id: 'leitura', name: 'Clube de leitura de sábado', type: 'Convivência', place: 'biblioteca', image: 'books', date: 'Sáb., 12 dez. · 15h', audience: 'Adultos · até 12 pessoas · gratuito', tags: ['Ambiente tranquilo', 'Instruções escritas'], description: 'Uma leitura curta abre a conversa. É possível ouvir, falar ou contribuir por escrito durante o encontro.', session: 'Sala reservada, luz indireta e horários de pausa combinados. O resumo do texto é disponibilizado antes do encontro.', group: 'leitores' }
];

const places = [
  { id: 'atelie', name: 'Ateliê do Bairro', area: 'Vila Mariana', x: 59, y: 69, physical: 'Entrada sem degrau e mesas em duas alturas. Banheiro acessível ainda não informado.', sensory: 'Sala sem música durante a oficina. Há um pátio para pausas.', safety: 'Equipe de apoio presente durante a atividade.' },
  { id: 'quadra', name: 'Quadra do Bosque', area: 'Pinheiros', x: 23, y: 47, physical: 'Acesso por rampa e banheiro acessível junto à entrada. Piso regular até a quadra.', sensory: 'Espaço aberto e iluminado pelo sol, com ruído variável de rua e de outras atividades.', safety: 'Quadra demarcada, com pausas para água e área lateral de descanso.' },
  { id: 'biblioteca', name: 'Biblioteca da Praça', area: 'Santana', x: 68, y: 23, physical: 'Porta larga e elevador até a sala. Medidas das portas internas ainda não informadas.', sensory: 'Sala reservada com luz indireta. Circulação mais movimentada no saguão.', safety: 'Balcão de atendimento próximo à entrada.' }
];

const groups = [
  { id: 'criativos', name: 'Mãos Criativas', label: 'Cultura', desc: 'Cerâmica, desenho e outras formas de criar em grupo, cada pessoa no seu ritmo.' },
  { id: 'movimento', name: 'Movimento Junto', label: 'Esporte', desc: 'Jogos, movimento e adaptações combinadas com quem está participando.' },
  { id: 'leitores', name: 'Leitura em Roda', label: 'Convivência', desc: 'Encontros para ouvir, conversar ou compartilhar uma leitura por escrito.' }
];

const samplePosts = [
  { id: 'exemplo1', author: 'Leitura em Roda · exemplo', body: 'Nos encontros, deixamos algumas cadeiras perto da porta para quem prefere fazer pausas. Que outras condições ajudam você a decidir se vai a uma atividade?' },
  { id: 'exemplo2', author: 'Mãos Criativas · exemplo', body: 'Que tal uma pequena lista de materiais e etapas antes da oficina? Vamos experimentar isso no próximo encontro fictício.' }
];

const KEY = 'ponto-em-comum-demo-v1';
const fresh = { saved: [], interest: [], joined: [], places: [], notes: [], posts: [], replies: [], reports: [], blocked: [], profile: {}, preferences: {} };
let data = structuredClone(fresh);
try { data = { ...data, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch {}
let storageReady = true;
const main = document.querySelector('main');
const dialog = document.querySelector('dialog');
const statusBox = document.querySelector('.toast');
const filters = { search: '', type: '', access: '' };
const routes = ['descobrir', 'mapa', 'comunidade', 'salvos', 'perfil'];
let page = 'descobrir';
let currentPlace = 'atelie';
let toastTimer;
let dialogTrigger;
let afterClose;

function save(message) {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { storageReady = false; }
  applyPreferences();
  announce(message + (storageReady ? '' : ' O navegador permite manter as alterações apenas enquanto esta aba estiver aberta.'));
}

function announce(message) {
  clearTimeout(toastTimer);
  statusBox.textContent = message;
  toastTimer = setTimeout(() => { statusBox.textContent = ''; }, 4500);
}

function safe(value = '') {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function normalize(value) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
}

function tagList(values) {
  return '<div class="tags">' + values.map(value => '<span class="tag">' + safe(value) + '</span>').join('') + '</div>';
}

function heading(title, copy) {
  return '<div class="page-head"><h1>' + title + '</h1><p>' + copy + '</p></div>';
}

function demoNote() {
  return '<p class="demo-note"><strong>Demonstração do Hackathon.</strong> As atividades, os locais e os perfis são fictícios. As interações ficam neste navegador.</p>';
}

function activityCard(event) {
  const place = places.find(item => item.id === event.place);
  const isSaved = data.saved.includes(event.id);
  return '<article class="card"><div class="card-top"><div class="card-photo ' + event.image + '" aria-hidden="true"></div>' +
    '<button type="button" class="icon-button save" data-action="save" data-id="' + event.id + '" aria-label="Salvar ' + safe(event.name) + '" aria-pressed="' + isSaved + '"><span aria-hidden="true">' + (isSaved ? '♥' : '♡') + '</span></button></div>' +
    '<div class="card-body"><p class="category">' + event.type + '</p><h3>' + event.name + '</h3>' +
    '<p class="muted">' + event.date + '<br>' + place.area + ' · São Paulo</p>' + tagList(event.tags) +
    '<div class="actions"><button class="button secondary" data-action="event" data-id="' + event.id + '" aria-label="Ver detalhes de ' + event.name + '">Ver detalhes</button></div></div></article>';
}

function discovery() {
  main.innerHTML = '<section class="hero" aria-labelledby="hero-title"><div class="hero-copy">' +
    '<p class="eyebrow">Comunidade inclusiva</p><h1 id="hero-title">Seu próximo<br>encontro <em>começa aqui.</em></h1>' +
    '<p>Descubra atividades, encontre pessoas com interesses em comum e saiba como é o espaço antes de ir.</p>' +
    '<button class="button light" data-action="explore">Explorar atividades</button></div><div class="hero-photo" aria-hidden="true"></div></section>' +
    '<section id="atividades" aria-labelledby="activity-title"><div class="section-head"><div><h2 id="activity-title" tabindex="-1">Atividades para descobrir</h2>' +
    '<p>Escolha o que gosta e as condições que importam para você.</p></div><span class="location">⌖ São Paulo, SP</span></div>' +
    '<form id="filters" class="filters" role="search" aria-label="Filtrar atividades"><div class="filter-grid">' +
    '<label class="field">Buscar atividade<input type="search" name="search" placeholder="Ex.: cerâmica ou leitura" value="' + safe(filters.search) + '"></label>' +
    '<label class="field">Interesse<select name="type"><option value="">Todos os interesses</option>' + options(['Cultura', 'Esporte', 'Convivência'], filters.type) + '</select></label>' +
    '<label class="field">Condição de acesso<select name="access"><option value="">Todas as condições</option>' + options(['Entrada sem degrau', 'Ambiente tranquilo', 'Banheiro acessível', 'Instruções escritas'], filters.access) + '</select></label></div></form>' +
    '<div class="results-meta"><p id="result-count" role="status"></p><button class="text-button" data-action="reset" hidden>Limpar filtros</button></div><div id="results" class="cards"></div></section>' + demoNote();
  renderResults();
}

function options(values, selected) {
  return values.map(value => '<option' + (value === selected ? ' selected' : '') + '>' + safe(value) + '</option>').join('');
}

function renderResults() {
  const term = normalize(filters.search);
  const matches = events.filter(event => {
    const place = places.find(item => item.id === event.place);
    const treatment = [event.name, event.type, place.name, place.area, ...event.tags].join(' ');
    return (!term || normalize(treatment).includes(term)) &&
      (!filters.type || filters.type === event.type) &&
      (!filters.access || event.tags.includes(filters.access));
  });
  main.querySelector('#result-count').textContent = matches.length === 1 ? '1 atividade encontrada' : matches.length + ' atividades encontradas';
  main.querySelector('[data-action="reset"]').hidden = !Object.values(filters).some(Boolean);
  main.querySelector('#results').innerHTML = matches.length ? matches.map(activityCard).join('') :
    '<div class="panel empty"><h3>Nenhuma atividade corresponde aos filtros</h3><p>Tente buscar por outro interesse ou condição de acesso.</p></div>';
}

function savedPage() {
  const matches = events.filter(event => data.saved.includes(event.id) || data.interest.includes(event.id));
  main.innerHTML = heading('Atividades salvas', 'Reveja favoritos e atividades em que você demonstrou interesse.') +
    (matches.length ? '<div class="cards">' + matches.map(activityCard).join('') + '</div>' :
    '<div class="panel empty"><h2>Sua lista está vazia</h2><p>Use o coração nas atividades que deseja rever.</p><a class="button" href="#descobrir">Descobrir atividades</a></div>') + demoNote();
}

function facts(place) {
  const entries = [
    ['Acesso físico', place.physical],
    ['Ambiente sensorial', place.sensory],
    ['Estrutura e apoio', place.safety]
  ];
  return '<dl class="facts">' + entries.map(([label, value]) => '<div><dt>' + label + '</dt><dd>' + safe(value || 'Ainda não informado.') + '</dd></div>').join('') + '</dl>';
}

function mapPage() {
  const allPlaces = [...places, ...data.places];
  const selected = allPlaces.find(item => item.id === currentPlace) || allPlaces[0];
  currentPlace = selected.id;
  const notes = data.notes.filter(note => note.place === selected.id);
  const markers = places.map((item, index) => '<button class="map-pin" style="left:' + item.x + '%;top:' + item.y + '%" data-action="place" data-id="' + item.id + '" aria-label="Local ' + (index + 1) + ', ' + item.name + '" aria-pressed="' + (selected.id === item.id) + '">' + (index + 1) + '</button>').join('');
  const placeList = allPlaces.map((item, index) => '<li class="place-item' + (selected.id === item.id ? ' selected' : '') + '"><button class="text-button" data-action="place" data-id="' + item.id + '" aria-pressed="' + (selected.id === item.id) + '">' + (index < places.length ? (index + 1) + '. ' : '') + safe(item.name) + '</button><br><span class="muted">' + safe(item.area) + '</span></li>').join('');
  main.innerHTML = heading('Mapa de acessibilidade', 'Consulte as condições de cada espaço e registre suas observações.') +
    '<div class="page-columns"><div><div class="map" role="group" aria-label="Mapa esquemático com três locais fictícios de São Paulo">' + markers + '<span class="map-label">Mapa ilustrativo · sem escala</span></div>' +
    '<section class="panel" style="margin-top:1rem"><h2>Locais de exemplo</h2><ul class="place-list">' + placeList + '</ul><div class="actions"><button class="button secondary" data-action="new-place">Adicionar local fictício</button></div></section></div>' +
    '<section class="panel"><h2 id="place-title" tabindex="-1">' + safe(selected.name) + '</h2><p class="muted">' + safe(selected.area) + ' · ' + (places.includes(selected) ? 'informação simulada' : 'contribuição local') + '</p>' + facts(selected) +
    '<h3>Observações da comunidade</h3>' + (notes.length ? '<ul class="post-list">' + notes.map(note => '<li class="post-item"><strong>' + safe(note.category) + '</strong><p>' + safe(note.body) + '</p><small>Observação local · ' + safe(note.date) + '</small></li>').join('') + '</ul>' : '<p class="muted">Ainda não há observações nesta demonstração.</p>') +
    '<div class="actions"><button class="button" data-action="note">Adicionar observação</button></div></section></div>' + demoNote();
}

function communityPage() {
  const shown = [...data.posts, ...samplePosts].filter(post => !data.blocked.includes(post.author));
  main.innerHTML = heading('Comunidade', 'Participe de um grupo por interesse e compartilhe experiências de convivência e acesso.') +
    '<section aria-labelledby="groups-title"><div class="section-head"><h2 id="groups-title">Grupos por interesse</h2></div><div class="cards">' +
    groups.map(group => {
      const joined = data.joined.includes(group.id);
      const event = events.find(item => item.group === group.id);
      return '<article class="panel card-body"><p class="category">' + group.label + '</p><h3>' + group.name + '</h3><p class="muted">' + group.desc + '</p>' +
        '<button class="text-button" data-action="event" data-id="' + event.id + '">Ver atividade do grupo</button><div class="actions"><button class="button secondary" data-action="join" data-id="' + group.id + '" aria-pressed="' + joined + '">' + (joined ? 'Sair do grupo' : 'Participar do grupo') + '</button></div></article>';
    }).join('') + '</div></section>' +
    '<section class="panel posts" aria-labelledby="forum-title"><div class="section-head" style="margin-top:0"><div><h2 id="forum-title" tabindex="-1">Troca de experiências</h2><p>Compartilhe ideias respeitando a privacidade de outras pessoas.</p></div><button class="button" data-action="new-post">Escrever publicação</button></div>' +
    (shown.length ? '<ol class="post-list">' + shown.map(postCard).join('') + '</ol>' : '<p class="muted">Nenhuma publicação visível.</p>') + '</section>' + demoNote();
}

function postCard(post) {
  const replies = data.replies.filter(reply => reply.post === post.id && !data.blocked.includes(reply.author));
  const reported = data.reports.some(report => report.post === post.id);
  return '<li class="post-item"><strong>' + safe(post.author) + '</strong><p>' + safe(post.body) + '</p>' +
    (replies.length ? '<ul class="replies" aria-label="Respostas">' + replies.map(reply => '<li><strong>' + safe(reply.author) + '</strong><p>' + safe(reply.body) + '</p></li>').join('') + '</ul>' : '') +
    '<button class="text-button" data-action="reply" data-id="' + post.id + '">Responder</button>' +
    '<button class="text-button" data-action="report" data-id="' + post.id + '"' + (reported ? ' disabled' : '') + '>' + (reported ? 'Denúncia registrada' : 'Denunciar') + '</button>' +
    (samplePosts.includes(post) ? '<button class="text-button" data-action="block" data-id="' + post.id + '">Ocultar autor</button>' : '') + '</li>';
}

function profilePage() {
  const profile = data.profile;
  main.innerHTML = heading('Meu perfil de demonstração', 'Use um apelido e explore preferências. Os dados ficam neste navegador.') +
    '<section class="panel profile"><form class="fields" data-form="profile"><label class="field">Apelido <small>Opcional. Evite seu nome completo.</small><input name="name" maxlength="35" value="' + safe(profile.name) + '"></label>' +
    '<label class="field">Interesses <small>Opcional. Ex.: leitura, esportes, música.</small><input name="interests" maxlength="120" value="' + safe(profile.interests) + '"></label>' +
    '<label class="field">Região <small>Opcional. Informe apenas cidade ou bairro fictício.</small><input name="region" maxlength="55" value="' + safe(profile.region) + '"></label><div class="actions"><button class="button" type="submit">Salvar perfil</button>' +
    '<button class="button secondary" type="button" data-action="settings">Preferências de acessibilidade</button>' +
    '<button class="button secondary danger" type="button" data-action="clear">Limpar dados de demonstração</button></div></form></section>' + demoNote();
}

function render(focus = false) {
  const next = location.hash.slice(1);
  if (next === 'main') {
    main.focus();
    return;
  }
  page = routes.includes(next) ? next : 'descobrir';
  const views = { descobrir: discovery, mapa: mapPage, comunidade: communityPage, salvos: savedPage, perfil: profilePage };
  views[page]();
  for (const link of document.querySelectorAll('[data-route]')) {
    if (link.dataset.route === page) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  applyPreferences();
  if (focus) {
    window.scrollTo({ top: 0, behavior: 'instant' });
    main.focus({ preventScroll: true });
  }
}

function applyPreferences() {
  const toggle = { large: 'large', contrast: 'contrast', motion: 'reduce-motion' };
  for (const [setting, className] of Object.entries(toggle)) {
    document.documentElement.classList.toggle(className, Boolean(data.preferences[setting]));
  }
  document.querySelector('.avatar').textContent = (data.profile.name || 'P').charAt(0).toUpperCase();
}

function showDialog(title, content, trigger) {
  dialogTrigger = trigger || document.activeElement;
  dialog.innerHTML = '<div class="dialog-head"><h2 id="dialog-title">' + safe(title) + '</h2><button class="icon-button" data-action="close" aria-label="Fechar">×</button></div>' + content;
  if (!dialog.open) dialog.showModal();
}

function eventDialog(id, trigger) {
  const event = events.find(item => item.id === id);
  if (!event) return;
  const place = places.find(item => item.id === event.place);
  const saved = data.saved.includes(id);
  const interested = data.interest.includes(id);
  showDialog(event.name, '<p class="category">' + event.date + ' · ' + place.name + '</p><p class="muted">' + event.audience + '</p><p>' + event.description + '</p>' +
    '<h3>Condições desta atividade</h3><p>' + event.session + '</p>' + tagList(event.tags) + facts(place) +
    '<p class="hint">Atividade fictícia. O interesse local simula a jornada e não gera reserva.</p><div class="actions">' +
    '<button class="button" data-action="interest" data-id="' + id + '" aria-pressed="' + interested + '">' + (interested ? 'Retirar meu interesse' : 'Tenho interesse') + '</button>' +
    '<button class="button secondary" data-action="save" data-id="' + id + '" aria-pressed="' + saved + '">' + (saved ? 'Remover dos salvos' : 'Salvar atividade') + '</button>' +
    '<button class="text-button" data-action="map-link" data-id="' + place.id + '">Ver local no mapa</button></div>', trigger);
}

function fieldsDialog(title, kind, fields, trigger, id = '') {
  showDialog(title, '<form class="fields" data-form="' + kind + '" data-id="' + id + '">' + fields + '<div class="actions"><button class="button" type="submit">Salvar nesta demonstração</button></div></form>', trigger);
}

function updateCardSave(id) {
  for (const button of main.querySelectorAll('[data-action="save"][data-id="' + id + '"]')) {
    const selected = data.saved.includes(id);
    button.setAttribute('aria-pressed', String(selected));
    button.firstElementChild.textContent = selected ? '♥' : '♡';
  }
}

function focusAction(action, id, root = main) {
  const target = [...root.querySelectorAll('[data-action="' + action + '"]')].find(item => !id || item.dataset.id === id);
  target?.focus();
}

function toggleList(list, id) {
  const exists = list.includes(id);
  if (exists) list.splice(list.indexOf(id), 1);
  else list.push(id);
  return !exists;
}

document.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const { action, id } = button.dataset;
  switch (action) {
    case 'explore':
      document.querySelector('#activity-title').focus();
      break;
    case 'reset':
      Object.assign(filters, { search: '', type: '', access: '' });
      main.querySelector('#filters').reset();
      for (const control of main.querySelector('#filters').elements) control.value = '';
      main.querySelector('input[type="search"]').focus();
      renderResults();
      break;
    case 'event':
      eventDialog(id, button);
      break;
    case 'save': {
      const selected = toggleList(data.saved, id);
      save(selected ? 'Atividade salva.' : 'Atividade removida dos salvos.');
      if (page === 'salvos' && !selected) {
        savedPage();
        if (dialog.open) afterClose = () => main.focus();
        else main.focus();
      } else updateCardSave(id);
      if (dialog.contains(button)) {
        button.setAttribute('aria-pressed', String(selected));
        button.textContent = selected ? 'Remover dos salvos' : 'Salvar atividade';
      }
      break;
    }
    case 'interest': {
      const interested = toggleList(data.interest, id);
      save(interested ? 'Interesse registrado neste navegador.' : 'Interesse retirado.');
      button.setAttribute('aria-pressed', String(interested));
      button.textContent = interested ? 'Retirar meu interesse' : 'Tenho interesse';
      if (page === 'salvos') {
        savedPage();
        afterClose = () => main.focus();
      }
      break;
    }
    case 'close':
      dialog.close();
      break;
    case 'map-link':
      currentPlace = id;
      afterClose = () => {
        if (page === 'mapa') {
          mapPage();
          main.querySelector('#place-title').focus();
        } else location.hash = 'mapa';
      };
      dialog.close();
      break;
    case 'place':
      currentPlace = id;
      mapPage();
      main.querySelector('#place-title').focus();
      break;
    case 'new-place':
      fieldsDialog('Adicionar local fictício', 'place', '<p class="hint">Crie um exemplo para testar o cadastro. O local aparece na lista da demonstração.</p>' +
        '<label class="field">Nome fictício<input name="name" required maxlength="65"></label><label class="field">Bairro ou região<input name="area" required maxlength="45"></label>' +
        '<label class="field">Acesso físico<textarea name="physical" maxlength="240" rows="2"></textarea></label><label class="field">Ambiente sensorial<textarea name="sensory" maxlength="240" rows="2"></textarea></label><label class="field">Estrutura e apoio<textarea name="safety" maxlength="240" rows="2"></textarea></label>', button);
      break;
    case 'note':
      fieldsDialog('Registrar observação', 'note', '<label class="field">Condição observada<select name="category">' +
        options(['Acesso físico', 'Ambiente sensorial', 'Estrutura e apoio'], '') + '</select></label><label class="field">Sua observação<textarea name="body" required maxlength="350" rows="4"></textarea><small>Descreva condições concretas e use dados fictícios.</small></label>', button, currentPlace);
      break;
    case 'join': {
      const joined = toggleList(data.joined, id);
      save(joined ? 'Participação simulada no grupo.' : 'Você saiu do grupo.');
      button.setAttribute('aria-pressed', String(joined));
      button.textContent = joined ? 'Sair do grupo' : 'Participar do grupo';
      break;
    }
    case 'new-post':
      fieldsDialog('Escrever publicação', 'post', '<label class="field">Mensagem<textarea name="body" required rows="5" maxlength="500"></textarea><small>Use exemplos fictícios. Evite nomes completos, contatos e diagnósticos.</small></label>', button);
      break;
    case 'reply':
      fieldsDialog('Responder publicação', 'reply', '<label class="field">Resposta<textarea name="body" required rows="4" maxlength="350"></textarea></label>', button, id);
      break;
    case 'report':
      fieldsDialog('Denunciar publicação', 'report', '<p class="hint">Este registro fica neste dispositivo como demonstração da fila de revisão.</p><label class="field">Motivo<select name="reason">' +
        options(['Exposição de dados pessoais', 'Assédio ou discriminação', 'Outro motivo'], '') + '</select></label>', button, id);
      break;
    case 'block': {
      const author = samplePosts.find(post => post.id === id)?.author;
      if (!author) return;
      data.blocked.push(author);
      save('Publicações de exemplo desse autor foram ocultadas.');
      communityPage();
      main.querySelector('#forum-title').focus();
      break;
    }
    case 'settings':
      showDialog('Preferências de acessibilidade', '<form class="fields" data-form="preferences">' +
        Object.entries({ large: 'Aumentar o texto', contrast: 'Aumentar o contraste', motion: 'Reduzir movimento' }).map(([key, label]) =>
          '<label class="checklist"><span><input type="checkbox" name="' + key + '"' + (data.preferences[key] ? ' checked' : '') + '></span>' + label + '</label>').join('') +
        '<div class="actions"><button class="button" type="submit">Aplicar preferências</button></div></form>', button);
      break;
    case 'clear':
      showDialog('Limpar dados locais?', '<p>Isso apaga favoritos, perfil, preferências e contribuições criadas nesta demonstração.</p><form data-form="clear" class="actions"><button class="button danger secondary" type="submit">Apagar dados locais</button><button class="button secondary" type="button" data-action="close">Cancelar</button></form>', button);
      break;
    case 'about':
      showDialog('Sobre a demonstração', '<p>Ponto em Comum é um projeto do Desafio 6 do Hackathon. A demonstração usa atividades, locais e perfis fictícios de São Paulo. As imagens são ilustrações geradas por IA.</p><p>Favoritos, interesse, comentários e preferências são guardados no navegador. O mapa é esquemático e as denúncias demonstram o fluxo de registro.</p><p>Respeite as diferentes necessidades de acesso e preserve a privacidade das pessoas. Use apenas dados fictícios.</p>', button);
      break;
  }
});

main.addEventListener('input', event => {
  if (event.target.form?.id !== 'filters') return;
  filters[event.target.name] = event.target.value;
  renderResults();
});

document.addEventListener('submit', event => {
  const form = event.target;
  if (form.id === 'filters') {
    event.preventDefault();
    return;
  }
  const kind = form.dataset.form;
  if (!kind) return;
  event.preventDefault();
  const fields = Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, value.trim()]));
  for (const control of form.querySelectorAll('[required]')) {
    if (!fields[control.name]) {
      control.setCustomValidity('Preencha este campo com algum texto.');
      control.reportValidity();
      control.addEventListener('input', () => control.setCustomValidity(''), { once: true });
      return;
    }
  }
  const id = form.dataset.id;
  const author = data.profile.name || 'Visitante da demonstração';
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  switch (kind) {
    case 'profile':
      data.profile = fields;
      save('Perfil de demonstração salvo.');
      return;
    case 'preferences':
      data.preferences = fields;
      save('Preferências aplicadas.');
      break;
    case 'place':
      currentPlace = newId();
      data.places.push({ ...fields, id: currentPlace });
      save('Local fictício adicionado à lista.');
      afterClose = () => { mapPage(); main.querySelector('#place-title').focus(); };
      break;
    case 'note':
      data.notes.push({ ...fields, place: id, date: new Date().toLocaleDateString('pt-BR') });
      save('Observação salva neste navegador.');
      afterClose = () => { mapPage(); focusAction('note'); };
      break;
    case 'post':
      data.posts.unshift({ id: newId(), author, body: fields.body });
      save('Publicação salva nesta demonstração.');
      afterClose = () => { communityPage(); main.querySelector('#forum-title').focus(); };
      break;
    case 'reply':
      data.replies.push({ post: id, author, body: fields.body });
      save('Resposta salva nesta demonstração.');
      afterClose = () => { communityPage(); focusAction('reply', id); };
      break;
    case 'report':
      data.reports.push({ post: id, reason: fields.reason });
      save('Denúncia registrada localmente para simular a revisão.');
      afterClose = () => { communityPage(); focusAction('reply', id); };
      break;
    case 'clear':
      data = structuredClone(fresh);
      save('Dados da demonstração apagados.');
      afterClose = () => { profilePage(); main.querySelector('input').focus(); };
      break;
  }
  dialog.close();
});

dialog.addEventListener('close', () => {
  const next = afterClose;
  afterClose = undefined;
  if (next) next();
  else if (dialogTrigger?.isConnected) dialogTrigger.focus();
});

document.querySelector('.skip').addEventListener('click', event => {
  event.preventDefault();
  main.focus();
});
window.addEventListener('hashchange', () => render(true));
render();
