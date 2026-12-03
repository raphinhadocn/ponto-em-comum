import json
from pathlib import Path

from .common import ApiError, actor_id, author, blocked, columns, flag, identifier, media_reference, notify, now, one, photo, photo_response, photo_select, respond, set_flag, string, success, uid
from .db import atomic

DIST = Path(__file__).resolve().parents[1] / "dist"
CATALOG = json.loads((DIST/"catalogo.json").read_text(encoding="utf-8"))
RESOURCES = json.loads((DIST/"recursos.json").read_text(encoding="utf-8"))
TOPICS = set(("Convivência e amizades","Família","Escola e educação","Trabalho","Acessibilidade",
              "Experiências pessoais","Esportes e lazer","Tecnologia assistiva","Dúvidas gerais"))


def exists(items,key):
    return any(item["id"]==key for item in items)


def has_club(db,key):
    if not exists(CATALOG["clubs"],key) and not one(db,"SELECT id FROM clubs WHERE id=?",(key,)):
        raise ApiError(404,"Clube não encontrado.")


def has_place(db,key):
    if not exists(CATALOG["places"],key) and not one(db,"SELECT id FROM places WHERE id=?",(key,)):
        raise ApiError(404,"Local não encontrado.")


def visible_post(db,key,user):
    result = one(db,"SELECT p.* FROM posts p WHERE id=? AND "+blocked("p.user_id"),(key,user,user))
    if not result:
        raise ApiError(404,"Publicação não encontrada.")
    return result


def clubs(db):
    entries = db.execute(f"SELECT c.id,c.name,c.category,c.description,{columns()},"
                         "(SELECT count(*) FROM memberships WHERE club_id=c.id) AS memberCount "
                         "FROM clubs c JOIN users u ON u.id=c.user_id ORDER BY c.created_at DESC LIMIT 100")
    return respond({"clubs":[{"id":row["id"],"name":row["name"],"category":row["category"],"description":row["description"],
                              "memberCount":row["memberCount"],"author":author(row)} for row in entries]})


def create_club(db,body,user):
    club = uid()
    values = (club,user,string(body.get("name"),"Nome",90,3),string(body.get("category"),"Categoria",60,2),
              string(body.get("description"),"Descrição",800,3),now())
    with atomic(db):
        db.execute("INSERT INTO clubs(id,user_id,name,category,description,created_at) VALUES(?,?,?,?,?,?)",values)
        db.execute("INSERT INTO memberships(club_id,user_id,created_at) VALUES(?,?,?)",(club,user,now()))
    return respond({"id":club},201)


def members(db,club,user):
    has_club(db,club)
    entries = db.execute(f"SELECT {columns()} FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.club_id=? AND "+
                         blocked("u.id")+" ORDER BY m.created_at LIMIT 100",(club,user,user))
    return respond({"members":[author(row) for row in entries]})


def membership(db,body,club,user):
    has_club(db,club)
    return set_flag(db,body,"INSERT OR IGNORE INTO memberships(club_id,user_id,created_at) VALUES(?,?,?)",
                    "DELETE FROM memberships WHERE club_id=? AND user_id=?",(club,user,now()),(club,user))


def event_interest(db,body,event,user):
    if not exists(CATALOG["events"],event):
        raise ApiError(404,"Atividade não encontrada.")
    return set_flag(db,body,"INSERT OR IGNORE INTO interests(user_id,event_id,created_at) VALUES(?,?,?)",
                    "DELETE FROM interests WHERE user_id=? AND event_id=?",(user,event,now()),(user,event))


def save_item(db,body,kind,item,user):
    catalog = {"event":CATALOG["events"],"project":CATALOG["projects"],"opportunity":RESOURCES["opportunities"]}
    if kind=="post":
        visible_post(db,item,user)
    elif kind not in catalog or not exists(catalog[kind],item):
        raise ApiError(404,"Item não encontrado.")
    return set_flag(db,body,"INSERT OR IGNORE INTO saved(user_id,kind,item_id,created_at) VALUES(?,?,?,?)",
                    "DELETE FROM saved WHERE user_id=? AND kind=? AND item_id=?",(user,kind,item,now()),(user,kind,item))


def feed(db,req,user):
    club,category,query = (req.param(key) for key in ("club","category","q"))
    where = [blocked("p.user_id")]
    args = [user,user,user,user]
    if club:
        has_club(db,identifier(club))
        where.append("p.kind='club' AND p.club_id=?")
        args.append(club)
    elif req.param("scope")!="all":
        where.append("p.kind='forum'")
    if category:
        where.append("p.category=?"); args.append(category[:80])
    if query:
        where.append("instr(lower(p.body),lower(?))>0"); args.append(query[:120])
    results = db.execute(f"SELECT p.id,p.kind,p.club_id,p.category,p.body,p.created_at,{photo_select('p')},{columns()},"
                         "(SELECT count(*) FROM likes l WHERE l.post_id=p.id) AS likes,"
                         "EXISTS(SELECT 1 FROM likes l WHERE l.post_id=p.id AND l.user_id=?) AS liked,"
                         "EXISTS(SELECT 1 FROM saved s WHERE s.item_id=p.id AND s.kind='post' AND s.user_id=?) AS saved "
                         "FROM posts p JOIN users u ON u.id=p.user_id WHERE "+" AND ".join(where)+
                         " ORDER BY p.created_at DESC LIMIT 40",args).fetchall()
    comments = {}
    if results:
        keys = [row["id"] for row in results]
        placeholders = ",".join("?" for _ in keys)
        replies = db.execute(f"SELECT c.id,c.parent_id,c.post_id,c.body,c.created_at,{columns()} FROM comments c "
                             f"JOIN users u ON u.id=c.user_id WHERE c.post_id IN ({placeholders}) AND "+blocked("c.user_id")+
                             " ORDER BY c.created_at ASC LIMIT 400",(*keys,user,user))
        for row in replies:
            comments.setdefault(row["post_id"],[]).append({"id":row["id"],"parentId":row["parent_id"],"body":row["body"],
                                                           "createdAt":row["created_at"],"author":author(row)})
    return respond({"posts":[{"id":row["id"],"kind":row["kind"],"clubId":row["club_id"],"category":row["category"],"body":row["body"],
                              "photo":media_reference(row["photo"],"post",row["id"]),"author":author(row),"createdAt":row["created_at"],
                              "likes":row["likes"],"liked":bool(row["liked"]),"saved":bool(row["saved"]),"comments":comments.get(row["id"],[])}
                             for row in results]})


def create_post(db,data,user):
    kind = data.get("kind")
    if kind not in ("forum","club"):
        raise ApiError(400,"Selecione o destino da publicação.")
    club = identifier(data.get("clubId")) if kind=="club" else None
    category = "" if club else string(data.get("category"),"Tema",80,2)
    if not club and category not in TOPICS:
        raise ApiError(400,"Escolha um tema válido.")
    message = string(data.get("body"),"Mensagem",2500)
    image = photo(data.get("photo"))
    if not message and not image:
        raise ApiError(400,"Escreva uma mensagem ou anexe uma foto.")
    item = uid()
    with atomic(db):
        if club and not one(db,"SELECT club_id FROM memberships WHERE club_id=? AND user_id=?",(club,user)):
            raise ApiError(403,"Entre no clube para publicar.")
        db.execute("INSERT INTO posts(id,user_id,kind,club_id,category,body,photo,created_at) VALUES(?,?,?,?,?,?,?,?)",
                   (item,user,kind,club,category,message,image,now()))
        if club:
            db.execute("INSERT INTO notifications(id,user_id,actor_id,kind,entity_id,text,created_at) "
                       "SELECT lower(hex(randomblob(16))),m.user_id,?,'club',?,'Nova publicação em um clube que você acompanha.',? "
                       "FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.club_id=? AND m.user_id<>? AND u.notify=1 AND "+
                       blocked("m.user_id"),(user,item,now(),club,user,user,user))
    return respond({"id":item},201)


def post_action(db,req,item,action,user):
    data = req.json() if (req.method,action) in {("PUT","like"),("POST","comments")} else {}
    with atomic(db):
        post = visible_post(db,item,user)
        if req.method=="DELETE" and not action:
            if post["user_id"]!=user:
                raise ApiError(403,"Você pode excluir suas próprias publicações.")
            db.execute("DELETE FROM saved WHERE kind='post' AND item_id=?",(item,))
            db.execute("DELETE FROM posts WHERE id=?",(item,))
            return success()
        if req.method=="PUT" and action=="like":
            enabled = flag(data.get("enabled"),"Curtida")
            changed = db.execute("INSERT OR IGNORE INTO likes(post_id,user_id) VALUES(?,?)" if enabled else
                                 "DELETE FROM likes WHERE post_id=? AND user_id=?",(item,user)).rowcount
            if enabled and changed:
                notify(db,post["user_id"],user,"like",item,"Sua publicação recebeu uma curtida.")
            return success()
        if req.method=="POST" and action=="comments":
            parent_id = identifier(data.get("parentId")) if data.get("parentId") else None
            parent = one(db,"SELECT c.user_id FROM comments c WHERE c.id=? AND c.post_id=? AND "+blocked("c.user_id"),
                         (parent_id,item,user,user)) if parent_id else None
            if parent_id and not parent:
                raise ApiError(404,"Comentário não encontrado.")
            comment = uid()
            db.execute("INSERT INTO comments(id,post_id,user_id,parent_id,body,created_at) VALUES(?,?,?,?,?,?)",
                       (comment,item,user,parent_id,string(data.get("body"),"Comentário",1100,1),now()))
            notify(db,parent["user_id"] if parent else post["user_id"],user,"reply" if parent else "comment",item,
                   "Responderam ao seu comentário." if parent else "Sua publicação recebeu um comentário.")
            return respond({"id":comment},201)
    raise ApiError(404,"Recurso não encontrado.")


def person(db,username,user):
    record = one(db,"SELECT id,name,username,bio,avatar,city,state,location_public,interests FROM users u WHERE username=? AND "+
                 blocked("u.id"),(string(username,"Usuário",28,1),user,user))
    if not record:
        raise ApiError(404,"Perfil não encontrado.")
    return respond({"person":{
        "id":record["id"],"name":record["name"],"username":record["username"],"bio":record["bio"],
        "avatar":media_reference(record["avatar"],"avatar",record["id"]),
        "city":record["city"] if record["location_public"] else "",
        "state":record["state"] if record["location_public"] else "",
        "interests":json.loads(record["interests"]),
    }})


def places(db,user):
    key = actor_id(user)
    entries = db.execute(f"SELECT p.id,p.name,p.address,p.category,p.description,p.created_at,{photo_select('p')},{columns()} "
                         "FROM places p LEFT JOIN users u ON u.id=p.user_id WHERE "+blocked("p.user_id")+
                         " ORDER BY p.created_at DESC LIMIT 100",(key,key))
    return respond({"places":[{"id":r["id"],"name":r["name"],"address":r["address"],"category":r["category"],"description":r["description"],
                               "createdAt":r["created_at"],"photo":media_reference(r["photo"],"place",r["id"]),"author":author(r)} for r in entries]})


def reviews(db,place,user):
    has_place(db,place)
    key = actor_id(user)
    entries = db.execute(f"SELECT r.id,r.physical,r.sensory,r.service,r.body,r.created_at,{photo_select('r')},{columns()} "
                         "FROM reviews r JOIN users u ON u.id=r.user_id WHERE r.place_id=? AND "+blocked("r.user_id")+
                         " ORDER BY r.created_at DESC LIMIT 100",(place,key,key))
    return respond({"reviews":[{"id":r["id"],"placeId":place,"physical":r["physical"],"sensory":r["sensory"],"service":r["service"],"body":r["body"],
                                 "photo":media_reference(r["photo"],"review",r["id"]),"author":author(r),"createdAt":r["created_at"]} for r in entries]})


def place_fields(data):
    return (string(data.get("name"),"Nome do local",110,3),string(data.get("address"),"Endereço público",200,4),
            string(data.get("category"),"Categoria",70,2),string(data.get("description"),"Descrição",1000,3),photo(data.get("photo")))


def store_place(db,data,user,key=None):
    name,address,category,description,image = place_fields(data)
    if not key:
        key = uid()
        db.execute("INSERT INTO places(id,user_id,name,address,category,description,photo,created_at) VALUES(?,?,?,?,?,?,?,?)",
                   (key,user,name,address,category,description,image,now()))
        return respond({"id":key},201)
    changed = db.execute("UPDATE places SET name=?,address=?,category=?,description=?,photo=coalesce(nullif(?,''),photo) WHERE id=? AND user_id=?",
                         (name,address,category,description,image,key,user)).rowcount
    if not changed:
        raise ApiError(403,"Você pode editar um local que cadastrou.")
    return success()


def store_review(db,body,place,user):
    has_place(db,place)
    scores = [body.get(key) for key in ("physical","sensory","service")]
    if any(value is not None and (type(value) is not int or not 1<=value<=5) for value in scores):
        raise ApiError(400,"Selecione uma nota de 1 a 5 em cada categoria que desejar avaliar.")
    message,image = string(body.get("body"),"Relato",1100),photo(body.get("photo"))
    if not any(value is not None for value in scores) and not message and not image:
        raise ApiError(400,"Informe uma nota, um relato ou uma foto.")
    db.execute("INSERT INTO reviews(id,user_id,place_id,physical,sensory,service,body,photo,created_at) VALUES(?,?,?,?,?,?,?,?,?) "
               "ON CONFLICT(user_id,place_id) DO UPDATE SET physical=excluded.physical,sensory=excluded.sensory,service=excluded.service,"
               "body=excluded.body,photo=excluded.photo,created_at=excluded.created_at",(uid(),user,place,*scores,message,image,now()))
    return success()


def block_list(db,user):
    entries = db.execute(f"SELECT {columns()} FROM blocks b JOIN users u ON u.id=b.blocked_id WHERE b.user_id=?",(user,))
    return respond({"people":[author(row) for row in entries]})


def block_user(db,data,target,user):
    if target==user or not one(db,"SELECT id FROM users WHERE id=?",(target,)):
        raise ApiError(400,"Perfil inválido para bloqueio.")
    return set_flag(db,data,"INSERT OR IGNORE INTO blocks(user_id,blocked_id) VALUES(?,?)",
                    "DELETE FROM blocks WHERE user_id=? AND blocked_id=?",(user,target),(user,target))


def report(db,data,user):
    target = identifier(data.get("targetId"))
    kind = string(data.get("targetType"),"Tipo",20,1)
    tables = {"post":"posts","comment":"comments","user":"users","place":"places"}
    if kind not in tables:
        raise ApiError(400,"Tipo de denúncia inválido.")
    if not(kind=="place" and exists(CATALOG["places"],target)) and not one(db,f"SELECT id FROM {tables[kind]} WHERE id=?",(target,)):
        raise ApiError(404,"Item não encontrado.")
    db.execute("INSERT INTO reports(id,reporter_id,target_type,target_id,reason,created_at) VALUES(?,?,?,?,?,?) "
               "ON CONFLICT(reporter_id,target_type,target_id) DO NOTHING",(uid(),user,kind,target,string(data.get("reason"),"Motivo",700,6),now()))
    return success()


def moderation(db,req,key,user,moderator):
    if user != moderator:
        raise ApiError(403,"A fila está disponível somente à pessoa encarregada da revisão.")
    if req.method=="GET":
        rows = db.execute("SELECT id,target_type AS targetType,target_id AS targetId,reason,status,created_at AS createdAt FROM reports "
                          "ORDER BY created_at DESC LIMIT 100")
        return respond({"reports":[dict(row) for row in rows]})
    if req.method=="PATCH":
        state = req.json().get("status")
        if state not in ("open","resolved","rejected"):
            raise ApiError(400,"Estado inválido.")
        db.execute("UPDATE reports SET status=?,reviewed_at=? WHERE id=?",(state,now(),identifier(key)))
        return success()
    raise ApiError(404,"Recurso não encontrado.")


def notifications(db,user):
    entries = db.execute("SELECT n.id,n.kind,n.entity_id AS entityId,n.text,n.created_at AS createdAt,n.read_at IS NOT NULL AS read "
                         "FROM notifications n WHERE n.user_id=? AND "+blocked("n.actor_id")+
                         " ORDER BY n.created_at DESC LIMIT 60",(user,user,user))
    return respond({"notifications":[{**dict(row),"read":bool(row["read"])} for row in entries]})


def read_notifications(db,data,user):
    key = data.get("id")
    if key:
        db.execute("UPDATE notifications SET read_at=? WHERE user_id=? AND read_at IS NULL AND id=?",(now(),user,identifier(key)))
    else:
        db.execute("UPDATE notifications SET read_at=? WHERE user_id=? AND read_at IS NULL",(now(),user))
    return success()


def media(db,kind,item,user):
    tables = {"post":"posts","review":"reviews","place":"places","avatar":"users"}
    if kind not in tables:
        raise ApiError(404,"Imagem não encontrada.")
    table = tables[kind]
    field,owner = ("avatar","m.id") if kind=="avatar" else ("photo","m.user_id")
    record = one(db,f"SELECT m.{field} AS image FROM {table} m WHERE m.id=? AND "+blocked(owner),(item,user,user))
    return photo_response(record["image"] if record else "")
