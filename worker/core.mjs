export const TERMS_VERSION = '2026-12-02';
const MAX_BODY = 380_000;
const MAX_PHOTO = 325_000;
const encoder = new TextEncoder();

export class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function reject(status, message) {
  throw new RequestError(status, message);
}

export function payload(value, status = 200, headers = {}) {
  return Response.json(value, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...headers
    }
  });
}

export const success = () => payload({ ok: true });
export const now = () => new Date().toISOString();
export const uid = () => crypto.randomUUID();

export function statement(db, sql, values = []) {
  const query = db.prepare(sql);
  return values.length ? query.bind(...values) : query;
}

export function row(db, sql, values) {
  return statement(db, sql, values).first();
}

export async function rows(db, sql, values) {
  return (await statement(db, sql, values).all()).results;
}

export function run(db, sql, values) {
  return statement(db, sql, values).run();
}

export function text(value, label, max, min = 0) {
  if (value == null && min === 0) return '';
  if (typeof value !== 'string') reject(400, label + ' inválido.');
  const output = value.trim();
  if (output.length < min || output.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(output)) {
    reject(400, label + ' deve ter de ' + min + ' a ' + max + ' caracteres válidos.');
  }
  return output;
}

export function id(value) {
  if (typeof value !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,95}$/i.test(value)) reject(400, 'Identificador inválido.');
  return value;
}

export function flag(value, label) {
  if (typeof value !== 'boolean') reject(400, label + ' deve estar marcado ou desmarcado.');
  return value;
}

export function photo(value) {
  if (!value) return '';
  if (typeof value !== 'string' || value.length > MAX_PHOTO) reject(413, 'A foto deve ter até 240 KB.');
  const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match || match[2].length % 4 !== 0) reject(400, 'Use foto JPG, PNG ou WebP.');
  const start = atob(match[2].slice(0, 16));
  const magic = { jpeg: '\xff\xd8\xff', png: '\x89PNG\r\n\x1a\n', webp: 'RIFF' };
  if (!start.startsWith(magic[match[1]]) || (match[1] === 'webp' && start.slice(8, 12) !== 'WEBP')) {
    reject(400, 'O arquivo não corresponde ao formato de imagem informado.');
  }
  return value;
}

export function avatar(value) {
  if (typeof value === 'string' && value.startsWith('data:')) return photo(value);
  const result = text(value, 'Avatar', 24);
  if (/[<>&"'/\\]/.test(result)) reject(400, 'Avatar inválido.');
  return result;
}

export async function json(request) {
  if (!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json')) {
    reject(415, 'Envie os dados em JSON.');
  }
  if (Number(request.headers.get('Content-Length')) > MAX_BODY) reject(413, 'Dados maiores que o limite permitido.');
  const reader = request.body?.getReader();
  if (!reader) reject(400, 'Preencha os dados solicitados.');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let length = 0;
  let output = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > MAX_BODY) {
        await reader.cancel();
        reject(413, 'Dados maiores que o limite permitido.');
      }
      output += decoder.decode(value, { stream: true });
    }
    output += decoder.decode();
    const parsed = JSON.parse(output);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) reject(400, 'Os dados devem ser um objeto JSON.');
    return parsed;
  } catch (error) {
    if (error instanceof RequestError) throw error;
    reject(400, 'Dados JSON inválidos.');
  } finally {
    reader.releaseLock();
  }
}

export function sameOrigin(request, url) {
  const origin = request.headers.get('Origin');
  if ((origin && origin !== url.origin) || request.headers.get('Sec-Fetch-Site') === 'cross-site') {
    reject(403, 'Esta ação precisa ser iniciada no Pertencer.');
  }
}

export function unhex(value) {
  return Uint8Array.from(value.match(/../g) || [], byte => Number.parseInt(byte, 16));
}

export function hex(array) {
  return Array.from(new Uint8Array(array), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function hash(value) {
  return hex(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
}

export function randomHex(length) {
  return hex(crypto.getRandomValues(new Uint8Array(length)));
}

export function equal(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export const blockedSql = expression => (
  'NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.user_id = ? AND b.blocked_id = ' + expression
  + ') OR (b.blocked_id = ? AND b.user_id = ' + expression + '))'
);

export const isReference = value => /^[a-z0-9][a-z0-9_-]{0,95}$/i.test(value);

export const authorColumns = (alias = 'u') => [
  [alias + '.id', 'author_id'],
  [alias + '.name', 'author_name'],
  [alias + '.username', 'author_username'],
  ["CASE WHEN " + alias + ".avatar LIKE 'data:%' THEN 'media' ELSE " + alias + '.avatar END', 'author_avatar'],
  [alias + '.city', 'author_city'],
  [alias + '.state', 'author_state'],
  [alias + '.location_public', 'author_location']
].map(([column, alias]) => column + ' AS ' + alias).join(', ');

export function author(source) {
  if (!source.author_id) return null;
  return {
    id: source.author_id,
    name: source.author_name,
    username: source.author_username,
    avatar: mediaReference(source.author_avatar, 'avatar', source.author_id),
    city: source.author_location ? source.author_city : '',
    state: source.author_location ? source.author_state : ''
  };
}

export function mediaReference(value, kind, itemId) {
  return value === 'media' || value?.startsWith('data:') ? '/api/media/' + kind + '/' + itemId : value || '';
}
