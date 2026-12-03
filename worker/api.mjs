import { authenticate, requireUser, register, login, logout, profile, privateUser, deleteAccount } from './accounts.mjs';
import { RequestError, reject, payload, success, now, uid, id, flag, json, text, photo, run, row, rows, statement, authorColumns, author, mediaReference, blockedSql, sameOrigin } from './core.mjs';
import { catalogo } from '../dist/catalogo.js';
import { recursos } from '../dist/recursos.js';
import { handleDonations } from './donations.mjs';

const forumCategories = ['Convivência e amizades','Família','Escola e educação','Trabalho','Acessibilidade','Experiências pessoais','Esportes e lazer','Tecnologia assistiva','Dúvidas gerais'];
const selectAuthor = authorColumns();
const hasId = (items, key) => items.some(item => item.id === key);
const related = (record, user) => record && record.user_id === user.id;
const sqlPhoto = key => "CASE WHEN " + key + ".photo <> '' THEN 'media' ELSE '' END AS photo";

async function hasClub(db, club) {
  if (!hasId(catalogo.clubs, club) && !await row(db, 'SELECT id FROM clubs WHERE id=?', [club])) reject(404, 'Clube não encontrado.');
}

async function hasPlace(db, place) {
  if (!hasId(catalogo.places, place) && !await row(db, 'SELECT id FROM places WHERE id=?', [place])) reject(404, 'Local não encontrado.');
}

async function visiblePost(db, post, user) {
  const hit = await row(db, 'SELECT p.* FROM posts p WHERE p.id=? AND ' + blockedSql('p.user_id'), [post, user.id, user.id]);
  if (!hit) reject(404, 'Publicação não encontrada.');
  return hit;
}

async function notify(db, recipient, actor, kind, entity, message) {
  if (!recipient || recipient === actor) return;
  await run(db, 'INSERT INTO notifications(id,user_id,actor_id,kind,entity_id,text,created_at) SELECT ?,id,?,?,?,?,? FROM users WHERE id=? AND notify=1',
    [uid(), actor, kind, entity, message, now(), recipient]);
}

async function editFlag(db, request, create, remove, createArgs, removeArgs) {
  const body = await json(request);
  const enabled = flag(body.enabled, 'Seleção');
  await run(db, enabled ? create : remove, enabled ? createArgs : removeArgs);
  return success();
}

async function feed(db, url, user) {
  const club = url.searchParams.get('club'), category = url.searchParams.get('category'), query = url.searchParams.get('q');
  const clauses = [blockedSql('p.user_id')];
  const args = [user.id, user.id, user.id, user.id];
  if (club) {
    await hasClub(db, id(club));
    clauses.push("p.kind='club' AND p.club_id=?");
    args.push(club);
  } else if (url.searchParams.get('scope') !== 'all') {
    clauses.push("p.kind='forum'");
  }
  if (category) {
    clauses.push('p.category=?'); args.push(category.slice(0, 80));
  }
  if (query) {
    clauses.push('instr(lower(p.body), lower(?))>0'); args.push(query.slice(0, 120));
  }
  const matches = await rows(db, 'SELECT p.id,p.kind,p.club_id,p.category,p.body,p.created_at,' + sqlPhoto('p') + ',' + selectAuthor +
    ", (SELECT count(*) FROM likes WHERE post_id=p.id) likes, EXISTS(SELECT 1 FROM likes WHERE post_id=p.id AND user_id=?) liked, EXISTS(SELECT 1 FROM saved WHERE item_id=p.id AND kind='post' AND user_id=?) saved" +
    ' FROM posts p JOIN users u ON u.id=p.user_id WHERE ' + clauses.join(' AND ') + ' ORDER BY p.created_at DESC LIMIT 40', args);
  const keys = matches.map(post => post.id);
  const replies = keys.length ? await rows(db, 'SELECT c.id,c.parent_id,c.post_id,c.body,c.created_at,' + selectAuthor +
    ' FROM comments c JOIN users u ON u.id=c.user_id WHERE c.post_id IN (' + keys.map(() => '?').join(',') + ') AND ' +
    blockedSql('c.user_id') + ' ORDER BY c.created_at ASC LIMIT 400', [...keys, user.id, user.id]) : [];
  return payload({ posts: matches.map(post => ({
    id: post.id, kind: post.kind, clubId: post.club_id, category: post.category, body: post.body,
    photo: mediaReference(post.photo,'post',post.id), author: author(post), createdAt: post.created_at,
    likes: post.likes, liked: Boolean(post.liked), saved: Boolean(post.saved),
    comments: replies.filter(comment => comment.post_id === post.id).map(comment => ({
      id: comment.id, parentId: comment.parent_id, body: comment.body, author: author(comment), createdAt: comment.created_at
    }))
  })) });
}

async function entry(db, request, url, env, user) {
  const parts = url.pathname.split('/').slice(2);
  const [area, key, action] = parts;
  const verb = request.method;
  if (area === 'donations') return handleDonations(db, request, url, user, [key, action], notify);
  if (verb === 'GET' && area === 'me') return payload({ user: await privateUser(db, user), moderator: !!user && user.id === env.MODERATOR_USER_ID });
  if (verb === 'POST' && area === 'register') return register(db, request);
  if (verb === 'POST' && area === 'login') return login(db, request);
  if (verb === 'POST' && area === 'logout') return logout(db, request);
  if (verb === 'GET' && area === 'clubs' && !key) {
    const clubs = await rows(db, 'SELECT c.id,c.name,c.category,c.description,' + selectAuthor +
      ',(SELECT count(*) FROM memberships WHERE club_id=c.id) memberCount FROM clubs c JOIN users u ON u.id=c.user_id ORDER BY c.created_at DESC LIMIT 100');
    return payload({ clubs: clubs.map(c => ({ id:c.id,name:c.name,category:c.category,description:c.description,memberCount:c.memberCount,author:author(c) })) });
  }
  if (verb === 'GET' && area === 'places' && !key) {
    const places = await rows(db, 'SELECT p.id,p.name,p.address,p.category,p.description,p.created_at,' + sqlPhoto('p') + ',' + selectAuthor +
      ' FROM places p LEFT JOIN users u ON u.id=p.user_id WHERE ' + blockedSql('p.user_id') + ' ORDER BY p.created_at DESC LIMIT 100', [user?.id ?? '',user?.id ?? '']);
    return payload({ places: places.map(p => ({ id:p.id,name:p.name,address:p.address,category:p.category,description:p.description,createdAt:p.created_at,photo:mediaReference(p.photo,'place',p.id),author:author(p) })) });
  }
  if (verb === 'GET' && area === 'places' && action === 'reviews') {
    await hasPlace(db, id(key));
    const reviews = await rows(db, 'SELECT r.id,r.physical,r.sensory,r.service,r.body,r.created_at,' + sqlPhoto('r') + ',' + selectAuthor +
      ' FROM reviews r JOIN users u ON u.id=r.user_id WHERE r.place_id=? AND ' + blockedSql('r.user_id') + ' ORDER BY r.created_at DESC LIMIT 100', [key,user?.id ?? '',user?.id ?? '']);
    return payload({ reviews: reviews.map(r => ({id:r.id,placeId:key,physical:r.physical,sensory:r.sensory,service:r.service,body:r.body,photo:mediaReference(r.photo,'review',r.id),author:author(r),createdAt:r.created_at})) });
  }
  const actor = requireUser(user);
  if (verb === 'PATCH' && area === 'profile') return profile(db, request, actor);
  if (verb === 'DELETE' && area === 'account') return deleteAccount(db, request, actor);
  if (verb === 'GET' && area === 'people' && key) {
    const individual = await row(db, 'SELECT name,username,bio,avatar,city,state,location_public,id,interests FROM users u WHERE username=? AND ' +
      blockedSql('u.id'), [text(key,'Usuário',28,1),actor.id,actor.id]);
    if (!individual) reject(404, 'Perfil não encontrado.');
    const { id: personId,name,username,bio } = individual;
    return payload({ person:{ id:personId,name,username,bio,avatar:mediaReference(individual.avatar,'avatar',personId),city:individual.location_public ? individual.city : '',state:individual.location_public ? individual.state : '',interests:JSON.parse(individual.interests) } });
  }
  if (verb === 'POST' && area === 'clubs') {
    const b = await json(request), club = uid();
    await db.batch([
      statement(db, 'INSERT INTO clubs(id,user_id,name,category,description,created_at) VALUES(?,?,?,?,?,?)',
        [club,actor.id,text(b.name,'Nome',90,3),text(b.category,'Categoria',60,2),text(b.description,'Descrição',800,3),now()]),
      statement(db, 'INSERT INTO memberships(club_id,user_id,created_at) VALUES(?,?,?)',[club,actor.id,now()])
    ]);
    return payload({ id: club },201);
  }
  if (verb === 'GET' && area === 'clubs' && action === 'members') {
    await hasClub(db,id(key));
    return payload({ members: (await rows(db,'SELECT '+selectAuthor+' FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.club_id=? AND '+
      blockedSql('u.id')+' ORDER BY m.created_at ASC LIMIT 100',[key,actor.id,actor.id])).map(author) });
  }
  if (verb === 'PUT' && area === 'memberships') {
    await hasClub(db,id(key));
    return editFlag(db,request,'INSERT OR IGNORE INTO memberships(club_id,user_id,created_at) VALUES(?,?,?)',
      'DELETE FROM memberships WHERE club_id=? AND user_id=?',[key,actor.id,now()],[key,actor.id]);
  }
  if (verb === 'PUT' && area === 'interest') {
    if (!hasId(catalogo.events,id(key))) reject(404,'Atividade não encontrada.');
    return editFlag(db,request,'INSERT OR IGNORE INTO interests(user_id,event_id,created_at) VALUES(?,?,?)',
      'DELETE FROM interests WHERE user_id=? AND event_id=?',[actor.id,key,now()],[actor.id,key]);
  }
  if (verb === 'PUT' && area === 'saved') {
    const target = id(action), available = { event:catalogo.events, project:catalogo.projects, opportunity:recursos.opportunities };
    if (key === 'post') await visiblePost(db,target,actor);
    else if (!Object.hasOwn(available,key) || !hasId(available[key],target)) reject(404,'Item não encontrado.');
    return editFlag(db,request,'INSERT OR IGNORE INTO saved(user_id,kind,item_id,created_at) VALUES(?,?,?,?)',
      'DELETE FROM saved WHERE user_id=? AND kind=? AND item_id=?',[actor.id,key,target,now()],[actor.id,key,target]);
  }
  if (verb === 'GET' && area === 'feed') return feed(db,url,actor);
  if (verb === 'POST' && area === 'posts' && !key) {
    const b = await json(request);
    if (!['forum','club'].includes(b.kind)) reject(400,'Selecione o destino da publicação.');
    const club = b.kind === 'club' ? id(b.clubId) : null;
    const topic = b.kind === 'forum' ? text(b.category,'Tema',80,2) : '';
    if (club && !await row(db,'SELECT club_id FROM memberships WHERE club_id=? AND user_id=?',[club,actor.id])) reject(403,'Entre no clube para publicar.');
    if (!club && !forumCategories.includes(topic)) reject(400,'Escolha um tema válido.');
    const post = uid(), body = text(b.body,'Mensagem',2500), image = photo(b.photo);
    if (!body && !image) reject(400,'Escreva uma mensagem ou anexe uma foto.');
    await run(db,'INSERT INTO posts(id,user_id,kind,club_id,category,body,photo,created_at) VALUES(?,?,?,?,?,?,?,?)',[post,actor.id,b.kind,club,topic,body,image,now()]);
    if (club) {
      await run(db,"INSERT INTO notifications(id,user_id,actor_id,kind,entity_id,text,created_at) SELECT lower(hex(randomblob(16))),m.user_id,?,'club',?,'Nova publicação em um clube que você acompanha.',? FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.club_id=? AND m.user_id<>? AND u.notify=1 AND "+blockedSql('m.user_id'),
        [actor.id,post,now(),club,actor.id,actor.id,actor.id]);
    }
    return payload({ id:post },201);
  }
  if (area === 'posts' && key) {
    const post = await visiblePost(db,id(key),actor);
    if (verb === 'DELETE' && !action) {
      if (!related(post,actor)) reject(403,'Você pode excluir suas próprias publicações.');
      await db.batch([statement(db,"DELETE FROM saved WHERE kind='post' AND item_id=?",[key]),statement(db,'DELETE FROM posts WHERE id=?',[key])]);
      return success();
    }
    if (verb === 'PUT' && action === 'like') {
      const enabled = flag((await json(request)).enabled,'Curtida');
      const changed = await run(db,enabled ? 'INSERT OR IGNORE INTO likes(post_id,user_id) VALUES(?,?)' : 'DELETE FROM likes WHERE post_id=? AND user_id=?',[key,actor.id]);
      if (enabled && changed.meta.changes) await notify(db,post.user_id,actor.id,'like',key,'Sua publicação recebeu uma curtida.');
      return success();
    }
    if (verb === 'POST' && action === 'comments') {
      const b = await json(request), comment = uid(), parentId = b.parentId ? id(b.parentId) : null;
      const parent = parentId ? await row(db,'SELECT c.user_id FROM comments c WHERE c.id=? AND c.post_id=? AND '+blockedSql('c.user_id'),[parentId,key,actor.id,actor.id]) : null;
      if (parentId && !parent) reject(404,'Comentário não encontrado.');
      await run(db,'INSERT INTO comments(id,post_id,user_id,parent_id,body,created_at) VALUES(?,?,?,?,?,?)',
        [comment,key,actor.id,parentId,text(b.body,'Comentário',1100,1),now()]);
      await notify(db,parent?.user_id ?? post.user_id,actor.id,parentId?'reply':'comment',key,parentId?'Responderam ao seu comentário.':'Sua publicação recebeu um comentário.');
      return payload({ id:comment },201);
    }
  }
  if (verb === 'POST' && area === 'places' && !key) {
    const b = await json(request), place = uid();
    await run(db,'INSERT INTO places(id,user_id,name,address,category,description,photo,created_at) VALUES(?,?,?,?,?,?,?,?)',
      [place,actor.id,text(b.name,'Nome do local',110,3),text(b.address,'Endereço público',200,4),text(b.category,'Categoria',70,2),text(b.description,'Descrição',1000,3),photo(b.photo),now()]);
    return payload({ id:place },201);
  }
  if (verb === 'PATCH' && area === 'places' && !action) {
    const existing=await row(db,'SELECT user_id,photo FROM places WHERE id=?',[id(key)]);
    if (!related(existing,actor)) reject(403,'Você pode editar um local que cadastrou.');
    const b=await json(request);
    await run(db,'UPDATE places SET name=?,address=?,category=?,description=?,photo=? WHERE id=? AND user_id=?',
      [text(b.name,'Nome do local',110,3),text(b.address,'Endereço público',200,4),text(b.category,'Categoria',70,2),text(b.description,'Descrição',1000,3),b.photo?photo(b.photo):existing.photo,key,actor.id]);
    return success();
  }
  if (verb === 'PUT' && area === 'places' && action === 'reviews') {
    await hasPlace(db,id(key));
    const b = await json(request);
    const scores = ['physical','sensory','service'].map(field => {
      const v = b[field];
      if (v == null) return null;
      if (!Number.isInteger(v) || v < 1 || v > 5) reject(400,'Selecione uma nota de 1 a 5 em cada categoria que desejar avaliar.');
      return v;
    });
    const body = text(b.body,'Relato',1100), image = photo(b.photo);
    if (scores.every(x=>x==null) && !body && !image) reject(400,'Informe uma nota, um relato ou uma foto.');
    await run(db,'INSERT INTO reviews(id,user_id,place_id,physical,sensory,service,body,photo,created_at) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id,place_id) DO UPDATE SET physical=excluded.physical,sensory=excluded.sensory,service=excluded.service,body=excluded.body,photo=excluded.photo,created_at=excluded.created_at',
      [uid(),actor.id,key,...scores,body,image,now()]);
    return success();
  }
  if (verb === 'PUT' && area === 'blocks') {
    const target = id(key);
    if (target===actor.id || !await row(db,'SELECT id FROM users WHERE id=?',[target])) reject(400,'Perfil inválido para bloqueio.');
    return editFlag(db,request,'INSERT OR IGNORE INTO blocks(user_id,blocked_id) VALUES(?,?)','DELETE FROM blocks WHERE user_id=? AND blocked_id=?',[actor.id,target],[actor.id,target]);
  }
  if (verb === 'GET' && area === 'blocks') {
    return payload({ people:(await rows(db,'SELECT '+selectAuthor+' FROM blocks b JOIN users u ON u.id=b.blocked_id WHERE b.user_id=?',[actor.id])).map(author) });
  }
  if (verb === 'POST' && area === 'reports') {
    const b = await json(request), target = id(b.targetId);
    const targets = { post:'posts', comment:'comments', user:'users', place:'places' };
    if (!Object.hasOwn(targets,b.targetType)) reject(400,'Tipo de denúncia inválido.');
    if (!(b.targetType === 'place' && hasId(catalogo.places,target)) && !await row(db,'SELECT id FROM '+targets[b.targetType]+' WHERE id=?',[target])) reject(404,'Item não encontrado.');
    await run(db,"INSERT INTO reports(id,reporter_id,target_type,target_id,reason,created_at) VALUES(?,?,?,?,?,?) ON CONFLICT(reporter_id,target_type,target_id) DO NOTHING",
      [uid(),actor.id,b.targetType,target,text(b.reason,'Motivo',700,6),now()]);
    return success();
  }
  if (area === 'moderation') {
    if (actor.id !== env.MODERATOR_USER_ID) reject(403,'A fila está disponível somente à pessoa encarregada da revisão.');
    if (verb === 'GET') return payload({ reports:await rows(db,'SELECT id,target_type AS targetType,target_id AS targetId,reason,status,created_at AS createdAt FROM reports ORDER BY created_at DESC LIMIT 100') });
    if (verb === 'PATCH') {
      const state = (await json(request)).status;
      if (!['open','resolved','rejected'].includes(state)) reject(400,'Estado inválido.');
      await run(db,'UPDATE reports SET status=?,reviewed_at=? WHERE id=?',[state,now(),id(key)]);
      return success();
    }
  }
  if (verb === 'GET' && area === 'notifications') {
    return payload({ notifications:(await rows(db,'SELECT n.id,n.kind,n.entity_id AS entityId,n.text,n.created_at AS createdAt,n.read_at IS NOT NULL AS read FROM notifications n WHERE n.user_id=? AND '+blockedSql('n.actor_id')+' ORDER BY n.created_at DESC LIMIT 60',[actor.id,actor.id,actor.id])).map(n=>({...n,read:Boolean(n.read)})) });
  }
  if (verb === 'PUT' && area === 'notifications' && key === 'read') {
    const b = await json(request);
    await run(db,'UPDATE notifications SET read_at=? WHERE user_id=? AND read_at IS NULL'+(b.id?' AND id=?':''),[now(),actor.id,...(b.id?[id(b.id)]:[])]);
    return success();
  }
  if (verb === 'GET' && area === 'media' && action) {
    const types = { post:'posts', review:'reviews', place:'places', avatar:'users' };
    if (!Object.hasOwn(types,key)) reject(404,'Imagem não encontrada.');
    const column = key==='avatar'?'avatar':'photo', owner=key==='avatar'?'m.id':'m.user_id';
    const media = await row(db,'SELECT m.'+column+' AS image FROM '+types[key]+' m WHERE m.id=? AND '+blockedSql(owner),[id(action),actor.id,actor.id]);
    const match = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(media?.image ?? '');
    if (!match) reject(404,'Imagem não encontrada.');
    return new Response(Uint8Array.from(atob(match[2]),byte=>byte.charCodeAt(0)),{headers:{'Content-Type':match[1],'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
  }
  reject(404,'Recurso não encontrado.');
}

export async function handleApi(request, env) {
  try {
    const url = new URL(request.url);
    if (request.method !== 'GET') sameOrigin(request,url);
    const user = await authenticate(env.DB,request);
    return await entry(env.DB,request,url,env,user);
  } catch (error) {
    if (error instanceof RequestError) return payload({error:error.message},error.status);
    console.error('Erro na API do Pertencer',error.name);
    return payload({error:'O Pertencer encontrou um problema. Tente novamente.'},500);
  }
}
