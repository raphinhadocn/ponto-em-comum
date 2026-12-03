import {
  TERMS_VERSION, avatar, flag, hash, hex, json, mediaReference, now, payload,
  randomHex, reject, row, rows, run, statement, text, uid, unhex, equal
} from './core.mjs';

const COOKIE = 'pertencer_session';
const SESSION_TTL = 14 * 24 * 60 * 60;
const KDF_ITERATIONS = 600_000;
const DUMMY_SALT = '6bfd27f4fb31dd98913f0ed37e6a3fcf4';
const UF = new Set('AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' '));

function cityState(data, fallback = {}) {
  const city = data.city === undefined ? fallback.city : text(data.city, 'Cidade', 80, 2);
  const state = data.state === undefined ? fallback.state : text(data.state, 'Estado', 2, 2).toUpperCase();
  if (!city || !UF.has(state)) reject(400, 'Informe a cidade e uma UF válida.');
  return [city, state];
}

function username(value) {
  const name = text(value, 'Nome de usuário', 28, 3).toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]*$/.test(name)) {
    reject(400, 'O nome de usuário aceita letras sem acento, números, ponto, hífen e sublinhado.');
  }
  return name;
}

function email(value) {
  const address = text(value, 'E-mail', 254, 4).toLowerCase();
  if (!/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(address)) reject(400, 'Informe um e-mail válido.');
  return address;
}

function adultBirthDate(value) {
  const birthday = text(value, 'Data de nascimento', 10, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthday)) reject(400, 'Informe uma data de nascimento válida.');
  const date = new Date(birthday + 'T00:00:00.000Z');
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== birthday || birthday.slice(0, 4) < '1900') {
    reject(400, 'Informe uma data de nascimento válida.');
  }
  const today = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'America/Sao_Paulo'
  }).formatToParts(new Date());
  const parts = Object.fromEntries(today.map(item => [item.type, item.value]));
  const cutoff = (Number(parts.year) - 18) + '-' + parts.month + '-' + parts.day;
  if (birthday > cutoff) reject(403, 'Nesta etapa, o cadastro está disponível para pessoas a partir de 18 anos.');
  return birthday;
}

function passwordInput(value, signup = false) {
  if (typeof value !== 'string' || value.length < (signup ? 12 : 1) || value.length > 128 || !value.trim()) {
    reject(400, signup ? 'Use uma senha com 12 a 128 caracteres.' : 'Informe a senha.');
  }
  return value;
}

async function passwordHash(password, salt) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({
    name: 'PBKDF2',
    hash: 'SHA-256',
    salt: unhex(salt),
    iterations: KDF_ITERATIONS
  }, key, 256));
}

async function throttle(db, scope, key, limit) {
  const fingerprint = await hash(key);
  const window = Math.floor(Date.now() / (15 * 60 * 1000));
  const result = await row(db, `
    INSERT INTO auth_limits(scope, fingerprint, window, hits) VALUES (?, ?, ?, 1)
    ON CONFLICT(scope, fingerprint) DO UPDATE
    SET hits = CASE WHEN window = excluded.window THEN MIN(hits + 1, ?) ELSE 1 END,
        window = excluded.window
    RETURNING hits
  `, [scope, fingerprint, window, limit + 1]);
  if (result.hits > limit) reject(429, 'Muitas tentativas. Aguarde alguns minutos para tentar novamente.');
}

async function throttleClient(db, type, request, identity) {
  const address = request.headers.get('CF-Connecting-IP');
  if (address) await throttle(db, type + '-rede', address, type === 'registro' ? 16 : 45);
  await throttle(db, type, identity, type === 'registro' ? 5 : 10);
}

function sessionToken(request) {
  const value = request.headers.get('Cookie')?.split(';').map(cookie => cookie.trim())
    .find(cookie => cookie.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
  return /^[a-f0-9]{64}$/.test(value || '') ? value : '';
}

function cookie(request, token = '', expiration = SESSION_TTL) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return COOKIE + '=' + token + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + expiration + secure;
}

async function newSession(db, userId) {
  const token = randomHex(32);
  const tokenHash = await hash(token);
  return {
    token,
    insert: statement(db, 'INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)', [
      tokenHash,
      userId,
      Date.now() + SESSION_TTL * 1000
    ])
  };
}

export async function authenticate(db, request) {
  const token = sessionToken(request);
  if (!token) return null;
  return row(db, `
    SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > ?
  `, [await hash(token), Date.now()]);
}

export function requireUser(user) {
  if (!user) reject(401, 'Entre na sua conta para continuar.');
  return user;
}

export async function privateUser(db, user) {
  if (!user) return null;
  const [clubs, stored, following] = await Promise.all([
    rows(db, 'SELECT club_id FROM memberships WHERE user_id = ? ORDER BY created_at DESC', [user.id]),
    rows(db, 'SELECT kind, item_id FROM saved WHERE user_id = ? ORDER BY created_at DESC', [user.id]),
    rows(db, 'SELECT event_id FROM interests WHERE user_id = ? ORDER BY created_at DESC', [user.id])
  ]);
  const saved = { post: [], project: [], opportunity: [], event: [] };
  for (const item of stored) saved[item.kind].push(item.item_id);
  return {
    id: user.id, name: user.name, username: user.username, email: user.email,
    birthDate: user.birth_date, city: user.city, state: user.state,
    avatar: mediaReference(user.avatar, 'avatar', user.id), bio: user.bio,
    interests: JSON.parse(user.interests), preferences: JSON.parse(user.preferences),
    locationPublic: Boolean(user.location_public), notify: Boolean(user.notify),
    joined: clubs.map(item => item.club_id), saved, interest: following.map(item => item.event_id)
  };
}

export async function register(db, request) {
  const body = await json(request);
  const birthDate = adultBirthDate(body.birthDate);
  if (body.acceptTerms !== true) reject(400, 'Leia e aceite os Termos de Uso e a Política de Privacidade.');
  const name = text(body.name, 'Nome', 80, 2);
  const login = username(body.username);
  const address = email(body.email);
  const password = passwordInput(body.password, true);
  if (password !== body.confirmPassword) reject(400, 'As senhas precisam ser iguais.');
  const [city, state] = cityState(body);
  const userAvatar = avatar(body.avatar);
  await throttleClient(db, 'registro', request, address);
  const salt = randomHex(16);
  const userId = uid();
  const [derived, session] = await Promise.all([passwordHash(password, salt), newSession(db, userId)]);
  const insert = statement(db, `
    INSERT INTO users (id,username,email,name,birth_date,city,state,avatar,password_hash,salt,terms_version,created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, [userId, login, address, name, birthDate, city, state, userAvatar, derived, salt, TERMS_VERSION, now()]);
  try {
    await db.batch([insert, session.insert]);
  } catch (error) {
    if (/UNIQUE constraint failed: users\.(username|email)/i.test(error.message)) {
      reject(409, 'Este e-mail ou nome de usuário já está em uso.');
    }
    throw error;
  }
  const user = await row(db, 'SELECT * FROM users WHERE id = ?', [userId]);
  return payload({ user: await privateUser(db, user) }, 201, { 'Set-Cookie': cookie(request, session.token) });
}

export async function login(db, request) {
  const body = await json(request);
  const identity = text(body.identity, 'E-mail ou nome de usuário', 254, 1).toLowerCase();
  const password = passwordInput(body.password);
  await throttleClient(db, 'entrada', request, identity);
  const user = await row(db, 'SELECT * FROM users WHERE username = ? OR email = ?', [identity, identity]);
  const derived = await passwordHash(password, user?.salt || DUMMY_SALT);
  if (!user || !equal(user.password_hash, derived)) reject(401, 'E-mail, nome de usuário ou senha incorretos.');
  const session = await newSession(db, user.id);
  const old = sessionToken(request);
  const operations = [session.insert, statement(db, 'DELETE FROM sessions WHERE expires_at <= ?', [Date.now()])];
  if (old) operations.push(statement(db, 'DELETE FROM sessions WHERE token_hash = ?', [await hash(old)]));
  await db.batch(operations);
  return payload({ user: await privateUser(db, user) }, 200, { 'Set-Cookie': cookie(request, session.token) });
}

export async function logout(db, request) {
  const token = sessionToken(request);
  if (token) await run(db, 'DELETE FROM sessions WHERE token_hash = ?', [await hash(token)]);
  return payload({ user: null }, 200, { 'Set-Cookie': cookie(request, '', 0) });
}

function interests(value) {
  if (!Array.isArray(value) || value.length > 30) reject(400, 'Escolha até 30 interesses.');
  return [...new Set(value.map(item => text(item, 'Interesse', 55, 1)))];
}

function preferences(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length > 50) {
    reject(400, 'Preferências inválidas.');
  }
  const valid = item => (
    typeof item === 'boolean'
    || (typeof item === 'number' && Number.isFinite(item) && item >= 0 && item <= 250)
    || (typeof item === 'string' && item.length <= 220)
    || item === null
  );
  const entries = Object.entries(value).map(([key, item]) => {
    if (!/^[a-z][\w-]{0,60}$/i.test(key) || ['constructor', 'prototype', '__proto__'].includes(key)) {
      reject(400, 'Preferência inválida.');
    }
    if (!valid(item) && !(Array.isArray(item) && item.length <= 28 && item.every(valid))) reject(400, 'Preferência inválida.');
    return [key, item];
  });
  return Object.fromEntries(entries);
}

export async function profile(db, request, user) {
  const input = await json(request);
  const name = input.name === undefined ? user.name : text(input.name, 'Nome', 80, 2);
  const [city, state] = cityState(input, user);
  const previousAvatar = mediaReference(user.avatar, 'avatar', user.id);
  const userAvatar = input.avatar === undefined || input.avatar === previousAvatar ? user.avatar : avatar(input.avatar);
  const bio = input.bio === undefined ? user.bio : text(input.bio, 'Apresentação', 1500);
  const tags = input.interests === undefined ? user.interests : JSON.stringify(interests(input.interests));
  const prefs = input.preferences === undefined ? user.preferences : JSON.stringify(preferences(input.preferences));
  const locationPublic = input.locationPublic === undefined ? user.location_public : Number(flag(input.locationPublic, 'Localização pública'));
  const notify = input.notify === undefined ? user.notify : Number(flag(input.notify, 'Notificações'));
  await run(db, `
    UPDATE users SET name=?,city=?,state=?,avatar=?,bio=?,interests=?,preferences=?,location_public=?,notify=? WHERE id=?
  `, [name, city, state, userAvatar, bio, tags, prefs, locationPublic, notify, user.id]);
  return payload({ user: await privateUser(db, await row(db, 'SELECT * FROM users WHERE id = ?', [user.id])) });
}

export async function deleteAccount(db, request, user) {
  const body = await json(request);
  const password = passwordInput(body.password);
  await throttleClient(db, 'exclusao', request, user.id);
  if (!equal(user.password_hash, await passwordHash(password, user.salt))) reject(401, 'Senha incorreta.');
  await db.batch([
    statement(db, "DELETE FROM saved WHERE kind = 'post' AND item_id IN (SELECT id FROM posts WHERE user_id = ?)", [user.id]),
    statement(db, 'DELETE FROM memberships WHERE club_id IN (SELECT id FROM clubs WHERE user_id = ?)', [user.id]),
    statement(db, 'DELETE FROM reviews WHERE place_id IN (SELECT id FROM places WHERE user_id = ?)', [user.id]),
    statement(db, 'DELETE FROM places WHERE user_id = ?', [user.id]),
    statement(db, 'DELETE FROM users WHERE id = ?', [user.id])
  ]);
  return payload({ ok: true, user: null }, 200, { 'Set-Cookie': cookie(request, '', 0) });
}
