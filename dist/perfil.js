import { avatar, avatars, empty, h, options, pageTitle } from './ui.js';

const states = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA',
  'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN',
  'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'
];
const interestChoices = ['Cultura', 'Esporte', 'Natureza', 'Convivência', 'Educação', 'Tecnologia', 'Voluntariado', 'Trabalho'];
const accessChoices = ['Acesso sem degraus', 'Banheiro acessível', 'Libras', 'Audiodescrição', 'Ambiente tranquilo', 'Espaço para pausa'];
const socialChoices = ['Grupos pequenos', 'Conhecer pessoas', 'Participar com acompanhante', 'Observar antes de participar'];
const activityModes = ['Presencial', 'Online', 'Qualquer formato'];

function locationFields(city = '', state = '') {
  return `
    <div class="form-grid">
      <label class="field">Cidade
        <input name="city" autocomplete="address-level2" value="${h(city)}" required>
      </label>
      <label class="field">Estado
        <select name="state" autocomplete="address-level1" required>${options(states, state, 'Selecione a UF')}</select>
      </label>
    </div>`;
}

function avatarFields(person = {}) {
  const current = Object.hasOwn(avatars, person.avatar) ? person.avatar : 'lilas';
  const choices = Object.entries(avatars).map(([key, label]) => `
      <label class="avatar-choice">
        <input type="radio" name="avatar" value="${h(key)}"${key === current ? ' checked' : ''}>
        ${avatar({ name: person.name, avatar: key })}
        <span>${h(label)}</span>
      </label>`).join('');
  return `
    <fieldset class="avatar-picker">
      <legend>Escolha um avatar</legend>
      <div class="avatar-options">${choices}</div>
    </fieldset>`;
}

function checkboxFields(name, choices, selected = []) {
  const checkedValues = new Set(Array.isArray(selected) ? selected : []);
  return choices.map((choice) => `
      <label class="check">
        <input type="checkbox" name="${h(name)}" value="${h(choice)}"${checkedValues.has(choice) ? ' checked' : ''}>
        <span>${h(choice)}</span>
      </label>`).join('');
}

function adultCutoff() {
  const today = new Date();
  const year = today.getFullYear() - 18;
  const month = today.getMonth();
  const lastDay = new Date(year, month + 1, 0).getDate();
  const day = Math.min(today.getDate(), lastDay);
  return [year, month + 1, day].map((value) => String(value).padStart(2, '0')).join('-');
}

export function authView(mode = 'login') {
  if (mode !== 'register') {
    return pageTitle('Entre no Pertencer', 'Acompanhe atividades, encontre grupos e guarde seus favoritos.') + `
      <section class="panel auth-panel">
        <form id="form" data-form="login" class="fields">
          <label class="field">E-mail ou nome de usuário
            <input name="identity" autocomplete="username" autocapitalize="none" spellcheck="false" required>
          </label>
          <label class="field">Senha
            <input name="password" type="password" autocomplete="current-password" required>
          </label>
          <div class="actions">
            <button class="button primary" type="submit">Entrar</button>
            <a class="button secondary" href="#cadastro">Criar conta</a>
          </div>
        </form>
        <button class="text-button" type="button" data-action="privacy">Privacidade</button>
      </section>`;
  }

  return pageTitle('Crie sua conta', 'Cadastro para pessoas a partir de 18 anos. A participação com responsável está prevista para uma etapa futura.') + `
    <section class="panel auth-panel">
      <form id="form" data-form="register" class="fields">
        <label class="field">Nome
          <input name="name" autocomplete="name" required>
        </label>
        <label class="field">Nome de usuário
          <input name="username" autocomplete="username" autocapitalize="none" spellcheck="false" required>
        </label>
        <div class="form-grid">
          <label class="field">Data de nascimento
            <input type="date" name="birthDate" autocomplete="bday" max="${adultCutoff()}" required>
          </label>
          <label class="field">E-mail
            <input type="email" name="email" autocomplete="email" autocapitalize="none" required>
          </label>
        </div>
        <div class="form-grid">
          <label class="field">Senha
            <input type="password" name="password" autocomplete="new-password" required>
          </label>
          <label class="field">Confirme a senha
            <input type="password" name="confirmPassword" autocomplete="new-password" required>
          </label>
        </div>
        ${locationFields('Palhoça', 'SC')}
        ${avatarFields()}
        <div class="actions">
          <button class="text-button" type="button" data-action="terms">Ler termos de uso</button>
          <button class="text-button" type="button" data-action="privacy">Ler política de privacidade</button>
        </div>
        <label class="check">
          <input type="checkbox" name="acceptTerms" value="true" required>
          <span>Li e aceito os termos de uso e a política de privacidade.</span>
        </label>
        <div class="actions">
          <button class="button primary" type="submit">Criar conta</button>
          <a class="button secondary" href="#entrar">Já tenho conta</a>
        </div>
      </form>
    </section>`;
}

function membershipLists(lists) {
  const sections = [
    { items: lists.events, title: 'Meus eventos', route: 'eventos', link: 'Explorar eventos' },
    { items: lists.clubs, title: 'Meus clubes', route: 'clubes', link: 'Encontrar clubes' },
    { items: lists.projects, title: 'Projetos salvos', route: 'projetos', link: 'Ver projetos' },
    { items: lists.opportunities, title: 'Oportunidades salvas', route: 'oportunidades', link: 'Ver oportunidades' },
    { items: lists.posts, title: 'Publicações', route: 'forum', link: 'Visitar o fórum' }
  ];
  return sections.map(({ items = [], title, route, link }) => `
    <section class="panel profile-list">
      <h3>${h(title)}</h3>
      ${items.length ? `<ul>${items.map((item) => `
        <li>${h(item.name || item.title || item.body || 'Publicação')}</li>`).join('')}</ul>` : ''}
      <a class="text-button" href="#${route}">${h(link)}</a>
    </section>`).join('');
}

export function profileView(user, lists = {}) {
  if (!user) return authView();
  const interests = Array.isArray(user.interests) ? user.interests : [];
  const otherInterests = interests.filter((interest) => !interestChoices.includes(interest));
  const preferences = user.preferences ?? {};
  const locality = [user.city, user.state].filter(Boolean).join(', ');
  const account = `
    <section class="panel profile-summary">
      ${avatar(user, 'large')}
      <div>
        <h2>${h(user.name)}</h2>
        <p class="muted">@${h(user.username)}${locality ? ' · ' + h(locality) : ''}</p>
      </div>
      <div class="actions">
        <button type="button" class="button secondary" data-action="profile-share">Compartilhar perfil</button>
        <button type="button" class="button secondary" data-action="logout">Sair da conta</button>
      </div>
    </section>`;
  const noActivity = !Object.values(lists).some((items) => Array.isArray(items) && items.length);
  const activity = `
    <section aria-labelledby="profile-activity-title">
      <div class="section-title">
        <div><h2 id="profile-activity-title">Minhas atividades</h2></div>
        <a class="button secondary" href="#salvos">Ver salvos</a>
      </div>
      ${noActivity ? empty('Seu perfil está pronto para explorar', 'Salve oportunidades, participe de clubes e acompanhe seus eventos por aqui.') : ''}
      <div class="cards profile-lists">${membershipLists(lists)}</div>
    </section>`;

  return pageTitle('Meu perfil', 'Gerencie como você participa e o que aparece no seu perfil público.') + account + `
    <section class="panel profile-edit">
      <h2>Editar perfil</h2>
      <form id="form" data-form="profile" class="fields">
        <label class="field">Nome
          <input name="name" autocomplete="name" value="${h(user.name)}" required>
        </label>
        ${locationFields(user.city, user.state)}
        ${avatarFields(user)}
        <label class="field">Sobre mim
          <textarea name="bio" rows="3">${h(user.bio)}</textarea>
        </label>
        <fieldset>
          <legend>Interesses</legend>
          <div class="check-grid">${checkboxFields('interest', interestChoices, interests)}</div>
          <label class="field">Outros interesses
            <input name="otherInterests" value="${h(otherInterests.join(', '))}" aria-describedby="interests-hint">
          </label>
          <p id="interests-hint" class="hint">Se preferir, escreva mais de um interesse e separe por vírgulas.</p>
        </fieldset>
        <fieldset>
          <legend>Preferências de acessibilidade</legend>
          <div class="check-grid">${checkboxFields('accessPreference', accessChoices, preferences.access)}</div>
        </fieldset>
        <fieldset>
          <legend>Preferências de participação</legend>
          <div class="check-grid">${checkboxFields('socialPreference', socialChoices, preferences.social)}</div>
          <label class="field">Formato de atividade
            <select name="activityMode">${options(activityModes, preferences.activityMode, 'Selecione se quiser')}</select>
          </label>
        </fieldset>
        <fieldset>
          <legend>Privacidade e notificações</legend>
          <label class="check">
            <input type="checkbox" name="locationPublic" value="true"${user.locationPublic ? ' checked' : ''}>
            <span>Mostrar minha cidade e meu estado no perfil público</span>
          </label>
          <label class="check">
            <input type="checkbox" name="notify" value="true"${user.notify ? ' checked' : ''}>
            <span>Receber notificações no Pertencer</span>
          </label>
          <button type="button" class="text-button" data-action="privacy">Política de privacidade</button>
        </fieldset>
        <div class="actions">
          <button class="button primary" type="submit">Salvar alterações</button>
        </div>
      </form>
    </section>
    ${activity}
    <section class="panel profile-account">
      <h2>Conta</h2>
      <button type="button" class="button danger" data-action="delete-account">Excluir minha conta</button>
    </section>`;
}
