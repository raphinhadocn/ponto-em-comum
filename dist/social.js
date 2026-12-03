import { avatar, empty, formatDate, h, options, pageTitle, photo, section, sourceLink } from './ui.js';

export const topics = ['Convivência e amizades','Família','Escola e educação','Trabalho','Acessibilidade','Experiências pessoais','Esportes e lazer','Tecnologia assistiva','Dúvidas gerais'];

export function button(label, action, id = '', attributes = '') {
  return '<button type="button" class="button secondary" data-action="'+h(action)+'" data-id="'+h(id)+'" '+attributes+'>'+h(label)+'</button>';
}

export const signIn = '<a class="button" href="#entrar">Entrar</a>';

export function postCard(post, user) {
  const owner = post.author?.id === user?.id;
  const reports = ' data-kind="post"';
  const comments = post.comments.map(comment => '<li class="comment'+(comment.parentId?' child':'')+'"><strong>'+h(comment.author?.name)+'</strong> '+
    '<small class="muted">'+h(formatDate(comment.createdAt))+'</small><p class="comment-body">'+h(comment.body)+'</p>'+
    button('Responder','comment',post.id,'data-parent="'+h(comment.id)+'"')+button('Denunciar','report',comment.id,'data-kind="comment"')+'</li>').join('');
  return '<article class="post" id="post-'+h(post.id)+'"><header class="post-header">'+avatar(post.author,'small')+'<div><a href="#pessoa/'+h(post.author.username)+'"><strong>'+
    h(post.author.name)+'</strong></a><p class="hint">'+h(formatDate(post.createdAt))+(post.category?' · '+h(post.category):'')+'</p></div></header>'+
    '<p class="post-body">'+h(post.body)+'</p>'+photo(post.photo)+'<div class="actions">'+
    button((post.liked?'Retirar curtida':'Curtir')+' · '+post.likes,'like',post.id,'aria-pressed="'+post.liked+'"')+
    button('Comentar','comment',post.id)+button(post.saved?'Retirar dos salvos':'Salvar','save',post.id,'data-kind="post" aria-pressed="'+post.saved+'"')+
    (owner ? button('Excluir publicação','remove-post',post.id) : button('Denunciar','report',post.id,reports)+button('Bloquear perfil','block',post.author.id))+
    '</div>'+(comments?'<ul class="comments">'+comments+'</ul>':'')+'</article>';
}

export function postsView(posts, user) {
  return posts.length ? '<div class="post-list">'+posts.map(post=>postCard(post,user)).join('')+'</div>' :
    empty('A conversa pode começar com você','Ainda não há publicações para mostrar aqui.');
}

export function forumView(user, posts, filters) {
  return pageTitle('Fórum','Pergunte, troque experiências e converse sobre inclusão.',
    user ? button('Criar publicação','new-post') : signIn)+
    (user ? '<form class="filters" data-filter="forum"><label class="field">Buscar assunto<input type="search" name="search" value="'+h(filters.search)+'"></label>'+
    '<label class="field">Tema<select name="category">'+options(topics,filters.category,'Todos os temas')+'</select></label></form>'+postsView(posts,user) :
    empty('Entre para ver as conversas','Seu perfil permite participar da comunidade.',signIn));
}

export function clubsView(clubs,user) {
  return pageTitle('Clubes','Encontre comunidades por interesse ou abra um espaço para conversar.',user?button('Criar clube','new-club'):signIn)+
    '<div class="cards">'+clubs.map(club=>'<article class="card"><div class="card-image mint" aria-hidden="true"></div><p class="category">'+h(club.category)+
    '</p><h3>'+h(club.name)+'</h3><p>'+h(club.description)+'</p><div class="actions"><a class="button" href="#clube/'+h(club.id)+'">Abrir clube</a></div></article>').join('')+'</div>';
}

export function clubView(club, user, posts, members) {
  const joined = user?.joined.includes(club.id);
  return pageTitle(club.name,club.description,'<a class="text-button" href="#clubes">Voltar a clubes</a>')+
    '<div class="panel actions">'+(user?button(joined?'Sair do clube':'Entrar no clube','join',club.id,'aria-pressed="'+Boolean(joined)+'"'):signIn)+
    sourceLink(club.source,'Conhecer a organização')+
    (joined ? button('Publicar no clube','new-post',club.id) : '')+'</div>'+
    (club.source?'<p class="source-note">O clube nesta plataforma é um espaço de conversa. A organização gerencia inscrições em suas próprias atividades.</p>':'')+
    (user?section('Membros do clube','Membros visíveis neste aplicativo')+
    (members.length?'<ul class="tags">'+members.map(person=>'<li><a href="#pessoa/'+h(person.username)+'">'+h(person.name)+'</a></li>').join('')+'</ul>':'<p class="muted">Ainda sem membros.</p>')+
    section('Publicações')+postsView(posts,user):'');
}
