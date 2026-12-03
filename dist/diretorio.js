import { empty, formatDate, h, normalize, options, pageTitle, photo, sourceLink, tags } from './ui.js';

const directories = {
  eventos: { kind: 'event', title: 'Eventos', description: 'Descubra atividades em Palhoça e consulte a programação de quem organiza.' },
  projetos: { kind: 'project', title: 'Projetos', description: 'Conheça iniciativas de esporte, educação, lazer e convivência da região.' },
  apoio: { kind: 'support', title: 'Central de Apoio', description: 'Encontre orientações, serviços e recursos de apoio à inclusão.' },
  oportunidades: { kind: 'opportunity', title: 'Oportunidades', description: 'Consulte canais de emprego e atendimento para pessoas que procuram trabalho.' }
};

const mapDimensions = ['Acesso físico', 'Ambiente sensorial', 'Atendimento'];
const periods = ['Hoje', 'Próximos 7 dias', 'Neste mês'];
const collator = new Intl.Collator('pt-BR');

function unique(values) {
  return [...new Set(values.filter(Boolean))].sort(collator.compare);
}

function searchable(item) {
  return normalize([
    item.name, item.category, item.description, item.organizer, item.where, item.address,
    item.audience, item.admission, ...(item.tags || []), ...(item.access || [])
  ].join(' '));
}

function savedEntry(collection, item, kind) {
  if (collection && !Array.isArray(collection)) collection = collection[kind];
  if (!Array.isArray(collection)) return false;
  return collection.some(entry => typeof entry === 'string' ? entry === item.id :
    (!entry.kind || entry.kind === kind) && (entry.itemId || entry.item_id || entry.eventId || entry.event_id || entry.id) === item.id);
}

function action(label, name, item, kind, classes = 'button secondary', pressed = null) {
  return '<button type="button" class="' + h(classes) + '" data-action="' + h(name) +
    '" data-kind="' + h(kind) + '" data-id="' + h(item.id) + '"' +
    (pressed === null ? '' : ' aria-pressed="' + pressed + '"') + '>' + h(label) + '</button>';
}

function fieldSelect(label, name, values, selected, defaultLabel) {
  return values.length ? '<label class="field">' + h(label) + '<select name="' + h(name) + '">' +
    options(values, selected, defaultLabel) + '</select></label>' : '';
}

function searchInput(value, placeholder) {
  return '<label class="field">Buscar<input name="search" type="search" value="' +
    h(value) + '" placeholder="' + h(placeholder) + '"></label>';
}

function timeFilter(item, period, now) {
  if (!period) return !item.endAt || Date.parse(item.endAt) >= now;
  if (!item.startAt || !Number.isFinite(Date.parse(item.startAt))) return false;
  const dateKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' });
  const currentDay = dateKey.format(now);
  const eventDay = dateKey.format(Date.parse(item.startAt));
  const end = Date.parse(item.endAt || item.startAt);
  if (period === 'Hoje') return eventDay <= currentDay && dateKey.format(end) >= currentDay;
  if (period === 'Próximos 7 dias') return end >= now && Date.parse(item.startAt) <= now + 7 * 86400000;
  const month = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', month: '2-digit', year: 'numeric' });
  return end >= now && month.format(Date.parse(item.startAt)) === month.format(now);
}

function recordCard(item, kind, user) {
  const meta = [item.date, item.where || item.address, item.mode].filter(Boolean);
  const marked = savedEntry(user?.saved, item, kind);
  return '<article class="card directory-card"><p class="eyebrow">' + h(item.category) + '</p><h3>' + h(item.name) + '</h3>' +
    (meta.length ? '<p class="muted">' + meta.map(h).join(' · ') + '</p>' : '') +
    '<p>' + h(item.description) + '</p>' + tags(item.tags) + '<div class="actions">' +
    action('Ver detalhes', 'record', item, kind, 'button') +
    (kind === 'support' ? '' : action(marked ? 'Salvo' : 'Salvar', 'save', item, kind, 'button secondary', marked)) +
    '</div></article>';
}

export function directoryView(route, records = [], filters = {}, user) {
  const page = directories[route];
  if (!page) return '';
  const { search = '', category = '', mode = '', access = '', period = '', audience = '' } = filters;
  const searchTerm = normalize(search);
  const now = Date.now();
  const matches = records.filter(item =>
    (!searchTerm || searchable(item).includes(searchTerm)) &&
    (!category || item.category === category) &&
    (!mode || item.mode === mode) &&
    (!access || item.tags?.includes(access)) &&
    (!audience || item.audience === audience) &&
    (page.kind !== 'event' || timeFilter(item, period, now)));
  const filterForm = '<form class="filters directory-filters" data-filter="directory" aria-label="Filtrar ' + h(page.title) + '">' +
    searchInput(search, 'Nome, bairro ou assunto') +
    fieldSelect('Categoria', 'category', unique(records.map(item => item.category)), category, 'Todas') +
    fieldSelect('Formato', 'mode', unique(records.map(item => item.mode)), mode, 'Todos') +
    fieldSelect('Recurso de acesso', 'access', unique(records.flatMap(item => item.tags || [])), access, 'Todos') +
    (page.kind === 'event' ? fieldSelect('Período', 'period', periods, period, 'Qualquer data') : '') +
    fieldSelect('Público', 'audience', unique(records.map(item => item.audience)), audience, 'Todos') +
    '</form>';
  return pageTitle(page.title, page.description) + filterForm +
    '<p class="results-count muted" role="status">' + (matches.length === 1 ? '1 resultado' : matches.length + ' resultados') + '</p>' +
    (matches.length ? '<div class="cards directory-grid">' + matches.map(item => recordCard(item, page.kind, user)).join('') + '</div>' :
      empty('Nenhum resultado encontrado', 'Experimente ajustar os filtros ou buscar por outro termo.'));
}

function detailsList(values) {
  const rows = values.filter(([, value]) => value);
  return rows.length ? '<dl class="facts">' + rows.map(([label, value]) =>
    '<div><dt>' + h(label) + '</dt><dd>' + h(value) + '</dd></div>').join('') + '</dl>' : '';
}

function notesList(values = []) {
  return values.length ? '<ul class="access-notes">' + values.map(note => '<li>' + h(note) + '</li>').join('') + '</ul>' : '';
}

export function recordDetails(item, kind, user) {
  if (!item) return '';
  const marked = savedEntry(user?.saved, item, kind);
  const interested = savedEntry(user?.interest, item, kind);
  const place = { id: item.placeId };
  return '<p class="eyebrow">' + h(item.category) + '</p><h2 id="dialog-title">' + h(item.name) + '</h2><p>' + h(item.description) + '</p>' +
    detailsList([
      ['Organização', item.organizer], ['Data', item.date], ['Local', item.where], ['Endereço', item.address],
      ['Formato', item.mode], ['Público', item.audience], ['Participação', item.admission]
    ]) +
    (item.access?.length ? '<h3>Condições de acesso</h3>' + notesList(item.access) : '') + tags(item.tags) +
    '<div class="actions">' + sourceLink(item.source, kind === 'event' ? 'Participar pelo organizador' : 'Consultar fonte oficial') +
    (kind === 'event' ? action(interested ? 'Retirar interesse' : 'Tenho interesse', 'interest', item, kind, 'button', interested) : '') +
    (kind === 'support' ? '' : action(marked ? 'Retirar dos salvos' : 'Salvar', 'save', item, kind, 'button secondary', marked)) +
    action('Compartilhar', 'share-record', item, kind) +
    (item.placeId ? action('Ver local no mapa', 'show-place', place, 'place') : '') +
    '</div>' +
    (kind === 'event' ? '<p class="muted">Demonstrar interesse no PERTENCER não reserva vaga. Consulte os canais da organização.</p>' : '');
}

function placeAccessMatches(place, access) {
  if (!access || place.tags?.includes(access)) return true;
  const confirmed = normalize((place.tags || []).join(' '));
  if (access === 'Acesso físico') return /cadeira|rampa|degrau|piso tatil|elevador|banheiro/.test(confirmed);
  if (access === 'Ambiente sensorial') return /pausa|audiodescricao|ruido|luz|sensorial/.test(confirmed);
  if (access === 'Atendimento') return /libras|braile|atendimento|assistido/.test(confirmed);
  return false;
}

function routeLink(place) {
  if (!place?.address) return '';
  const query = Number.isFinite(place.lat) && Number.isFinite(place.lon) ? place.lat + ',' + place.lon :
    [place.name, place.address, 'Palhoça, SC'].join(', ');
  return sourceLink('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(query), 'Consultar rotas e localização');
}

function schematic(places, selected) {
  const pins = places.filter(place => Number.isFinite(place.lat) && Number.isFinite(place.lon));
  if (!pins.length) return '<p class="map-empty muted">As fichas abaixo disponibilizam a consulta de rotas por endereço.</p>';
  const longitudes = pins.map(place => place.lon);
  const latitudes = pins.map(place => place.lat);
  const minX = Math.min(...longitudes);
  const maxX = Math.max(...longitudes);
  const minY = Math.min(...latitudes);
  const maxY = Math.max(...latitudes);
  return '<div class="map-canvas" aria-label="Mapa esquemático de Palhoça" role="group" style="position:relative; min-height:12rem">' +
    pins.map(place => {
      const x = maxX === minX ? 50 : 15 + 70 * (place.lon - minX) / (maxX - minX);
      const y = maxY === minY ? 50 : 16 + 64 * (maxY - place.lat) / (maxY - minY);
      const marker = action('⌖ ' + place.name, 'show-place', place, 'place', 'button secondary map-marker', selected?.id === place.id);
      return '<span class="map-marker-position" style="position:absolute;z-index:1;max-width:45%;left:' + x.toFixed(1) + '%;top:' + y.toFixed(1) +
        '%;transform:translate(-50%,-50%)">' + marker + '</span>';
    }).join('') +
    '</div><p class="muted map-caption">Vista esquemática dos pontos com coordenadas publicadas.</p>';
}

function reviewPanel(reviews, place) {
  const items = Array.isArray(reviews) ? reviews : (reviews?.items || reviews?.reviews || []);
  const state = Array.isArray(reviews) ? '' : (reviews?.status || '');
  const visible = items.filter(review => (review.placeId || review.place_id || place.id) === place.id);
  if (state === 'loading' || state === 'pending') return '<p class="muted" role="status">Carregando avaliações da comunidade…</p>';
  if (state === 'error') return '<p class="muted" role="status">As avaliações não puderam ser carregadas agora.</p>';
  if (!visible.length) return '<p class="muted">Ainda não há avaliações publicadas para este local.</p>';
  return '<div class="reviews-list">' + visible.map(review => {
    const ratings = [['Acesso físico', review.physical], ['Ambiente sensorial', review.sensory], ['Atendimento', review.service]];
    return '<article class="review-card"><h4>' + h(review.author?.name || review.authorName || review.author_name || review.name || 'Pessoa da comunidade') +
      '</h4><p class="muted">' + h(formatDate(review.createdAt || review.created_at)) + '</p>' +
      '<ul class="ratings">' + ratings.map(([label, value]) =>
        '<li><strong>' + label + '</strong> ' + (Number.isInteger(value) && value >= 1 && value <= 5 ? value + ' de 5' : 'Sem nota') + '</li>').join('') + '</ul>' +
      (review.body ? '<p>' + h(review.body) + '</p>' : '') + photo(review.photo, 'Foto enviada em avaliação do local') + '</article>';
  }).join('') + '</div>';
}

export function mapView(places = [], selected, reviews, filters = {}, user) {
  const { search = '', category = '', access = '' } = filters;
  const searchTerm = normalize(search);
  const matches = places.filter(place => (!searchTerm || searchable(place).includes(searchTerm)) &&
    (!category || category === place.category) && placeAccessMatches(place, access));
  const selectedId = typeof selected === 'string' ? selected : selected?.id;
  const current = matches.find(place => place.id === selectedId) || matches[0];
  const newPlace = action('Cadastrar local', 'new-place', { id: '' }, 'place', 'button');
  const filterForm = '<form class="filters map-filters" data-filter="map" aria-label="Filtrar locais">' +
    searchInput(search, 'Nome ou endereço do local') +
    fieldSelect('Categoria', 'category', unique(places.map(place => place.category)), category, 'Todas') +
    fieldSelect('Recurso de acesso', 'access', [...mapDimensions, ...unique(places.flatMap(place => place.tags || []))], access, 'Todos') +
    '</form>';
  if (!current) return pageTitle('Mapa colaborativo', 'Consulte espaços da cidade e compartilhe experiências de acesso.', newPlace) +
    filterForm + empty('Nenhum local encontrado', 'Experimente ajustar os filtros ou buscar por outro endereço.');
  const index = '<ul class="place-list">' + matches.map(place =>
    '<li>' + action(place.name, 'show-place', place, 'place', 'button secondary', current.id === place.id) +
    '<span class="muted">' + h(place.address) + '</span></li>').join('') + '</ul>';
  return pageTitle('Mapa colaborativo', 'Consulte espaços da cidade e compartilhe experiências de acesso.', newPlace) + filterForm +
    '<div class="map-layout"><section class="panel map-panel" aria-label="Locais encontrados">' + schematic(matches, current) +
    '<h2>Locais encontrados</h2>' + index + '</section>' +
    '<section class="panel place-details" id="local-selecionado"><h2 id="place-title" tabindex="-1">' + h(current.name) +
    '</h2><p class="muted">' + h(current.address) + '</p><p>' + h(current.description) + '</p>' +
    photo(current.photo, 'Foto enviada do local') + notesList(current.access) + tags(current.tags) +
    '<div class="actions">' + routeLink(current) + sourceLink(current.source) + '</div>' +
    '<h3>Avaliações da comunidade</h3>' + reviewPanel(reviews, current) +
    '<div class="actions">' + action('Avaliar este local', 'review', current, 'place', 'button') +
    (user && current.author?.id === user.id ? action('Editar local', 'edit-place', current, 'place') : '') +
    action('Denunciar local', 'report', current, 'place') + '</div></section></div>';
}
