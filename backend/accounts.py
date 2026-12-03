import hashlib
import hmac
import json
import re
import secrets
import sqlite3
import time
from datetime import date, datetime, timedelta, timezone
from http.cookies import CookieError, SimpleCookie

from .common import ApiError, flag, media_reference, now, one, photo, respond, string, uid
from .db import atomic

COOKIE = "pertencer_session"
TERMS_VERSION = "2026-12-02"
SESSION_TTL = 14 * 24 * 60 * 60
KDF_ITERATIONS = 600_000
DUMMY_SALT = "6bfd27f4fb31dd98913f0ed37e6a3fcf4"
UF = set("AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split())


def require_user(user):
    if user is None:
        raise ApiError(401,"Entre na sua conta para continuar.")
    return user


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def session_token(req):
    try:
        cookie = SimpleCookie(req.header("Cookie")).get(COOKIE)
    except CookieError:
        return ""
    token = cookie.value if cookie else ""
    return token if re.fullmatch(r"[a-f0-9]{64}",token) else ""


def session_cookie(req, token="", age=SESSION_TTL):
    secure = "; Secure" if req.scheme=="https" else ""
    return (("Set-Cookie",f"{COOKIE}={token}; Path=/; HttpOnly; SameSite=Strict; Max-Age={age}{secure}"),)


def authenticate(db,req):
    token = session_token(req)
    if not token:
        return None
    return one(db,"SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?",
               (digest(token),int(time.time()*1000)))


def private_user(db,user):
    if user is None:
        return None
    key = user["id"]
    saved = {kind:[] for kind in ("post","project","opportunity","event")}
    for item in db.execute("SELECT kind,item_id FROM saved WHERE user_id=? ORDER BY created_at DESC",(key,)):
        saved[item["kind"]].append(item["item_id"])
    return {
        "id":key, "name":user["name"], "username":user["username"], "email":user["email"], "birthDate":user["birth_date"],
        "city":user["city"], "state":user["state"], "avatar":media_reference(user["avatar"],"avatar",key),
        "bio":user["bio"], "interests":json.loads(user["interests"]), "preferences":json.loads(user["preferences"]),
        "locationPublic":bool(user["location_public"]), "notify":bool(user["notify"]), "saved":saved,
        "joined":[item["club_id"] for item in db.execute("SELECT club_id FROM memberships WHERE user_id=? ORDER BY created_at DESC",(key,))],
        "interest":[item["event_id"] for item in db.execute("SELECT event_id FROM interests WHERE user_id=? ORDER BY created_at DESC",(key,))],
    }


def password_input(value, signup=False):
    if not isinstance(value,str) or not (12 if signup else 1)<=len(value)<=128 or not value.strip():
        raise ApiError(400,"Use uma senha com 12 a 128 caracteres." if signup else "Informe a senha.")
    try:
        value.encode("utf-8")
    except UnicodeError:
        raise ApiError(400,"A senha contém um caractere inválido.") from None
    return value


def password_hash(password,salt):
    return hashlib.pbkdf2_hmac("sha256",password.encode(),bytes.fromhex(salt),KDF_ITERATIONS).hex()


def throttle(db,scope,key,limit):
    fingerprint = digest(key)
    window = int(time.time())//900
    hit = one(db,"INSERT INTO auth_limits(scope,fingerprint,window,hits) VALUES(?,?,?,1) "
              "ON CONFLICT(scope,fingerprint) DO UPDATE SET hits=CASE WHEN window=excluded.window "
              "THEN MIN(hits+1,?) ELSE 1 END,window=excluded.window RETURNING hits",(scope,fingerprint,window,limit+1))
    if hit["hits"]>limit:
        raise ApiError(429,"Muitas tentativas. Aguarde alguns minutos para tentar novamente.")


def throttle_client(db,req,scope,identity):
    address = req.environ.get("REMOTE_ADDR","")
    # Render terminates TLS at its proxy. Keep per-account limits behind that proxy.
    if address and not req.environ.get("pertencer.render"):
        throttle(db,scope+"-rede",address,16 if scope=="registro" else 45)
    throttle(db,scope,identity,5 if scope=="registro" else 10)


def city_state(data, previous=None):
    city = string(data.get("city",previous["city"] if previous else None),"Cidade",80,2)
    state = string(data.get("state",previous["state"] if previous else None),"Estado",2,2).upper()
    if state not in UF:
        raise ApiError(400,"Informe uma UF válida.")
    return city,state


def read_avatar(value):
    if isinstance(value,str) and value.startswith("data:"):
        return photo(value)
    value = string(value,"Avatar",24)
    if re.search(r'[<>&"\'/\\]',value):
        raise ApiError(400,"Avatar inválido.")
    return value


def adult_birth(value):
    value = string(value,"Data de nascimento",10,10)
    try:
        birthday = date.fromisoformat(value)
    except ValueError:
        raise ApiError(400,"Informe uma data de nascimento válida.") from None
    if birthday.year<1900 or birthday.isoformat()!=value:
        raise ApiError(400,"Informe uma data de nascimento válida.")
    today = datetime.now(timezone(timedelta(hours=-3))).date()
    years = today.year-birthday.year-((today.month,today.day)<(birthday.month,birthday.day))
    if years<18:
        raise ApiError(403,"Nesta etapa, o cadastro está disponível para pessoas a partir de 18 anos.")
    return value


def create_session(db,user_id):
    token = secrets.token_hex(32)
    db.execute("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)",
               (digest(token),user_id,int((time.time()+SESSION_TTL)*1000)))
    return token


def register(db,req):
    data = req.json()
    birth = adult_birth(data.get("birthDate"))
    if data.get("acceptTerms") is not True:
        raise ApiError(400,"Leia e aceite os Termos de Uso e a Política de Privacidade.")
    name = string(data.get("name"),"Nome",80,2)
    login = string(data.get("username"),"Nome de usuário",28,3).lower()
    if not re.fullmatch(r"[a-z0-9][a-z0-9._-]*",login):
        raise ApiError(400,"O nome de usuário aceita letras sem acento, números, ponto, hífen e sublinhado.")
    email = string(data.get("email"),"E-mail",254,4).lower()
    if not re.fullmatch(r"[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+",email):
        raise ApiError(400,"Informe um e-mail válido.")
    password = password_input(data.get("password"),True)
    if password != data.get("confirmPassword"):
        raise ApiError(400,"As senhas precisam ser iguais.")
    city,state = city_state(data)
    avatar = read_avatar(data.get("avatar"))
    throttle_client(db,req,"registro",email)
    salt = secrets.token_hex(16)
    hashed = password_hash(password,salt)
    key = uid()
    try:
        with atomic(db):
            db.execute("INSERT INTO users(id,username,email,name,birth_date,city,state,avatar,password_hash,salt,terms_version,created_at) "
                       "VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",(key,login,email,name,birth,city,state,avatar,hashed,salt,TERMS_VERSION,now()))
            token = create_session(db,key)
    except sqlite3.IntegrityError as error:
        if "users.username" in str(error) or "users.email" in str(error):
            raise ApiError(409,"Este e-mail ou nome de usuário já está em uso.") from None
        raise
    return respond({"user":private_user(db,one(db,"SELECT * FROM users WHERE id=?",(key,)))},201,session_cookie(req,token))


def login(db,req):
    data = req.json()
    identity = string(data.get("identity"),"E-mail ou nome de usuário",254,1).lower()
    password = password_input(data.get("password"))
    throttle_client(db,req,"entrada",identity)
    user = one(db,"SELECT * FROM users WHERE username=? OR email=?",(identity,identity))
    hashed = password_hash(password,user["salt"] if user else DUMMY_SALT)
    if not user or not hmac.compare_digest(user["password_hash"],hashed):
        raise ApiError(401,"E-mail, nome de usuário ou senha incorretos.")
    with atomic(db):
        token = create_session(db,user["id"])
        db.execute("DELETE FROM sessions WHERE expires_at<=?",(int(time.time()*1000),))
        old = session_token(req)
        if old:
            db.execute("DELETE FROM sessions WHERE token_hash=?",(digest(old),))
    return respond({"user":private_user(db,user)},headers=session_cookie(req,token))


def logout(db,req):
    token = session_token(req)
    if token:
        db.execute("DELETE FROM sessions WHERE token_hash=?",(digest(token),))
    return respond({"user":None},headers=session_cookie(req,age=0))


def validated_interests(value):
    if not isinstance(value,list) or len(value)>30:
        raise ApiError(400,"Escolha até 30 interesses.")
    return list(dict.fromkeys(string(item,"Interesse",55,1) for item in value))


def validated_preferences(value):
    def small(item):
        return (item is None or type(item) is bool or (isinstance(item,str) and len(item)<=220 and not re.search(r"[\ud800-\udfff]",item)) or
                (type(item) in (int,float) and 0<=item<=250))
    if not isinstance(value,dict) or len(value)>50:
        raise ApiError(400,"Preferências inválidas.")
    for key,item in value.items():
        if not re.fullmatch(r"[a-zA-Z][a-zA-Z0-9_-]{0,60}",key) or key in {"constructor","prototype","__proto__"}:
            raise ApiError(400,"Preferência inválida.")
        if not small(item) and not (isinstance(item,list) and len(item)<=28 and all(map(small,item))):
            raise ApiError(400,"Preferência inválida.")
    return value


def profile(db,req,user):
    data = req.json()
    key = user["id"]
    city,state = city_state(data,user)
    avatar = data.get("avatar",media_reference(user["avatar"],"avatar",key))
    avatar = user["avatar"] if avatar==media_reference(user["avatar"],"avatar",key) else read_avatar(avatar)
    values = (
        string(data.get("name",user["name"]),"Nome",80,2),city,state,avatar,
        string(data.get("bio",user["bio"]),"Apresentação",1500),
        json.dumps(validated_interests(data["interests"])) if "interests" in data else user["interests"],
        json.dumps(validated_preferences(data["preferences"])) if "preferences" in data else user["preferences"],
        int(flag(data["locationPublic"],"Localização pública")) if "locationPublic" in data else user["location_public"],
        int(flag(data["notify"],"Notificações")) if "notify" in data else user["notify"],
        key,
    )
    db.execute("UPDATE users SET name=?,city=?,state=?,avatar=?,bio=?,interests=?,preferences=?,location_public=?,notify=? WHERE id=?",values)
    return respond({"user":private_user(db,one(db,"SELECT * FROM users WHERE id=?",(key,)))})


def delete_account(db,req,user):
    key = user["id"]
    password = password_input(req.json().get("password"))
    throttle_client(db,req,"exclusao",key)
    if not hmac.compare_digest(user["password_hash"],password_hash(password,user["salt"])):
        raise ApiError(401,"Senha incorreta.")
    with atomic(db):
        db.execute("DELETE FROM saved WHERE kind='post' AND item_id IN (SELECT id FROM posts WHERE user_id=?)",(key,))
        db.execute("DELETE FROM memberships WHERE club_id IN (SELECT id FROM clubs WHERE user_id=?)",(key,))
        db.execute("DELETE FROM reviews WHERE place_id IN (SELECT id FROM places WHERE user_id=?)",(key,))
        db.execute("DELETE FROM places WHERE user_id=?",(key,))
        db.execute("DELETE FROM users WHERE id=?",(key,))
    return respond({"ok":True,"user":None},headers=session_cookie(req,age=0))
