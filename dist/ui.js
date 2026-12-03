export const h = (value = '') => String(value ?? '').replace(/[&<>"']/g, ch => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[ch]);

export const avatars = {
  lilas: 'Lilás', coral: 'Coral', verde: 'Verde', ocre: 'Amarelo', azul: 'Turquesa'
};

export function avatar(person = {}, size = '') {
  const key = Object.hasOwn(avatars, person?.avatar) ? person.avatar : 'lilas';
  const letter = (person?.name?.trim() || 'P').charAt(0).toLocaleUpperCase('pt-BR');
  return '<span class="avatar avatar-' + key + (size ? ' avatar-' + h(size) : '') + '" aria-hidden="true">' + h(letter) + '</span>';
}

export function pageTitle(title, description = '', right = '') {
  return '<header class="page-title"><div><h1>' + h(title) + '</h1>' +
    (description ? '<p>' + h(description) + '</p>' : '') + '</div>' + right + '</header>';
}

export function section(title, description = '', right = '') {
  return '<header class="section-title"><div><h2>' + h(title) + '</h2>' +
    (description ? '<p>' + h(description) + '</p>' : '') + '</div>' + right + '</header>';
}

export function neura(expression = 'feliz') {
  const known = ['feliz', 'curiosa', 'celebra', 'explica', 'acolhe'];
  const name = known.includes(expression) ? expression : 'feliz';
  return '<span class="neura neura-' + name + '" aria-hidden="true"></span>';
}

export function empty(title, description, action = '') {
  return '<div class="empty">' + neura('acolhe') + '<div><h2>' + h(title) + '</h2><p>' +
    h(description) + '</p>' + action + '</div></div>';
}

export function tags(items = []) {
  return items.length ? '<ul class="tags" aria-label="Características">' +
    items.map(label => '<li>' + h(label) + '</li>').join('') + '</ul>' : '';
}

export function normalize(value) {
  return String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-BR').trim();
}

export function sourceLink(url, label = 'Consultar fonte oficial', style = 'button secondary') {
  if (typeof url !== 'string' || !url.startsWith('https://')) return '';
  return '<a class="' + h(style) + '" href="' + h(url) + '" target="_blank" rel="noopener noreferrer">' + h(label) + '</a>';
}

export function options(values, selected = '', first = '') {
  return (first ? '<option value="">' + h(first) + '</option>' : '') + values.map(label => (
    '<option' + (label === selected ? ' selected' : '') + '>' + h(label) + '</option>'
  )).join('');
}

export function formatDate(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo'
  }).format(date);
}

export function photo(image, alt = 'Imagem compartilhada por membro da comunidade') {
  return typeof image === 'string' && /^(?:data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=]+|\/api\/media\/(?:post|place|review)\/[a-z0-9_-]+|\/api\/donations\/[a-z0-9_-]+\/photo)$/i.test(image) ?
    '<img class="community-photo" src="' + h(image) + '" alt="' + h(alt) + '" loading="lazy">' : '';
}
