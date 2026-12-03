import { h, avatar, neura, empty, section, pageTitle, options, formatDate, normalize, tags } from './ui.js';
import { catalogo } from './catalogo.js';
import { recursos } from './recursos.js';
import { authView, profileView } from './perfil.js';
import { directoryView, recordDetails, mapView } from './diretorio.js';
import { button, clubsView, clubView, forumView, postsView, signIn, topics } from './social.js';
import { donationBoard, donationDetails, donationFields } from './doacoes.js';

const main = document.querySelector('main'), modal = document.querySelector('dialog'), nav = document.querySelector('nav');
const status = document.querySelector('#status');
const dirs = {eventos:'event',projetos:'project',apoio:'support',oportunidades:'opportunity'};
const records = {event:catalogo.events,project:catalogo.projects,support:recursos.support,opportunity:recursos.opportunities};
const state = {user:null, moderator:false, clubs:[], posts:[], members:[], places:[], reviews:[], filters:{}, route:'inicio', param:'', notices:[]};
const deviceKey='pertencer-ui';
let settings={};
try { settings=JSON.parse(localStorage.getItem(deviceKey)||'{}'); } catch {}
let pending=0, toastTimer, trigger, activeRecord;

async function api(path, method='GET', data) {
  const response=await fetch('/api/'+path,{method, ...(method==='GET'?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(data||{})})});
  const parsed=await response.json().catch(()=>({}));
  if (!response.ok) throw new Error(parsed.error||'O serviço não respondeu. Tente novamente.');
  return parsed;
}

function toast(message) {
  clearTimeout(toastTimer); status.textContent=message;
  toastTimer=setTimeout(()=>{status.textContent='';},4700);
}

function applySettings() {
  for (const [key,cls] of Object.entries({large:'large',contrast:'contrast',motion:'reduce-motion',simple:'simple'})) {
    document.documentElement.classList.toggle(cls,Boolean(settings[key]));
  }
}

function getRoute() {
  const path=location.hash.slice(1).split('/');
  return path.length>1 ? [path[0],path[1],path[2]] : [path[0]||'inicio'];
}

const allClubs=()=>[...catalogo.clubs,...state.clubs];
const allPlaces=()=>[...catalogo.places,...state.places];
const onRecord=(kind,id)=>records[kind]?.find(item=>item.id===id);
const chooseRoute=(route,id)=>{location.hash=route+(id?'/'+id:'');};
const configFor=()=>state.filters[state.route]||{};

function header() {
  const active={clube:'clubes',pessoa:'perfil',doacao:'doacoes'}[state.route]||state.route;
  for (const link of nav.querySelectorAll('a')) {
    if (link.hash==='#'+active) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
  const account=document.querySelector('.actor');
  account.innerHTML=state.user?avatar(state.user):'Entrar';
  account.setAttribute('aria-label',state.user?'Meu perfil':'Entrar na conta');
  const alerts=state.notices.filter(n=>!n.read).length;
  document.querySelector('[data-action="notifications"]').innerHTML='<span aria-hidden="true"></span>'+(alerts?'<b class="counter">'+alerts+'</b>':'');
}

function home() {
  const shortcuts=[['✦','Ver eventos','eventos','O que fazer em Palhoça'],['✿','Encontrar clubes','clubes','Pessoas com interesses em comum'],['◇','Conhecer projetos','projetos','Iniciativas que abrem caminhos'],['⌖','Explorar lugares','mapa','Condições antes de sair']];
  const quick=shortcuts.map(([symbol,title,href,body])=>'<a href="#'+href+'" class="quick-card"><span class="quick-icon" aria-hidden="true">'+symbol+
    '</span><span><strong>'+title+'</strong><small>'+body+'</small></span></a>').join('');
  const active=catalogo.events.filter(event=>!event.endAt||Date.parse(event.endAt)>=Date.now());
  const interests=state.user?.interests.map(normalize)||[];
  const recommended=active.map(item=>({item,score:interests.filter(i=>normalize([item.name,item.description,item.category].join(' ')).includes(i)).length}))
    .sort((a,b)=>b.score-a.score).slice(0,3).map(({item})=>item);
  const eventCards=recommended.map((item,i)=>'<article class="card"><div class="card-image '+['mint','yellow','blue'][i]+'" aria-hidden="true"></div>'+
    '<p class="category">'+h(item.category)+'</p><h3>'+h(item.name)+'</h3><p class="muted">'+h(item.date)+'</p>'+
    '<p>'+h(item.where)+'</p>'+tags(item.tags)+'<div class="actions">'+button('Ver evento','record',item.id,'data-kind="event"')+'</div></article>').join('');
  return '<section class="hero"><div class="hero-copy"><span class="location-label">Palhoça, Santa Catarina</span><h1>Tem lugar <em>pra você.</em></h1>'+
    '<p>Encontre pessoas com interesses parecidos, descubra o que acontece perto de você e participe no seu ritmo.</p><div class="actions"><a class="button" href="#eventos">Explorar atividades</a>'+
    (state.user?'<a class="button secondary" href="#perfil">Meu perfil</a>':'<a class="button secondary" href="#cadastro">Criar minha conta</a>')+'</div></div>'+
    '<div class="hero-art">'+neura('feliz')+'</div></section><aside class="neura-note">'+neura('curiosa')+'<p><strong>'+
    (state.user?'Oi, '+h(state.user.name.split(/\s+/)[0])+'!':'Oi, eu sou a Neura!')+
    '</strong> Quer encontrar sua próxima atividade? '+button('Como começar','help')+'</p></aside>'+
    section('O que você quer fazer?')+'<div class="quick-grid">'+quick+'</div>'+
    '<div class="neura-note">'+neura('acolhe')+'<p>Tem um equipamento que pode servir a outra pessoa? <a class="text-button" href="#doacoes">Veja a aba Doações</a></p></div>'+
    section(interests.length?'Sugestões para você':'Agenda de Palhoça','Veja o que os organizadores divulgaram.','<a class="text-button" href="#eventos">Todos os eventos</a>')+
    (eventCards?'<div class="cards">'+eventCards+'</div>':empty('Encontre iniciativas que acontecem o ano todo','Veja projetos e atividades recorrentes.','<a class="button" href="#projetos">Explorar projetos</a>'))+
    (state.user&&state.posts.length?section('Na comunidade')+postsView(state.posts.slice(0,3),state.user):'');
}

function profileLists() {
  const user=state.user, saved=user.saved;
  return {
    events:catalogo.events.filter(i=>user.interest.includes(i.id)||saved.event.includes(i.id)),
    clubs:allClubs().filter(i=>user.joined.includes(i.id)),projects:catalogo.projects.filter(i=>saved.project.includes(i.id)),
    opportunities:recursos.opportunities.filter(i=>saved.opportunity.includes(i.id)),
    posts:state.posts.filter(p=>p.author?.id===user.id)
  };
}

function savedView() {
  const user=state.user;
  if (!user) return pageTitle('Meus salvos')+empty('Guarde o que importa','Entre na conta para recuperar seus itens.',signIn);
  const items=Object.entries(records).flatMap(([kind,list])=>list.filter(record=>user.saved[kind]?.includes(record.id) ||
    (kind==='event'&&user.interest.includes(record.id))).map(item=>({kind,item})));
  const posts=state.posts.filter(p=>p.saved);
  return pageTitle('Meus salvos','Eventos de interesse e itens guardados para rever.')+
    (items.length?'<div class="cards">'+items.map(({kind,item})=>'<article class="card"><p class="category">'+h(item.category)+'</p><h3>'+h(item.name)+'</h3>'+
      button('Ver detalhes','record',item.id,'data-kind="'+kind+'"')+'</article>').join('')+'</div>':'')+
    (posts.length?section('Publicações')+postsView(posts,user):'')+
    (!items.length&&!posts.length?empty('Sua lista está vazia','Experimente salvar um evento, projeto, oportunidade ou publicação.','<a class="button" href="#eventos">Ver eventos</a>'):'');
}

function view() {
  const {route,param,user,posts,members,reviews}=state;
  if (Object.hasOwn(dirs,route)) return directoryView(route,records[dirs[route]],configFor(),user)+
    '<p class="source-note">Catálogo de Palhoça, SC. Fontes consultadas em '+h(catalogo.verifiedOn)+'. Consulte a organização para confirmar condições e horários.</p>';
  if (route==='perfil') return user?profileView(user,profileLists())+'<div class="actions">'+button('Perfis bloqueados','blocks')+
    (state.moderator?button('Fila de revisão humana','moderation'):'')+'</div>':authView('login');
  if (route==='entrar'||route==='cadastro') return user?profileView(user,profileLists()):authView(route==='cadastro'?'register':'login');
  if (route==='salvos') return savedView();
  if (route==='doacoes') return donationBoard(state.board,configFor(),user);
  if (route==='doacao') return donationDetails(state.donation,user);
  if (route==='clubes') return clubsView(allClubs(),user);
  if (route==='forum') return forumView(user,posts,configFor());
  if (route==='mapa') return mapView(allPlaces(),param||allPlaces()[0],reviews,configFor(),user);
  if (route==='clube') {
    const club=allClubs().find(item=>item.id===param);
    return club?clubView(club,user,posts,members):pageTitle('Clube')+empty('Clube não encontrado','Veja os clubes disponíveis.','<a href="#clubes" class="button">Ver clubes</a>');
  }
  if (route==='pessoa') {
    const person=state.person;
    return !person?pageTitle('Perfil da comunidade')+empty('Perfil indisponível','Entre na conta ou procure um perfil visível.',signIn):
      pageTitle(person.name,'@'+person.username,avatar(person,'large'))+'<div class="panel">'+
      (person.city?'<p>'+h(person.city)+' · '+h(person.state)+'</p>':'')+'<p>'+h(person.bio)+'</p>'+tags(person.interests)+
      (person.id!==user.id?'<div class="actions">'+button('Denunciar perfil','report',person.id,'data-kind="user"')+button('Bloquear perfil','block',person.id)+'</div>':'')+'</div>';
  }
  return home();
}

function render(focus=false) {
  const current=document.activeElement;
  const input=current?.form?.dataset.filter ? {name:current.name,pos:current.selectionStart} : null;
  main.innerHTML=view();
  header();
  if (focus) { window.scrollTo({top:0,behavior:'instant'}); main.focus({preventScroll:true}); }
  else if(input) {
    const next=[...main.querySelectorAll('[data-filter] [name]')].find(el=>el.name===input.name);
    next?.focus();
    if (next?.setSelectionRange&&input.pos!=null) next.setSelectionRange(input.pos,input.pos);
  }
}

async function refresh(focus=false) {
  const revision=++pending;
  const [route,param,recordKey]=getRoute();
  Object.assign(state,{route,param,posts:[],members:[],reviews:[],person:null,donation:null});
  const jobs={};
  if (route==='clubes'||route==='clube'||route==='perfil'||route==='inicio') jobs.clubs=api('clubs');
  if (route==='mapa') {
    jobs.places=api('places');
    jobs.reviews=api('places/'+(param||catalogo.places[0]?.id)+'/reviews');
  }
  if (route==='doacoes') {
    const f=configFor(), scope=state.user ? f.scope||'public' : 'public';
    const query=new URLSearchParams({scope,status:f.status??(scope==='public'?'available':''),category:f.category||'',q:f.search||'',page:String(f.page||1)});
    jobs.board=api('donations?'+query).then(board=>({board}));
  }
  if (route==='doacao'&&param) jobs.donation=api('donations/'+encodeURIComponent(param));
  if (state.user) {
    if (route==='forum') {
      const f=configFor(); jobs.posts=api('feed?'+new URLSearchParams({category:f.category||'',q:f.search||''}));
    }
    if (route==='clube'&&param) {
      jobs.posts=api('feed?club='+encodeURIComponent(param));
      jobs.members=api('clubs/'+encodeURIComponent(param)+'/members');
    }
    if (['perfil','salvos','inicio'].includes(route)) jobs.posts=api('feed?scope=all');
    if (route==='pessoa'&&param) jobs.person=api('people/'+encodeURIComponent(param));
    jobs.notifications=api('notifications');
  }
  const result=await Promise.allSettled(Object.values(jobs));
  if (revision!==pending) return;
  for (const [i,k] of Object.keys(jobs).entries()) {
    const item=result[i];
    if (item.status==='fulfilled') state[k==='notifications'?'notices':k]=item.value[k];
    else toast(item.reason.message);
  }
  render(focus);
  if (route==='item'&&Object.hasOwn(records,param)) showRecord(param,recordKey);
}

function show(title,html, opener=document.activeElement) {
  if (!modal.open) trigger=opener;
  modal.innerHTML='<header class="dialog-head"><h2 id="dialog-title">'+h(title)+'</h2><button type="button" class="icon-button" data-action="close" aria-label="Fechar">×</button></header>'+html;
  if (!modal.open) modal.showModal();
}

function showRecord(kind,id) {
  const item=onRecord(kind,id);
  if (!item) return;
  activeRecord={kind,id};
  show(item.name,recordDetails(item,kind,state.user).replace(/<h2 id="dialog-title">.*?<\/h2>/,''));
}

function formDialog(title,name,fields,attributes='') {
  show(title,'<form class="fields" data-form="'+h(name)+'" '+attributes+'>'+fields+
    '<p class="form-error" role="alert"></p><div class="actions"><button class="button" type="submit">Salvar</button></div></form>');
}

function needUser() {
  if (state.user) return true;
  show('Entre para continuar',empty('Faça parte do Pertencer','Crie uma conta para guardar seus interesses e participar.',signIn+' <a class="button secondary" href="#cadastro">Criar conta</a>'));
  return false;
}

const field=(label,name,attrs='')=>'<label class="field">'+h(label)+'<input name="'+h(name)+'" '+attrs+'></label>';
const memo=(label,name='body',required=false)=>'<label class="field">'+h(label)+'<textarea name="'+h(name)+'" rows="4" '+(required?'required':'')+' maxlength="2500"></textarea></label>';
const imageField='<label class="field">Foto opcional <small>JPG, PNG ou WebP, até 240 KB. Compartilhe fotos que você tenha permissão para usar.</small><input name="photo" type="file" accept="image/jpeg,image/png,image/webp"></label>';

async function updateUser() {
  const current=await api('me'); state.user=current.user; state.moderator=current.moderator;
}

async function share(url,title) {
  if (navigator.share) {
    try { await navigator.share({title,url}); return; } catch(error){ if(error.name==='AbortError') return; }
  }
  if (navigator.clipboard) {
    try { await navigator.clipboard.writeText(url); toast('Link copiado.'); return; } catch {}
  }
  show('Compartilhar','<label class="field">Copie este link<input readonly value="'+h(url)+'"></label>');
}

const privacy='<p>A conta guarda nome, nome de usuário, e-mail, data de nascimento, cidade e preferências escolhidas. Senhas são protegidas por derivação criptográfica. O e-mail, aniversário e preferências de acessibilidade ficam privados.</p><p>Nome público, avatar, apresentação, interesses e conteúdo são visíveis a participantes. A cidade fica privada até você habilitar sua exibição. Use o perfil para editar ou excluir seus dados e a função de denúncia para solicitar revisão.</p><p>Na aba Doações, o contato privado do anunciante fica acessível à pessoa escolhida enquanto a reserva estiver ativa. A mensagem de interesse fica visível ao anunciante.</p><p>Sites oficiais e serviços de mapas têm suas próprias políticas. Ao abrir esses links, você sai do Pertencer.</p>';
const terms='<p>O cadastro neste MVP é para pessoas de 18 anos ou mais. Responsáveis podem consultar atividades públicas para crianças. Respeite as diferenças e publique somente conteúdo que você pode compartilhar.</p><p>O Pertencer reúne informações de organizações. Confirme datas, vagas, requisitos e recursos de acesso pelos links oficiais. Expressar interesse no Pertencer não reserva ingresso ou vaga.</p><p>Assédio, discriminação e exposição de dados pessoais podem ser denunciados para revisão humana.</p>';

async function actionHandler(el) {
  const {action,id,kind,parent,scope,recipient}=el.dataset;
  const pressed=el.getAttribute('aria-pressed')==='true';
  if (action==='navigation') {
    el.setAttribute('aria-expanded',String(nav.classList.toggle('open')));
    el.setAttribute('aria-label',nav.classList.contains('open')?'Fechar menu':'Abrir menu'); return;
  }
  if (action==='close') return modal.close();
  if (action==='donation-scope') {
    if (scope!=='public'&&!needUser()) return;
    state.filters.doacoes={scope}; return refresh();
  }
  if (action==='donation-page') {
    (state.filters.doacoes??={}).page=Number(id); return refresh(true);
  }
  if (action==='record') return showRecord(kind,id);
  if (action==='show-place') {
    if (modal.open) modal.close();
    if (state.route==='mapa'&&state.param===id) return document.querySelector('#place-title')?.focus();
    chooseRoute('mapa',id); return;
  }
  if (action==='privacy'||action==='terms') return show(action==='privacy'?'Privacidade':'Termos de uso',action==='privacy'?privacy:terms);
  if (action==='help') return show('Ajuda da Neura',neura('explica')+'<p>Em Eventos, filtre pelas condições que importam para você. Em Mapa, veja endereços e avaliações. Entre para conversar nos clubes e guardar suas atividades.</p><div class="actions"><a href="#eventos" class="button">Ver eventos</a><a href="#apoio" class="button secondary">Central de Apoio</a></div>');
  if (action==='preferences') {
    return formDialog('Preferências de acessibilidade','access',Object.entries({large:'Aumentar texto',contrast:'Maior contraste',motion:'Reduzir movimento',simple:'Interface simplificada'})
      .map(([k,label])=>'<label class="check"><input type="checkbox" name="'+k+'" '+(settings[k]?'checked':'')+'>'+label+'</label>').join(''));
  }
  if (action==='share-record') {
    const item=onRecord(kind,id); if(item) return share(location.origin+'/#item/'+kind+'/'+id,item.name);
    return;
  }
  if (!needUser()) return;
  if (action==='donation-new'||action==='donation-edit') {
    const item=action==='donation-edit'?state.donation:null;
    const board=state.board||await api('donations');
    return formDialog(item?'Editar anúncio':'Anunciar equipamento','donation',donationFields(item,board),'data-id="'+h(item?.id)+'"');
  }
  if (action==='donation-interest') return formDialog('Manifestar interesse','donation-interest',
    '<label class="field">Mensagem para quem anunciou <small>Opcional. Evite incluir telefone, endereço ou dados de saúde.</small><textarea name="note" rows="4" maxlength="500"></textarea></label>','data-id="'+h(id)+'"');
  if (action==='donation-reserve') return formDialog('Aceitar interesse','donation-reserve',
    '<p>Ao confirmar, a pessoa poderá ver o contato que você informou para combinar a retirada.</p>','data-id="'+h(id)+'" data-recipient="'+h(recipient)+'"');
  if (action==='donation-status') {
    const next=el.dataset.status;
    if (next==='donated') return formDialog('Confirmar doação','donation-status',
      '<p>Confirme se você já entregou o equipamento. O anúncio sairá da lista de disponíveis.</p>','data-id="'+h(id)+'" data-status="donated"');
    await api('donations/'+id+'/status','PATCH',{status:next}); await refresh(); toast('Situação atualizada.'); return;
  }
  if (action==='donation-withdraw') {
    await api('donations/'+id+'/interest','DELETE'); await refresh(); toast('Interesse cancelado.'); return;
  }
  if (action==='profile-share') return share(location.origin+'/#pessoa/'+state.user.username,state.user.name+' no Pertencer');
  if (action==='notifications') {
    state.notices=(await api('notifications')).notifications; header();
    return show('Notificações',state.notices.length ?
      '<div class="post-list">'+state.notices.map(n=>'<article class="post"><p>'+h(n.text)+'</p><p class="hint">'+h(formatDate(n.createdAt))+'</p>'+
        (n.kind==='donation'?'<a class="text-button" href="#doacao/'+h(n.entityId)+'">Ver anúncio</a>':'')+
        (n.read?'':button('Marcar como lida','read',n.id))+'</article>').join('')+'</div>'+button('Marcar todas como lidas','read') :
      empty('Tudo em dia','Quando houver novidades, elas aparecem aqui.'));
  }
  if (action==='read') { await api('notifications/read','PUT',id?{id}:{}); return actionHandler({dataset:{action:'notifications'}}); }
  if (action==='logout') { await api('logout','POST'); state.user=null; state.notices=[]; delete state.filters.doacoes; chooseRoute('inicio'); toast('Você saiu da conta.'); return; }
  if (action==='new-club') return formDialog('Criar clube','club',field('Nome','name','required maxlength="90"')+field('Categoria','category','required maxlength="60"')+memo('Qual o propósito do clube?','description',true));
  if (action==='new-post') return formDialog(id?'Publicar no clube':'Criar publicação','post',
    (id?'':'<label class="field">Tema<select name="category" required>'+options(topics,'','Selecione um tema')+'</select></label>')+memo('Sua publicação')+imageField,'data-id="'+h(id||'')+'"');
  if (action==='comment') return formDialog('Escrever comentário','comment',memo('Comentário','body',true),'data-id="'+h(id)+'" data-parent="'+h(parent)+'"');
  if (action==='new-place'||action==='edit-place') {
    const item=action==='edit-place'?allPlaces().find(place=>place.id===id):{};
    if(!item) return;
    return formDialog(item.id?'Editar local':'Cadastrar local','place',field('Nome do local','name','required maxlength="110" value="'+h(item.name)+'"')+
      field('Endereço público em Palhoça','address','required maxlength="200" value="'+h(item.address)+'"')+
      '<label class="field">Categoria<select name="category" required>'+options(['Espaço cultural','Restaurante','Parque','Praça','Escola','Centro esportivo','Academia','Cinema','Teatro','Museu','Praia','Comércio'],item.category,'Selecione')+'</select></label>'+
      '<label class="field">Descrição<textarea name="description" rows="4" required maxlength="1000">'+h(item.description)+'</textarea></label>'+imageField,'data-id="'+h(item.id)+'"');
  }
  if (action==='review') return formDialog('Avaliar condições de acesso','review',
    ['physical','sensory','service'].map((key,i)=>'<label class="field">'+['Acesso físico','Ambiente sensorial','Atendimento'][i]+'<select name="'+key+'">'+options(['1','2','3','4','5'],'','Prefiro deixar sem nota')+'</select></label>').join('')+memo('O que você observou?')+imageField,'data-id="'+h(id)+'"');
  if (action==='report') return formDialog('Enviar denúncia','report',memo('Explique o motivo','reason',true),'data-id="'+h(id)+'" data-kind="'+h(kind)+'"');
  if (action==='block') return formDialog('Bloquear perfil','block','<p>As interações entre as duas contas deixam de aparecer. Você pode desfazer o bloqueio pelo perfil.</p>','data-id="'+h(id)+'"');
  if (action==='blocks') {
    const people=(await api('blocks')).people;
    return show('Perfis bloqueados',people.length?people.map(p=>'<p>'+h(p.name)+' '+button('Desbloquear','unblock',p.id)+'</p>').join(''):'<p>Você ainda não bloqueou perfis.</p>');
  }
  if (action==='unblock') { await api('blocks/'+id,'PUT',{enabled:false}); return actionHandler({dataset:{action:'blocks'}}); }
  if (action==='moderation') {
    const {reports}=await api('moderation');
    return show('Fila de revisão humana',reports.length?reports.map(r=>'<article class="post"><p>'+h(r.targetType)+' · '+h(r.targetId)+'</p><p>'+h(r.reason)+'</p><p>'+h(r.status)+'</p>'+
      button('Marcar como revisada','resolve-report',r.id)+'</article>').join(''):'<p>Nenhuma denúncia registrada.</p>');
  }
  if(action==='resolve-report') {await api('moderation/'+id,'PATCH',{status:'resolved'});return actionHandler({dataset:{action:'moderation'}});}
  if (action==='delete-account') return formDialog('Excluir minha conta','delete', '<p>Confirme com sua senha para apagar sua conta e suas contribuições.</p>'+field('Senha','password','required type="password" autocomplete="current-password"'));
  if (action==='remove-post') return formDialog('Excluir publicação','remove-post','<p>Confirme para apagar a publicação e seus comentários.</p>','data-id="'+h(id)+'"');
  const changes={save:'saved/'+kind+'/'+id,interest:'interest/'+id,join:'memberships/'+id,like:'posts/'+id+'/like'};
  if(Object.hasOwn(changes,action)) {
    await api(changes[action],'PUT',{enabled:!pressed}); await updateUser();
    if (modal.open&&activeRecord) showRecord(activeRecord.kind,activeRecord.id);
    await refresh(); toast('Atualizado.');
  }
}

function readPhoto(file) {
  if (!file?.size) return Promise.resolve('');
  if (file.size>240000 || !/^image\/(jpeg|png|webp)$/.test(file.type)) return Promise.reject(new Error('Use uma foto JPG, PNG ou WebP com até 240 KB.'));
  return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('Não foi possível abrir a foto.'));reader.readAsDataURL(file);});
}

async function submit(form) {
  const fd=new FormData(form), data=Object.fromEntries(fd), {form:kind,id,parent,kind:targetType}=form.dataset;
  if (kind==='access') {
    settings=Object.fromEntries(['large','contrast','motion','simple'].map(k=>[k,fd.has(k)]));
    try {localStorage.setItem(deviceKey,JSON.stringify(settings));} catch {}
    applySettings(); modal.close(); toast('Preferências aplicadas.'); return;
  }
  if (kind==='login'||kind==='register') {
    if (kind==='register') data.acceptTerms=fd.has('acceptTerms');
    const result=await api(kind,'POST',data); state.user=result.user;
    await updateUser(); chooseRoute(kind==='register'?'perfil':'inicio'); toast(kind==='register'?'Bem-vindo! Complete seu perfil.':'Você entrou no Pertencer.'); return;
  }
  if (kind==='profile') {
    const interests=[...new Set([...fd.getAll('interest'),...String(data.otherInterests||'').split(',').map(value=>value.trim()).filter(Boolean)])];
    await api('profile','PATCH',{name:data.name,city:data.city,state:data.state,avatar:data.avatar,bio:data.bio,interests,
      preferences:{access:fd.getAll('accessPreference'),social:fd.getAll('socialPreference'),activityMode:data.activityMode},locationPublic:fd.has('locationPublic'),notify:fd.has('notify')});
    await updateUser(); render(); toast('Perfil atualizado.'); return;
  }
  if (fd.has('photo')) data.photo=await readPhoto(fd.get('photo'));
  if (kind==='donation') {
    const result=await api(id?'donations/'+id:'donations',id?'PATCH':'POST',{...data,removePhoto:fd.has('removePhoto')});
    modal.close();
    if (id) await refresh();
    else { state.filters.doacoes={scope:'mine'}; chooseRoute('doacao',result.id); }
    toast(id?'Anúncio atualizado.':'Equipamento anunciado.'); return;
  }
  if (kind==='donation-interest'||kind==='donation-reserve'||kind==='donation-status') {
    if (kind==='donation-interest') await api('donations/'+id+'/interest','POST',{note:data.note});
    else await api('donations/'+id+'/status','PATCH',kind==='donation-reserve'?
      {status:'reserved',recipientId:form.dataset.recipient}:{status:form.dataset.status});
    modal.close(); await refresh();
    toast(kind==='donation-interest'?'Interesse enviado.':kind==='donation-reserve'?'Equipamento reservado.':'Equipamento marcado como doado.');
    return;
  }
  if (kind==='club') {
    const club=await api('clubs','POST',data); modal.close(); await updateUser(); chooseRoute('clube',club.id); return;
  }
  if (kind==='place') {
    const place=await api(id?'places/'+id:'places',id?'PATCH':'POST',data);
    modal.close();
    if(id) {await refresh();toast('Local atualizado.');}
    else chooseRoute('mapa',place.id);
    return;
  }
  if (kind==='delete') {
    await api('account','DELETE',data); state.user=null; state.notices=[]; delete state.filters.doacoes; modal.close(); chooseRoute('inicio'); toast('Conta excluída.'); return;
  }
  if (kind==='post') await api('posts','POST',{...data,kind:id?'club':'forum',clubId:id});
  if (kind==='comment') await api('posts/'+id+'/comments','POST',{body:data.body,parentId:parent||null});
  if (kind==='review') await api('places/'+id+'/reviews','PUT',{...data,...Object.fromEntries(['physical','sensory','service'].map(k=>[k,data[k]?Number(data[k]):null]))});
  if (kind==='report') await api('reports','POST',{targetId:id,targetType,reason:data.reason});
  if (kind==='block') await api('blocks/'+id,'PUT',{enabled:true});
  if (kind==='remove-post') await api('posts/'+id,'DELETE');
  if (modal.open) modal.close();
  await refresh(); toast(kind==='report'?'Denúncia enviada para revisão humana.':'Alteração salva.');
}

document.addEventListener('click',async event=>{
  const action=event.target.closest('[data-action]');
  if (!action) return;
  try { await actionHandler(action); } catch(error) { toast(error.message); }
});
document.addEventListener('submit',async event=>{
  const form=event.target;
  if (form.dataset.filter) {event.preventDefault();return;}
  if (!form.dataset.form) return;
  event.preventDefault();
  const area=form.querySelector('.form-error');
  if (area) {area.textContent='';area.hidden=false;}
  const controls=[...form.querySelectorAll('button[type="submit"]')]; controls.forEach(control=>control.disabled=true);
  try {await submit(form);} catch(error) {if(area) area.textContent=error.message;else toast(error.message);}
  finally {controls.forEach(control=>control.disabled=false);}
});
let filterTimer;
document.addEventListener('input',event=>{
  if (!event.target.form?.dataset.filter) return;
  const filters=state.filters[state.route]??={};
  filters[event.target.name]=event.target.value;
  if (state.route==='doacoes') filters.page=1;
  clearTimeout(filterTimer);
  if(state.route==='forum'||state.route==='doacoes') filterTimer=setTimeout(()=>void refresh(),230);
  else render();
});
document.querySelector('.skip').addEventListener('click',event=>{event.preventDefault();main.focus();});
window.addEventListener('hashchange',()=>{
  if(modal.open) modal.close();
  nav.classList.remove('open');document.querySelector('.mobile-toggle').setAttribute('aria-expanded','false');
  void refresh(true);
});
modal.addEventListener('close',()=>{activeRecord=null;if(trigger?.isConnected)trigger.focus();});
applySettings();
try { await updateUser(); } catch (error) { toast(error.message); }
await refresh();
