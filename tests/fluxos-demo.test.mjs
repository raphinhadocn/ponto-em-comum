import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { createContext, Script } from 'node:vm';

const javascript = await readFile(new URL('../dist/app.js', import.meta.url), 'utf8');
const script = new Script(javascript, { filename: 'app.js' });
const storageKey = 'ponto-em-comum-demo-v1';

function boot(storage = new Map(), hash = '') {
  const elements = new Map();
  const listeners = new Map();
  const location = { hash };
  const getElement = (selector) => {
    if (elements.has(selector)) return elements.get(selector);
    const element = {
      innerHTML: '', textContent: '', hidden: false, isConnected: true, dataset: {}, open: false,
      firstElementChild: {}, attributes: {},
      querySelector: getElement,
      querySelectorAll: () => [],
      setAttribute(key, value) { this.attributes[key] = value; },
      addEventListener(type, callback) { listeners.set(`${selector}:${type}`, callback); },
      focus() {},
      showModal() { this.open = true; },
      close() { this.open = false; listeners.get('dialog:close')(); },
      contains(button) { return button.inDialog; },
    };
    elements.set(selector, element);
    return element;
  };
  getElement('#filters').elements = [];
  getElement('#filters').reset = () => {};

  const document = getElement('document');
  document.documentElement = { classList: { toggle() {} } };
  const window = getElement('window');
  window.scrollTo = () => {};
  class FormData {
    constructor(form) { return Object.entries(form.values); }
  }
  script.runInContext(createContext({
    document, window, location, FormData, structuredClone,
    localStorage: { getItem: (key) => storage.get(key), setItem: (key, value) => storage.set(key, value) },
    clearTimeout() {}, setTimeout() {},
  }));

  return {
    click(action, id, inDialog = false) {
      const button = { ...getElement('button'), dataset: { action, id }, attributes: {}, inDialog };
      listeners.get('document:click')({ target: { closest: () => button } });
      return button;
    },
    filter(name, value) {
      listeners.get('main:input')({ target: { name, value, form: { id: 'filters' } } });
    },
    submit(form, values, id, required = []) {
      const controls = required.map((name) => ({
        name, message: null, setCustomValidity(message) { this.message = message; }, reportValidity() {}, addEventListener() {},
      }));
      const target = { dataset: { form, id }, values, querySelectorAll: () => controls };
      listeners.get('document:submit')({ target, preventDefault() {} });
      return controls;
    },
    route(path) {
      location.hash = '#' + path;
      listeners.get('window:hashchange')();
    },
    dom: getElement,
    state: () => JSON.parse(storage.get(storageKey) ?? '{}'),
  };
}

test('busca aceita maiúsculas, acentos e espaços e combina categoria e acesso', () => {
  const app = boot();
  const results = () => app.dom('#results').innerHTML;
  const count = () => app.dom('#result-count').textContent;
  assert.equal(count(), '3 atividades encontradas');
  for (const word of ['  CERAMICA  ', 'Cerâmica', 'Atelie', 'VILA MARIANA']) {
    app.filter('search', word);
    assert.equal(count(), '1 atividade encontrada', word);
    assert.match(results(), /Cerâmica sem pressa/);
  }
  app.filter('search', 'acessivel');
  app.filter('type', 'Esporte');
  app.filter('access', 'Banheiro acessível');
  assert.equal(count(), '1 atividade encontrada');
  assert.match(results(), /Esporte no parque/);
  app.filter('type', 'Cultura');
  assert.equal(count(), '0 atividades encontradas');
  assert.match(results(), /Nenhuma atividade corresponde aos filtros/);
  app.click('reset');
  assert.equal(count(), '3 atividades encontradas');
  assert.equal(app.dom('[data-action="reset"]').hidden, true);
});

test('instruções escritas oferecidas pela oficina de cerâmica aparecem no filtro', () => {
  const app = boot();
  app.click('event', 'ceramica');
  assert.match(app.dom('dialog').innerHTML, /Instruções escritas disponíveis/);
  app.click('close');
  app.filter('access', 'Instruções escritas');
  assert.match(app.dom('#results').innerHTML, /Cerâmica sem pressa/);
  assert.match(app.dom('#results').innerHTML, /Clube de leitura de sábado/);
  assert.doesNotMatch(app.dom('#results').innerHTML, /Esporte no parque/);
});

test('perfil, publicação, resposta, local e nota apresentam texto digitado com escape', () => {
  const app = boot();
  const plain = '<mark prueba="A&B\'">';
  const escaped = '&lt;mark prueba=&quot;A&amp;B&#39;&quot;&gt;';
  const verify = () => {
    const contents = app.dom('main').innerHTML;
    assert(contents.includes(escaped));
    assert(!contents.includes(plain));
  };
  app.route('perfil');
  app.submit('profile', { name: ' ' + plain + ' ', region: plain, interests: plain });
  app.route('perfil');
  verify();
  assert.equal(app.state().profile.name, plain);

  app.route('comunidade');
  app.click('new-post');
  app.submit('post', { body: plain }, undefined, ['body']);
  verify();
  app.click('reply', 'exemplo1');
  app.submit('reply', { body: plain }, 'exemplo1', ['body']);
  assert(app.dom('main').innerHTML.includes('<p>' + escaped + '</p></li>'));
  assert.equal(app.state().replies[0].body, plain);

  app.route('mapa');
  app.click('new-place');
  app.submit('place', { name: plain, area: plain, physical: plain, sensory: plain, safety: plain }, undefined, ['name', 'area']);
  verify();
  const newPlaceId = app.state().places[0].id;
  app.click('note');
  app.submit('note', { category: 'Acesso físico', body: plain }, newPlaceId, ['body']);
  assert(app.dom('main').innerHTML.includes('<p>' + escaped + '</p><small>'));
  assert.equal(app.state().notes[0].place, newPlaceId);
});

test('formulário rejeita conteúdo composto só de espaços', () => {
  const app = boot();
  app.route('comunidade');
  app.click('new-post');
  const [body] = app.submit('post', { body: '    ' }, undefined, ['body']);
  assert.equal(body.message, 'Preencha este campo com algum texto.');
  assert.deepEqual(app.state(), {});
  assert.equal(app.dom('dialog').open, true);
});

test('salvos e interesse alternam de forma independente e persistem no recarregamento', () => {
  const storage = new Map();
  const app = boot(storage);
  app.click('save', 'ceramica');
  app.click('event', 'ceramica');
  assert.match(app.dom('dialog').innerHTML, /data-action="save" data-id="ceramica" aria-pressed="true"/);
  const interestButton = app.click('interest', 'ceramica', true);
  assert.equal(interestButton.attributes['aria-pressed'], 'true');
  assert.deepEqual(app.state().saved, ['ceramica']);
  assert.deepEqual(app.state().interest, ['ceramica']);
  app.click('close');

  const reopened = boot(storage, '#salvos');
  assert.match(reopened.dom('main').innerHTML, /Cerâmica sem pressa/);
  reopened.click('save', 'ceramica');
  assert.deepEqual(reopened.state().saved, []);
  assert.deepEqual(reopened.state().interest, ['ceramica']);
  assert.match(reopened.dom('main').innerHTML, /Cerâmica sem pressa/);
  reopened.click('event', 'ceramica');
  assert.match(reopened.dom('dialog').innerHTML, /data-action="interest" data-id="ceramica" aria-pressed="true"/);
  reopened.click('interest', 'ceramica', true);
  assert.deepEqual(reopened.state().interest, []);
  assert.match(reopened.dom('main').innerHTML, /Sua lista está vazia/);
});

test('ao limpar dados, a próxima observação usa o local do mapa exibido', () => {
  const app = boot();
  app.route('mapa');
  app.click('new-place');
  app.submit('place', { name: 'Local provisório', area: 'Bairro de exemplo' }, undefined, ['name', 'area']);
  app.route('perfil');
  app.click('clear');
  app.submit('clear', {});
  app.route('mapa');
  assert.match(app.dom('main').innerHTML, /id="place-title" tabindex="-1">Ateliê do Bairro/);
  app.click('note');
  assert.match(app.dom('dialog').innerHTML, /data-form="note" data-id="atelie"/);
});
