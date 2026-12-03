import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleApi } from '../worker/api.mjs';
import { connect } from '../worker/sqlite.mjs';
import { catalogo } from '../dist/catalogo.js';
import { recursos } from '../dist/recursos.js';

function client(env) {
  let session = '';
  return async (path, method = 'GET', data, extra = {}) => {
    const headers = { Cookie:session, ...extra };
    if (data) headers['Content-Type']='application/json';
    const response=await handleApi(new Request('http://localhost/api/'+path,{method,headers,body:data?JSON.stringify(data):undefined}),env);
    if (response.headers.has('Set-Cookie')) session=response.headers.get('Set-Cookie').split(';')[0];
    return {status:response.status, ...await response.json()};
  };
}

const pass='Teste independente 94! senha';
const profile=(name)=>({name:'Conta '+name,username:name,birthDate:'1990-06-01',email:name+'@example.test',password:pass,confirmPassword:pass,city:'Palhoça',state:'SC',avatar:'lilas',acceptTerms:true});

test('contas, privacidade, salvamento e autenticação',async t=>{
  const env={DB:connect(':memory:')}; t.after(()=>env.DB.close());
  const a=client(env), b=client(env);
  assert.equal((await a('me')).user,null);
  assert.equal((await a('register','POST',{...profile('menor'),birthDate:'2022-01-01'})).status,403);
  assert.equal((await a('register','POST',profile('primeira'))).status,201);
  assert.equal((await b('register','POST',profile('segunda'))).status,201);
  assert.equal((await a('profile','PATCH',{interests:['Livros'],preferences:{access:['Pouco ruído']}})).user.interests[0],'Livros');
  const publicInfo=(await b('people/primeira')).person;
  assert.equal(publicInfo.city,''); assert.equal(publicInfo.email,undefined); assert.equal(publicInfo.preferences,undefined);
  assert.equal((await a('profile','PATCH',{locationPublic:true})).status,200);
  assert.equal((await b('people/primeira')).person.city,'Palhoça');
  const event=catalogo.events[0].id;
  assert.equal((await a('interest/'+event,'PUT',{enabled:true},{Origin:'https://example.test'})).status,403);
  assert.equal((await a('interest/'+event,'PUT',{enabled:true})).status,200);
  for (const [kind,item] of [['event',event],['project',catalogo.projects[0].id],['opportunity',recursos.opportunities[0].id]]) {
    assert.equal((await a('saved/'+kind+'/'+item,'PUT',{enabled:true})).status,200);
    assert.deepEqual((await a('me')).user.saved[kind],[item]);
  }
  await a('logout','POST'); assert.equal((await a('me')).user,null);
  assert.equal((await a('login','POST',{identity:'primeira',password:pass})).status,200);
  assert.deepEqual((await a('me')).user.interest,[event]);
  assert.equal((await a('account','DELETE',{password:pass})).status,200);
  assert.equal((await b('people/primeira')).status,404);
});

test('clubes, fórum, comentários, denúncias e notificações entre contas', async t=>{
  const env={DB:connect(':memory:')}; t.after(()=>env.DB.close());
  const a=client(env), b=client(env);
  const alice=(await a('register','POST',profile('alice'))).user;
  const bruno=(await b('register','POST',profile('bruno'))).user;
  const club=(await a('clubs','POST',{name:'Clube de teste',category:'Cultura',description:'Atividades de teste'})).id;
  assert.ok(club);
  assert.equal((await b('posts','POST',{kind:'club',clubId:club,body:'Mensagem'})).status,403);
  assert.equal((await b('memberships/'+club,'PUT',{enabled:true})).status,200);
  assert.equal((await b('clubs/'+club+'/members')).members.length,2);
  const post=(await a('posts','POST',{kind:'club',clubId:club,body:'Uma publicação de teste'})).id;
  assert.ok(post);
  assert.equal((await b('feed?club='+club)).posts[0].body,'Uma publicação de teste');
  assert.equal((await b('posts/'+post+'/like','PUT',{enabled:true})).status,200);
  const comment=(await b('posts/'+post+'/comments','POST',{body:'Resposta'})).id;
  assert.equal((await a('posts/'+post+'/comments','POST',{body:'Réplica',parentId:comment})).status,201);
  assert.equal((await a('feed?club='+club)).posts[0].comments.length,2);
  assert.equal((await a('notifications')).notifications.length,2);
  await a('notifications/read','PUT',{}); assert.ok((await a('notifications')).notifications.every(n=>n.read));
  assert.equal((await b('reports','POST',{targetType:'post',targetId:post,reason:'Relato nos testes'})).status,200);
  assert.equal((await a('moderation')).status,403);
  env.MODERATOR_USER_ID=alice.id;
  assert.equal((await a('moderation')).reports.length,1);
  assert.equal((await b('posts/'+post,'DELETE',{})).status,403);
  assert.equal((await a('blocks/'+bruno.id,'PUT',{enabled:true})).status,200);
  assert.equal((await b('feed?club='+club)).posts.length,0);
});

test('locais e dimensões de avaliação independentes',async t=>{
  const env={DB:connect(':memory:')}; t.after(()=>env.DB.close());
  const a=client(env), b=client(env);
  await a('register','POST',profile('avaliador'));
  const place=(await a('places','POST',{name:'Local de teste',address:'Rua de teste, 123',category:'Praça',description:'Registro para o teste'})).id;
  assert.equal((await b('places')).places.length,1);
  const edit={name:'Local atualizado',address:'Rua de teste, 123',category:'Praça',description:'Registro atualizado'};
  assert.equal((await a('places/'+place,'PATCH',edit)).status,200);
  assert.equal((await b('places')).places[0].name,edit.name);
  assert.equal((await a('places/'+place+'/reviews','PUT',{physical:4,sensory:null,service:2,body:'Registro de teste'})).status,200);
  const reviews=(await b('places/'+place+'/reviews')).reviews;
  assert.equal(reviews[0].physical,4);
  assert.equal(reviews[0].sensory,null);
  assert.equal(reviews[0].service,2);
  assert.equal((await a('places/'+place+'/reviews','PUT',{physical:8})).status,400);
});

test('o catálogo local usa fontes públicas e os eventos apontam para locais conhecidos',()=>{
  assert.equal(catalogo.area,'Palhoça, SC');
  for (const entries of [catalogo.events,catalogo.clubs,catalogo.places,catalogo.projects,recursos.support,recursos.opportunities]) {
    assert.ok(entries.length>0);
    assert.equal(new Set(entries.map(item=>item.id)).size, entries.length);
    for (const item of entries) assert.equal(new URL(item.source).protocol,'https:');
  }
  for (const event of catalogo.events) if(event.placeId) assert.ok(catalogo.places.some(place=>place.id===event.placeId));
});
