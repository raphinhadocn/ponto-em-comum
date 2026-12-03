import { empty, formatDate, h, options, pageTitle, photo } from './ui.js';
import { button, signIn } from './social.js';

const statuses = { available:'Disponível', reserved:'Reservado', donated:'Doado', archived:'Arquivado' };

const scopeButton = (label, scope, chosen) => (
  '<button type="button" class="button secondary" data-action="donation-scope" data-scope="'+scope+
  '" aria-pressed="'+(scope===chosen)+'">'+label+'</button>'
);

function label(item) {
  return '<span class="donation-status donation-'+h(item.status)+'">'+h(statuses[item.status])+'</span>';
}

export function donationBoard(board, filters, user) {
  const {donations=[],categories=[],hasMore=false}=board||{};
  const {scope='public',status=scope==='public'?'available':'',page=1,search='',category=''}=filters;
  const states=Object.entries(statuses).filter(([key])=>scope==='mine'||key!=='archived');
  const tabs='<div class="tab-list" role="group" aria-label="Listas de doações">'+scopeButton('Todos os anúncios','public',scope)+
    (user?scopeButton('Meus anúncios','mine',scope)+scopeButton('Meus interesses','interest',scope):'')+'</div>';
  const filter='<form class="filters" data-filter="donations" role="search" aria-label="Buscar doações">'+
    '<label class="field">Buscar equipamento<input type="search" name="search" maxlength="90" value="'+h(search)+'" placeholder="Nome ou bairro"></label>'+
    '<label class="field">Categoria<select name="category">'+options(categories,category,'Todas as categorias')+'</select></label>'+
    '<label class="field">Situação<select name="status"><option value="">Todas as situações</option>'+
    states.map(([key,value])=>'<option value="'+h(key)+'"'+(status===key?' selected':'')+'>'+h(value)+'</option>').join('')+'</select></label></form>';
  const intro=pageTitle('Doações','Doe equipamentos de acessibilidade ou encontre uma doação em Palhoça, SC.',button('Anunciar equipamento','donation-new'));
  const cards=donations.map(item=>'<article class="card donation-card">'+photo(item.photo,'Foto do equipamento anunciado')+
    '<div class="donation-card-top"><p class="category">'+h(item.category)+'</p>'+label(item)+'</div>'+
    '<h3>'+h(item.title)+'</h3><p class="muted">'+h(item.neighborhood)+' · Palhoça</p><p>'+h(item.condition)+'</p>'+
    '<div class="actions"><a class="button" href="#doacao/'+h(item.id)+'" aria-label="Ver anúncio de '+h(item.title)+'">Ver anúncio</a></div></article>').join('');
  const fallback={
    public:['Nenhum equipamento encontrado','Tente mudar os filtros ou anuncie um equipamento que possa ser reutilizado.'],
    mine:['Nenhum anúncio nesta lista','Anuncie um equipamento para disponibilizá-lo à comunidade.'],
    interest:['Nenhum interesse nesta lista','Abra um anúncio disponível para enviar seu interesse.']
  };
  return intro+tabs+filter+(cards?'<div class="cards">'+cards+'</div>':empty(...fallback[scope]))+
    (page>1||hasMore?'<div class="actions donation-pagination" aria-label="Paginação">'+
      (page>1?button('Página anterior','donation-page',String(page-1)):'')+
      '<span aria-live="polite">Página '+h(page)+'</span>'+(hasMore?button('Próxima página','donation-page',String(page+1)):'')+'</div>':'')+
    '<p class="source-note">As doações são gratuitas. As informações sobre cada equipamento são fornecidas pela pessoa que o anunciou.</p>';
}

function ownerActions(item) {
  const actions={
    available:[['Marcar como doado','donated'],['Arquivar','archived']],
    reserved:[['Marcar como doado','donated'],['Desfazer reserva','available'],['Arquivar','archived']],
    donated:[],
    archived:[['Reabrir anúncio','available']]
  };
  return '<div class="actions">'+(['available','reserved'].includes(item.status)?button('Editar anúncio','donation-edit',item.id):'')+
    actions[item.status].map(([title,status])=>button(title,'donation-status',item.id,'data-status="'+status+'"')).join('')+'</div>';
}

function interestList(item) {
  const requests=item.interests||[];
  return '<section class="panel">'+'<h2>Pessoas interessadas</h2>'+
    (requests.length?'<ul class="post-list">'+requests.map(person=>'<li class="post"><strong>'+h(person.name)+'</strong>'+
      '<p class="hint">'+h(formatDate(person.createdAt))+'</p>'+
      (person.note?'<p class="post-body">'+h(person.note)+'</p>':'')+(person.selected?'<p class="category">Reserva confirmada</p>':'')+
      (item.status==='available'?button('Aceitar interesse de '+person.name,'donation-reserve',item.id,'data-recipient="'+h(person.id)+'"'):'')+'</li>').join('')+'</ul>':
      '<p class="muted">Ninguém manifestou interesse neste anúncio ainda.</p>')+'</section>';
}

export function donationDetails(item, user) {
  const back='<a class="text-button" href="#doacoes">Voltar a doações</a>';
  if (!item) return pageTitle('Doação')+empty('Anúncio indisponível','Consulte a lista de doações para encontrar outros equipamentos.',back);
  const interested = item.requested && ['available','reserved'].includes(item.status);
  const interestedAction=interested?
    '<p>'+(item.reservedForMe?'A pessoa que anunciou reservou a doação para você.':'Seu interesse foi registrado.')+'</p>'+
      button(item.reservedForMe?'Desistir da reserva':'Cancelar meu interesse','donation-withdraw',item.id):
    (item.status==='available'?(user?button('Tenho interesse','donation-interest',item.id):signIn):'');

  const contact=item.contact?'<div class="donation-contact"><h2>Contato para combinar a retirada</h2><p>'+h(item.contact)+'</p>'+
    '<p class="hint">'+(item.isOwner?'Este contato aparece apenas aqui e para a pessoa escolhida, enquanto a reserva estiver ativa.':'Combine a entrega diretamente com quem anunciou.')+'</p></div>':'';
  return pageTitle(item.title,item.neighborhood+' · Palhoça, SC',back)+
    '<div class="donation-details"><article class="panel donation-panel">'+photo(item.photo,'Foto do equipamento anunciado')+
    '<div class="donation-card-top"><p class="category">'+h(item.category)+'</p>'+label(item)+'</div>'+
    '<h2>Estado de conservação</h2><p>'+h(item.condition)+'</p><h2>Sobre o equipamento</h2><p class="post-body">'+h(item.description)+'</p>'+
    '<p class="hint">Anunciado por '+h(item.owner?.name)+' · '+h(formatDate(item.createdAt))+'</p>'+
    (item.isOwner?ownerActions(item):interestedAction)+contact+'</article>'+
    (item.isOwner?interestList(item):'')+'</div>';
}

export function donationFields(item, board) {
  const {categories=[],conditions=[]}=board||{};
  const value=(key)=>h(item?.[key]||'');
  return '<label class="field">Nome do equipamento<input name="title" required minlength="4" maxlength="90" value="'+value('title')+'"></label>'+
    '<div class="fields two"><label class="field">Categoria<select name="category" required>'+options(categories,item?.category,'Selecione uma categoria')+'</select></label>'+
    '<label class="field">Estado de conservação<select name="condition" required>'+options(conditions,item?.condition,'Selecione uma condição')+'</select></label></div>'+
    '<label class="field">Bairro em Palhoça <small>Informe apenas o bairro. Combine o local da entrega em particular.</small><input name="neighborhood" required maxlength="65" value="'+value('neighborhood')+'"></label>'+
    '<label class="field">Descrição <small>Informe tamanho, peças faltantes e reparos necessários, se souber.</small><textarea name="description" rows="4" required minlength="6" maxlength="1100">'+value('description')+'</textarea></label>'+
    '<label class="field">Contato privado <small>Informe como a pessoa escolhida pode falar com você. O contato fica oculto até você aceitar o interesse.</small><input name="contact" required minlength="5" maxlength="160" value="'+value('contact')+'"></label>'+
    '<label class="field">Foto opcional <small>JPG, PNG ou WebP, até 240 KB. Fotografe só o equipamento.</small><input name="photo" type="file" accept="image/jpeg,image/png,image/webp"></label>'+
    (item?.photo?'<label class="check"><input name="removePhoto" type="checkbox">Remover foto atual</label>':'');
}
