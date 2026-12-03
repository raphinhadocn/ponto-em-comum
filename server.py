import logging
import os
import re
from contextlib import closing
from http import HTTPStatus
from pathlib import Path
from socketserver import ThreadingMixIn
from wsgiref.simple_server import WSGIRequestHandler, WSGIServer, make_server

from backend.api import dispatch
from backend.common import ApiError, Request, Response, respond
from backend.db import connect, initialize

ROOT = Path(__file__).resolve().parent
DIST = ROOT / "dist"
ASSETS = {"index.html","style.css","app.js","ui.js","perfil.js","diretorio.js","catalogo.js","catalogo.json",
          "recursos.js","recursos.json","social.js","doacoes.js","neura.png"}
MIME = {".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".js":"text/javascript; charset=utf-8",
        ".json":"application/json; charset=utf-8",".png":"image/png"}
SECURITY = (
    ("X-Content-Type-Options","nosniff"),
    ("Referrer-Policy","strict-origin-when-cross-origin"),
    ("Content-Security-Policy","default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
     "img-src 'self' data:; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'"),
    ("Permissions-Policy","camera=(), microphone=(), geolocation=()"),
)


def plain(message,status=200):
    return Response(message.encode("utf-8"),status,"text/plain; charset=utf-8")


def static(req):
    name = "index.html" if req.path=="/" else req.path.removeprefix("/")
    if name not in ASSETS or req.method not in ("GET","HEAD"):
        return plain("Página não encontrada.",404)
    path = DIST / name
    return Response(path.read_bytes(),mimetype=MIME[path.suffix])


def create_app(database_path, moderator_id=None, render=False):
    initialize(database_path)

    def application(environ,start_response):
        environ["pertencer.render"] = render
        path = environ.get("PATH_INFO","/")
        is_api = path.startswith("/api/")
        try:
            try:
                req = Request(environ)
            except ValueError:
                raise ApiError(400,"Parâmetros inválidos.") from None
            if not re.fullmatch(r"[a-zA-Z0-9.:[\]-]+",req.host) or not path.startswith("/") or path.startswith("//"):
                raise ApiError(400,"Endereço inválido.")
            if is_api:
                with closing(connect(database_path)) as db:
                    response = dispatch(db,req,moderator_id)
            elif path=="/healthz" and req.method=="GET":
                with closing(connect(database_path)) as db:
                    db.execute("SELECT name FROM schema_migrations LIMIT 1").fetchone()
                response = plain("ok")
            else:
                response = static(req)
        except ApiError as error:
            response = respond({"error":str(error)},error.status) if is_api else plain(str(error),error.status)
        except (BrokenPipeError, TimeoutError):
            response = respond({"error":"A conexão demorou demais."},408) if is_api else plain("A conexão demorou demais.",408)
        except Exception as error:
            logging.error("Falha no Pertencer (%s)",type(error).__name__)
            response = respond({"error":"O Pertencer encontrou um problema. Tente novamente."},500) if is_api else plain("Não foi possível concluir a solicitação.",500)
        cache = "no-store" if is_api or path=="/healthz" else "no-cache"
        headers = [*SECURITY,("Content-Type",response.mimetype),("Content-Length",str(len(response.body))),
                   ("Cache-Control",cache),*response.headers]
        start_response(f"{response.status} {HTTPStatus(response.status).phrase}",headers)
        return [b"" if environ.get("REQUEST_METHOD")=="HEAD" else response.body]

    return application


class ThreadedServer(ThreadingMixIn,WSGIServer):
    daemon_threads = True


class QuietHandler(WSGIRequestHandler):
    def setup(self):
        self.request.settimeout(20)
        super().setup()

    def log_message(self,format,*args):
        pass


def main():
    logging.basicConfig(level=logging.INFO)
    render = os.environ.get("RENDER")=="true"
    host = os.environ.get("HOST","0.0.0.0" if render else "127.0.0.1")
    port = int(os.environ.get("PORT","4173"))
    database = Path(os.environ.get("DATABASE_PATH",ROOT/"data"/"pertencer.sqlite"))
    application = create_app(database,os.environ.get("MODERATOR_USER_ID"),render)
    with make_server(host,port,application,server_class=ThreadedServer,handler_class=QuietHandler) as server:
        print(f"PERTENCER disponível em http://{host}:{server.server_port}/",flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__=="__main__":
    main()
