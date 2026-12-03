import io
import json
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlsplit
from wsgiref.util import setup_testing_defaults

from backend.community import CATALOG, RESOURCES
from backend.db import connect
from server import create_app

PASSWORD = "Conta de teste 29! local"


class Client:
    def __init__(self, app):
        self.app = app
        self.cookie = ""

    def call(self, path, method="GET", value=None, **headers):
        url = urlsplit(path)
        raw = json.dumps(value).encode() if value is not None else b""
        env = {}
        setup_testing_defaults(env)
        env.update(PATH_INFO=url.path, QUERY_STRING=url.query, REQUEST_METHOD=method, HTTP_HOST="localhost:4173",
                   HTTP_COOKIE=self.cookie, CONTENT_LENGTH=str(len(raw)), CONTENT_TYPE="application/json", **headers)
        env["wsgi.input"] = io.BytesIO(raw)
        sent = {}

        def start_response(status, response_headers):
            sent["status"] = int(status.split()[0])
            sent["headers"] = dict(response_headers)

        data = b"".join(self.app(env,start_response))
        if "Set-Cookie" in sent["headers"]:
            self.cookie = sent["headers"]["Set-Cookie"].split(";",1)[0]
        content_type = sent["headers"].get("Content-Type","")
        return sent["status"], json.loads(data) if data and content_type.startswith("application/json") else data

    def sign_up(self, username):
        payload = registration(username)
        status,data = self.call("/api/register","POST",payload)
        if status!=201:
            raise AssertionError(data)
        return data["user"]


def registration(username):
    return {"name":"Conta "+username,"username":username,"birthDate":"1990-01-12","email":username+"@example.test",
            "password":PASSWORD,"confirmPassword":PASSWORD,"city":"Palhoça","state":"SC","avatar":"lilas","acceptTerms":True}


class ApiTests(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.TemporaryDirectory()
        self.addCleanup(self.folder.cleanup)
        self.db = Path(self.folder.name)/"pertencer.sqlite"
        self.app = create_app(self.db)
        self.a = Client(self.app)
        self.b = Client(self.app)
        self.anonymous = Client(self.app)

    def test_contas_sessao_privacidade_e_salvos(self):
        self.assertEqual(self.a.call("/api/me")[1]["user"],None)
        self.assertEqual(self.a.call("/api/register","POST",{**registration("menor"),"birthDate":"2020-01-12"})[0],403)
        self.assertEqual(self.a.call("/api/register","POST",{**registration("semaceite"),"acceptTerms":False})[0],400)
        user = self.a.sign_up("alice")
        self.b.sign_up("bruno")
        self.assertEqual(self.b.call("/api/people/alice")[1]["person"]["city"],"")
        status,updated = self.a.call("/api/profile","PATCH",{"interests":["Livros"],"preferences":{"access":["Pouco ruído"]},"locationPublic":True})
        self.assertEqual(status,200)
        self.assertEqual(updated["user"]["interests"],["Livros"])
        public = self.b.call("/api/people/alice")[1]["person"]
        self.assertEqual(public["city"],"Palhoça")
        self.assertNotIn("preferences",public)
        self.assertNotIn("email",public)
        event = CATALOG["events"][0]["id"]
        self.assertEqual(self.a.call("/api/interest/"+event,"PUT",{"enabled":True},HTTP_ORIGIN="https://example.test")[0],403)
        self.assertEqual(self.a.call("/api/interest/"+event,"PUT",{"enabled":True})[0],200)
        for kind,key in (("project",CATALOG["projects"][0]["id"]),("opportunity",RESOURCES["opportunities"][0]["id"]),("event",event)):
            self.assertEqual(self.a.call(f"/api/saved/{kind}/{key}","PUT",{"enabled":True})[0],200)
            self.assertEqual(self.a.call("/api/me")[1]["user"]["saved"][kind],[key])
        self.assertEqual(self.a.call("/api/logout","POST",{})[1]["user"],None)
        self.assertEqual(self.a.call("/api/login","POST",{"identity":"alice","password":PASSWORD})[1]["user"]["id"],user["id"])
        self.assertEqual(self.a.call("/api/me")[1]["user"]["interest"],[event])
        self.assertEqual(self.a.call("/api/account","DELETE",{"password":PASSWORD})[0],200)
        self.assertEqual(self.b.call("/api/people/alice")[0],404)

    def test_clube_forum_notificacoes_e_privacidade(self):
        self.a.sign_up("dora")
        bruno = self.b.sign_up("cesar")
        _,club = self.a.call("/api/clubs","POST",{"name":"Clube de Teste","category":"Cultura","description":"Encontros de teste"})
        club_id = club["id"]
        entry = self.anonymous.call("/api/clubs")[1]["clubs"][0]
        self.assertNotIn("author_city",entry)
        self.assertEqual(entry["author"]["city"],"")
        self.assertEqual(self.b.call("/api/posts","POST",{"kind":"club","clubId":club_id,"body":"Mensagem"})[0],403)
        self.assertEqual(self.b.call("/api/memberships/"+club_id,"PUT",{"enabled":True})[0],200)
        self.assertEqual(len(self.b.call(f"/api/clubs/{club_id}/members")[1]["members"]),2)
        _,post = self.a.call("/api/posts","POST",{"kind":"club","clubId":club_id,"body":"Uma publicação"})
        post_path = "/api/posts/"+post["id"]
        self.assertEqual(self.b.call(post_path+"/like","PUT",{"enabled":True})[0],200)
        _,comment = self.b.call(post_path+"/comments","POST",{"body":"Um comentário"})
        self.assertEqual(self.a.call(post_path+"/comments","POST",{"body":"Uma resposta","parentId":comment["id"]})[0],201)
        self.assertEqual(len(self.b.call("/api/feed?club="+club_id)[1]["posts"][0]["comments"]),2)
        self.assertEqual(len(self.a.call("/api/notifications")[1]["notifications"]),2)
        self.a.call("/api/notifications/read","PUT",{})
        self.assertTrue(all(n["read"] for n in self.a.call("/api/notifications")[1]["notifications"]))
        self.assertEqual(self.a.call("/api/posts","POST",{"kind":"forum","category":"Acessibilidade","body":"Assunto público"})[0],201)
        self.assertEqual(len(self.b.call("/api/feed?category=Acessibilidade")[1]["posts"]),1)
        self.assertEqual(self.b.call("/api/reports","POST",{"targetType":"post","targetId":post["id"],"reason":"Denúncia para testar"})[0],200)
        self.assertEqual(self.a.call("/api/moderation")[0],403)
        self.assertEqual(self.b.call(post_path,"DELETE")[0],403)
        self.assertEqual(self.a.call("/api/blocks/"+bruno["id"],"PUT",{"enabled":True})[0],200)
        self.assertEqual(self.b.call("/api/feed?club="+club_id)[1]["posts"],[])

    def test_mapa_e_avaliacoes(self):
        self.a.sign_up("mapa")
        self.b.sign_up("leitor")
        record = {"name":"Praça de Teste","address":"Rua de teste, 50","category":"Praça","description":"Local temporário"}
        _,place = self.a.call("/api/places","POST",record)
        endpoint = "/api/places/"+place["id"]
        self.assertEqual(self.b.call(endpoint,"PATCH",record)[0],403)
        self.assertEqual(self.a.call(endpoint,"PATCH",{**record,"name":"Praça atualizada"})[0],200)
        self.assertEqual(self.anonymous.call("/api/places")[1]["places"][0]["name"],"Praça atualizada")
        self.assertEqual(self.a.call(endpoint+"/reviews","PUT",{"physical":4,"sensory":None,"service":2,"body":"Avaliação"})[0],200)
        record = self.anonymous.call(endpoint+"/reviews")[1]["reviews"][0]
        self.assertEqual((record["physical"],record["sensory"],record["service"]),(4,None,2))
        self.assertEqual(self.a.call(endpoint+"/reviews","PUT",{"physical":True})[0],400)

    def test_doacoes_contato_reserva_busca_e_persistencia(self):
        self.a.sign_up("doadora")
        recipient = self.b.sign_up("interessado")
        third = Client(self.app)
        competing = third.sign_up("concorrente")
        data = {"title":"Andador dobrável","category":"Andador","condition":"Bom estado","neighborhood":"Centro",
                "description":"Andador de teste","contact":"retirada@example.test"}
        self.assertEqual(self.anonymous.call("/api/donations","POST",data)[0],401)
        _,item = self.a.call("/api/donations","POST",data)
        path = "/api/donations/"+item["id"]
        self.assertNotIn("contact",self.anonymous.call(path)[1]["donation"])
        self.assertEqual(len(self.anonymous.call("/api/donations?q=dobravel")[1]["donations"]),1)
        for candidate in (self.b,third):
            self.assertEqual(candidate.call(path+"/interest","POST",{"note":"Posso buscar no Centro"})[0],200)
            self.assertNotIn("contact",candidate.call(path)[1]["donation"])
        with ThreadPoolExecutor(max_workers=2) as workers:
            decisions = list(workers.map(lambda key:self.a.call(path+"/status","PATCH",{"status":"reserved","recipientId":key})[0],
                                         [recipient["id"],competing["id"]]))
        self.assertEqual(sorted(decisions),[200,409])
        chosen,other = (self.b,third) if decisions[0]==200 else (third,self.b)
        self.assertEqual(chosen.call(path)[1]["donation"]["contact"],data["contact"])
        self.assertNotIn("contact",other.call(path)[1]["donation"])
        self.assertNotIn("contact",self.anonymous.call(path)[1]["donation"])
        chosen.app = create_app(self.db)
        self.assertEqual(chosen.call(path)[1]["donation"]["contact"],data["contact"])
        chosen.call("/api/account","DELETE",{"password":PASSWORD})
        self.assertEqual(self.anonymous.call(path)[1]["donation"]["status"],"available")
        self.assertEqual(self.a.call(path+"/status","PATCH",{"status":"donated"})[0],200)
        self.assertEqual(self.anonymous.call("/api/donations?status=available")[1]["donations"],[])

    def test_health_arquivos_e_catalogo(self):
        self.assertEqual(self.anonymous.call("/healthz"),(200,b"ok"))
        self.assertIn(b"Pertencer",self.anonymous.call("/")[1])
        self.assertEqual(self.anonymous.call("/catalogo.json")[1]["area"],"Palhoça, SC")
        self.assertEqual(self.anonymous.call("/recursos.json")[1],RESOURCES)
        self.assertEqual(self.anonymous.call("/backend/accounts.py")[0],404)
        with connect(self.db) as db:
            self.assertEqual(db.execute("SELECT count(*) FROM schema_migrations").fetchone()[0],2)
            self.assertEqual(db.execute("PRAGMA foreign_keys").fetchone()[0],1)
        db.close()


if __name__=="__main__":
    unittest.main()
