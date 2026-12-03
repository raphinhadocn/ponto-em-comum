import { requireUser } from './accounts.mjs';
import { authorColumns, author, blockedSql, id, json, now, payload, photo, reject, row, rows, run, statement, success, text, uid } from './core.mjs';

const categories = ['Cadeira de rodas', 'Andador', 'Muletas e bengalas', 'Apoio para banho', 'Comunicação e tecnologia assistiva', 'Outro equipamento'];
const conditions = ['Bom estado', 'Com sinais de uso', 'Precisa de reparo', 'Condição não avaliada'];
const fields = "d.id,d.user_id,d.title,d.category,d.condition,d.neighborhood,d.description,d.status,d.reserved_for,d.created_at, d.photo <> '' AS has_photo";
const columns = authorColumns();
const plain = value => value.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLocaleLowerCase('pt-BR');

function checkedChoice(value, choices, label) {
  if (!choices.includes(value)) reject(400, 'Selecione uma opção válida para ' + label + '.');
  return value;
}

function readDonation(data) {
  const title=text(data.title,'Título',90,4);
  const category=checkedChoice(data.category,categories,'categoria');
  const condition=checkedChoice(data.condition,conditions,'estado de conservação');
  const neighborhood=text(data.neighborhood,'Bairro',65,2);
  const description=text(data.description,'Descrição',1100,6);
  const contact=text(data.contact,'Contato privado',160,5);
  return {
    values:[title,category,condition,neighborhood,description,plain([title,category,neighborhood,description].join(' ')),contact],
    image:photo(data.photo)
  };
}

function serialize(record, actor) {
  const isOwner = actor?.id === record.user_id;
  return {
    id:record.id, title:record.title, category:record.category, condition:record.condition, neighborhood:record.neighborhood,
    description:record.description,status:record.status,createdAt:record.created_at,owner:author(record),isOwner,
    requested:Boolean(record.requested),reservedForMe:record.status==='reserved' && record.reserved_for===actor?.id,
    photo:record.has_photo ? '/api/donations/'+record.id+'/photo' : ''
  };
}

async function visible(db, itemId, actor) {
  const user = actor?.id ?? '';
  const listing = await row(db,
    'SELECT '+fields+', '+columns+',d.contact, EXISTS(SELECT 1 FROM equipment_interests i WHERE i.donation_id=d.id AND i.user_id=?) AS requested '+
    "FROM equipment_donations d JOIN users u ON u.id=d.user_id WHERE d.id=? AND (d.status<>'archived' OR d.user_id=?) AND "+blockedSql('d.user_id'),
    [user,itemId,user,user,user]);
  if (!listing) reject(404,'Anúncio não encontrado.');
  return listing;
}

async function list(db, url, actor) {
  const scope = url.searchParams.get('scope') || 'public';
  if (!['public','mine','interest'].includes(scope)) reject(400,'Filtro inválido.');
  if (scope!=='public') requireUser(actor);
  const user = actor?.id ?? '';
  const parts = [blockedSql('d.user_id')], args = [user,user,user];
  if (scope==='mine') {
    parts.push('d.user_id=?');
    args.push(user);
  } else {
    parts.push("d.status<>'archived'");
    if (scope==='interest') { parts.push('EXISTS(SELECT 1 FROM equipment_interests e WHERE e.donation_id=d.id AND e.user_id=?)'); args.push(user); }
  }
  const category = url.searchParams.get('category');
  if (category) { parts.push('d.category=?'); args.push(checkedChoice(category,categories,'categoria')); }
  const filter = url.searchParams.get('status') || '';
  if (filter) {
    parts.push('d.status=?'); args.push(checkedChoice(filter,['available','reserved','donated','archived'],'situação'));
  }
  const query = plain((url.searchParams.get('q') || '').slice(0,90).trim()).replace(/[%_\\]/g, char => '\\'+char);
  if (query) {
    parts.push("d.search_text LIKE ? ESCAPE '\\'");
    args.push('%'+query+'%');
  }
  const page = Number(url.searchParams.get('page') || 1);
  if (!Number.isSafeInteger(page) || page<1 || page>10000) reject(400,'Página inválida.');
  const size = 24;
  const matches = await rows(db,'SELECT '+fields+', '+columns+', EXISTS(SELECT 1 FROM equipment_interests i WHERE i.donation_id=d.id AND i.user_id=?) AS requested '+
    'FROM equipment_donations d JOIN users u ON u.id=d.user_id WHERE '+parts.join(' AND ')+' ORDER BY d.created_at DESC,d.id DESC LIMIT ? OFFSET ?',
    [...args,size+1,(page-1)*size]);
  return payload({ donations:matches.slice(0,size).map(item=>serialize(item,actor)),categories,conditions,hasMore:matches.length>size });
}

async function detail(db, listing, actor) {
  const donation = serialize(listing,actor);
  if (donation.isOwner) {
    donation.interests=(await rows(db,'SELECT i.note, i.created_at, '+columns+
      ' FROM equipment_interests i JOIN users u ON u.id=i.user_id WHERE i.donation_id=? AND '+blockedSql('u.id')+' ORDER BY i.created_at ASC',
      [listing.id,actor.id,actor.id])).map(i=>({ ...author(i),note:i.note,createdAt:i.created_at,selected:i.author_id===listing.reserved_for }));
  }
  if (donation.isOwner || donation.reservedForMe) donation.contact=listing.contact;
  return payload({ donation });
}

async function changeStatus(db, listing, actor, request, notify) {
  const body = await json(request);
  const allowed = {
    available:['reserved','donated','archived'],
    reserved:['available','donated','archived'],
    donated:[],
    archived:['available']
  };
  if (!allowed[listing.status].includes(body.status)) reject(409,'Atualize o anúncio para conferir a situação atual.');
  let recipient = null;
  const args = [body.status,recipient,now(),listing.id,actor.id,listing.status];
  let filter = '';
  if (body.status==='reserved') {
    recipient=id(body.recipientId);
    args[1]=recipient;
    filter=' AND EXISTS(SELECT 1 FROM equipment_interests e WHERE e.donation_id=equipment_donations.id AND e.user_id=? AND '+blockedSql('e.user_id')+')';
    args.push(recipient,actor.id,actor.id);
  }
  const changed=await run(db,'UPDATE equipment_donations SET status=?,reserved_for=?,updated_at=? WHERE id=? AND user_id=? AND status=?'+filter,args);
  if (!changed.meta.changes) reject(409,'A situação do anúncio ou do interesse mudou. Abra o anúncio novamente.');
  if (recipient) await notify(db,recipient,actor.id,'donation',listing.id,'Sua solicitação de doação foi aceita.');
  return success();
}

export async function handleDonations(db, request, url, actor, keys, notify) {
  const [item,action] = keys;
  const method = request.method;
  if (!item && method==='GET') return list(db,url,actor);
  if (!item && method==='POST') {
    requireUser(actor);
    const {values,image}=readDonation(await json(request)), created=now(), itemId=uid();
    await run(db,'INSERT INTO equipment_donations(id,user_id,title,category,condition,neighborhood,description,search_text,contact,photo,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',
      [itemId,actor.id,...values,image,created,created]);
    return payload({ id:itemId },201);
  }
  const listing=await visible(db,id(item),actor);
  if (method==='GET' && !action) return detail(db,listing,actor);
  if (method==='GET' && action==='photo') {
    const itemPhoto=await row(db,'SELECT photo FROM equipment_donations WHERE id=?',[item]);
    const match = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(itemPhoto?.photo ?? '');
    if (!match) reject(404,'Foto não encontrada.');
    return new Response(Uint8Array.from(atob(match[2]),byte=>byte.charCodeAt(0)),{headers:{'Content-Type':match[1],'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
  }
  requireUser(actor);
  if (action==='interest') {
    if (listing.user_id===actor.id) reject(403,'Você não pode solicitar um equipamento que anunciou.');
    if (method==='POST') {
      const note=text((await json(request)).note,'Mensagem',500);
      const result=await run(db,
        "INSERT OR IGNORE INTO equipment_interests(donation_id,user_id,note,created_at) SELECT id,?,?,? FROM equipment_donations d WHERE d.id=? AND d.status='available' AND "+blockedSql('d.user_id'),
        [actor.id,note,now(),item,actor.id,actor.id]);
      if (!result.meta.changes && !await row(db,'SELECT 1 FROM equipment_interests WHERE donation_id=? AND user_id=?',[item,actor.id])) {
        reject(409,'Este equipamento não está disponível para receber novos interesses.');
      }
      if (result.meta.changes) await notify(db,listing.user_id,actor.id,'donation',item,'Uma pessoa demonstrou interesse no seu equipamento.');
      return success();
    }
    if (method==='DELETE') {
      await db.batch([
        statement(db,"UPDATE equipment_donations SET status='available',reserved_for=NULL,updated_at=? WHERE id=? AND status='reserved' AND reserved_for=?",[now(),item,actor.id]),
        statement(db,'DELETE FROM equipment_interests WHERE donation_id=? AND user_id=?',[item,actor.id])
      ]);
      return success();
    }
  }
  if (listing.user_id!==actor.id) reject(403,'Somente quem anunciou pode gerenciar a doação.');
  if (method==='PATCH' && action==='status') return changeStatus(db,listing,actor,request,notify);
  if (method==='PATCH' && !action) {
    const body=await json(request), {values,image}=readDonation(body);
    const result=await run(db,
      "UPDATE equipment_donations SET title=?,category=?,condition=?,neighborhood=?,description=?,search_text=?,contact=?,photo=CASE WHEN ? THEN '' WHEN ?='' THEN photo ELSE ? END,updated_at=? WHERE id=? AND user_id=? AND status IN ('available','reserved')",
      [...values,body.removePhoto===true,image,image,now(),item,actor.id]);
    if (!result.meta.changes) reject(409,'Somente anúncios disponíveis ou reservados podem ser editados.');
    return success();
  }
  reject(404,'Ação de doação não encontrada.');
}
