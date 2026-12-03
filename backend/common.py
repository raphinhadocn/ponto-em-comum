import base64
import binascii
import json
import re
from dataclasses import dataclass
from datetime import datetime, timezone
from urllib.parse import parse_qs
from uuid import uuid4

IDENTIFIER = re.compile(r"[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}")
PHOTO = re.compile(r"data:(image/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})")
MAX_BODY = 380_000


class ApiError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


@dataclass
class Response:
    body: bytes
    status: int = 200
    mimetype: str = "application/json; charset=utf-8"
    headers: tuple = ()


def respond(value, status=200, headers=()):
    return Response(json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode("utf-8"), status, headers=headers)


def success():
    return respond({"ok": True})


class Request:
    def __init__(self, environ):
        self.environ = environ
        self.method = environ["REQUEST_METHOD"]
        self.path = environ.get("PATH_INFO", "/")
        self.query = parse_qs(environ.get("QUERY_STRING", ""), max_num_fields=50)
        secure_proxy = environ.get("pertencer.render") and self.header("X-Forwarded-Proto") == "https"
        self.scheme = "https" if secure_proxy else environ["wsgi.url_scheme"]
        self.host = self.header("Host") or "localhost"

    def header(self, name):
        return self.environ.get("HTTP_" + name.upper().replace("-", "_"), "")

    def param(self, name, default=""):
        return self.query.get(name,[default])[0]

    def same_origin(self):
        origin = self.header("Origin")
        if (origin and origin != f"{self.scheme}://{self.host}") or self.header("Sec-Fetch-Site") == "cross-site":
            raise ApiError(403,"Esta ação precisa ser iniciada no Pertencer.")

    def json(self):
        content_type = self.environ.get("CONTENT_TYPE", "").split(";",1)[0].strip().lower()
        if content_type != "application/json":
            raise ApiError(415,"Envie os dados em JSON.")
        try:
            length = int(self.environ.get("CONTENT_LENGTH") or 0)
        except ValueError:
            raise ApiError(400,"Tamanho do pedido inválido.") from None
        if length > MAX_BODY:
            raise ApiError(413,"Dados maiores que o limite permitido.")
        if length <= 0:
            raise ApiError(400,"Preencha os dados solicitados.")
        try:
            value = json.loads(self.environ["wsgi.input"].read(length).decode("utf-8"))
        except (UnicodeError, ValueError, RecursionError):
            raise ApiError(400,"Dados JSON inválidos.") from None
        if not isinstance(value,dict):
            raise ApiError(400,"Os dados devem ser um objeto JSON.")
        return value


def string(value, label, maximum, minimum=0):
    if value is None and not minimum:
        return ""
    if not isinstance(value,str):
        raise ApiError(400,f"{label} inválido.")
    value = value.strip()
    if not minimum <= len(value) <= maximum or re.search(r"[\x00-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff]",value):
        raise ApiError(400,f"{label} deve ter de {minimum} a {maximum} caracteres válidos.")
    return value


def identifier(value):
    if not isinstance(value,str) or not IDENTIFIER.fullmatch(value):
        raise ApiError(400,"Identificador inválido.")
    return value


def flag(value, label):
    if type(value) is not bool:
        raise ApiError(400,f"{label} deve estar marcado ou desmarcado.")
    return value


def decode_photo(value):
    match = PHOTO.fullmatch(value) if isinstance(value,str) else None
    if not match:
        raise ApiError(400,"Use foto JPG, PNG ou WebP.")
    kind, encoded = match.groups()
    try:
        data = base64.b64decode(encoded,validate=True)
    except (ValueError,binascii.Error):
        raise ApiError(400,"Foto inválida.") from None
    signatures = {"image/jpeg":b"\xff\xd8\xff","image/png":b"\x89PNG\r\n\x1a\n","image/webp":b"RIFF"}
    if not data.startswith(signatures[kind]) or (kind=="image/webp" and data[8:12]!=b"WEBP"):
        raise ApiError(400,"O arquivo não corresponde ao formato informado.")
    return kind,data


def photo(value):
    if not value:
        return ""
    if not isinstance(value,str) or len(value)>325_000:
        raise ApiError(413,"A foto deve ter até 240 KB.")
    decode_photo(value)
    return value


def photo_response(value):
    if not value:
        raise ApiError(404,"Imagem não encontrada.")
    kind,data = decode_photo(value)
    return Response(data,mimetype=kind)


def now():
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00","Z")


def uid():
    return str(uuid4())


def one(db, sql, parameters=()):
    return db.execute(sql,parameters).fetchone()


def columns(alias="u"):
    return (f"{alias}.id AS author_id,{alias}.name AS author_name,{alias}.username AS author_username,"
            f"CASE WHEN {alias}.avatar LIKE 'data:%' THEN 'media' ELSE {alias}.avatar END AS author_avatar,"
            f"{alias}.city AS author_city,{alias}.state AS author_state,{alias}.location_public AS author_location")


def blocked(expr):
    return ("NOT EXISTS(SELECT 1 FROM blocks b WHERE "
            f"(b.user_id=? AND b.blocked_id={expr}) OR (b.blocked_id=? AND b.user_id={expr}))")


def media_reference(value, kind, item_id):
    return f"/api/media/{kind}/{item_id}" if value and (value=="media" or value.startswith("data:")) else value or ""


def author(row):
    if not row["author_id"]:
        return None
    return {
        "id":row["author_id"], "name":row["author_name"], "username":row["author_username"],
        "avatar":media_reference(row["author_avatar"],"avatar",row["author_id"]),
        "city":row["author_city"] if row["author_location"] else "",
        "state":row["author_state"] if row["author_location"] else "",
    }


def photo_select(alias):
    return f"CASE WHEN {alias}.photo<>'' THEN 'media' ELSE '' END AS photo"


def actor_id(actor):
    return actor["id"] if actor is not None else ""


def notify(db, recipient, actor, kind, entity, message):
    if recipient and recipient != actor:
        db.execute("INSERT INTO notifications(id,user_id,actor_id,kind,entity_id,text,created_at) "
                   "SELECT ?,id,?,?,?,?,? FROM users WHERE id=? AND notify=1",
                   (uid(),actor,kind,entity,message,now(),recipient))


def set_flag(db, body, insert, delete, insert_args, delete_args):
    enabled=flag(body.get("enabled"),"Seleção")
    db.execute(insert if enabled else delete,insert_args if enabled else delete_args)
    return success()
