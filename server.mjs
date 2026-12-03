import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { resolve } from 'node:path';
import { connect } from './worker/sqlite.mjs';
import { handleApi } from './worker/api.mjs';

const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || '0.0.0.0';
const env = { DB: connect(process.env.DATABASE_PATH || resolve('data', 'pertencer.sqlite')), MODERATOR_USER_ID: process.env.MODERATOR_USER_ID };
const files = new Set(['index.html','style.css','app.js','ui.js','perfil.js','diretorio.js','catalogo.js','recursos.js','social.js','doacoes.js','neura.png']);
const mime = { html:'text/html; charset=utf-8', css:'text/css; charset=utf-8', js:'text/javascript; charset=utf-8', png:'image/png' };
const policy = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'";

const server = createServer(async (incoming, outgoing) => {
  const secure = incoming.socket.encrypted || (process.env.RENDER === 'true' && incoming.headers['x-forwarded-proto'] === 'https');
  const hostname = incoming.headers.host;
  outgoing.setHeader('X-Content-Type-Options','nosniff');
  outgoing.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
  outgoing.setHeader('Content-Security-Policy',policy);
  outgoing.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
  try {
    if (!hostname || !/^[a-z0-9.:[\]-]+$/i.test(hostname) || !incoming.url?.startsWith('/') || incoming.url.startsWith('//')) {
      outgoing.writeHead(400).end('Endereço inválido.');
      return;
    }
    const url = new URL(incoming.url,(secure?'https':'http')+'://'+hostname);
    if (url.pathname === '/healthz' && incoming.method === 'GET') {
      env.DB.prepare('SELECT 1').first();
      outgoing.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'}).end('ok');
      return;
    }
    if (url.pathname.startsWith('/api/')) {
      const method = incoming.method;
      const options = { method, headers: incoming.headers };
      if (!['GET','HEAD'].includes(method)) Object.assign(options,{body:Readable.toWeb(incoming),duplex:'half'});
      const response = await handleApi(new Request(url,options),env);
      outgoing.writeHead(response.status,Object.fromEntries(response.headers));
      outgoing.end(Buffer.from(await response.arrayBuffer()));
      return;
    }
    const name = url.pathname==='/' ? 'index.html' : url.pathname.slice(1);
    if (!files.has(name) || !['GET','HEAD'].includes(incoming.method)) {
      outgoing.writeHead(404).end('Página não encontrada.');
      return;
    }
    const file = await readFile(new URL('./dist/'+name,import.meta.url));
    outgoing.writeHead(200,{'Content-Type':mime[name.split('.').at(-1)],'Cache-Control':'no-cache','Content-Length':file.length});
    outgoing.end(incoming.method==='HEAD' ? undefined : file);
  } catch(error) {
    console.error('Erro no servidor Pertencer',error.code || error.name);
    if (!outgoing.headersSent) outgoing.writeHead(error.code==='ENOENT'?404:500,{'Content-Type':'text/plain; charset=utf-8'});
    outgoing.end('Não foi possível concluir a solicitação.');
  }
});

server.listen(port,host,()=>console.log('Pertencer em http://localhost:'+server.address().port));
for (const signal of ['SIGINT','SIGTERM']) process.on(signal,()=>server.close(()=>env.DB.close()));
