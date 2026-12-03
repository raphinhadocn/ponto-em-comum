import re
import unicodedata

from .accounts import require_user
from .common import ApiError, actor_id, author, blocked, columns, identifier, notify, now, one, photo, photo_response, respond, string, success, uid
from .db import atomic

CATEGORIES = ("Cadeira de rodas","Andador","Muletas e bengalas","Apoio para banho","Comunicação e tecnologia assistiva","Outro equipamento")
CONDITIONS = ("Bom estado","Com sinais de uso","Precisa de reparo","Condição não avaliada")
TRANSITIONS = {"available":("reserved","donated","archived"),"reserved":("available","donated","archived"),"donated":(),"archived":("available",)}
FIELDS = ("d.id,d.user_id,d.title,d.category,d.condition,d.neighborhood,d.description,d.status,d.reserved_for,d.created_at,"
          " d.photo<>'' AS has_photo")
REQUESTED = "EXISTS(SELECT 1 FROM equipment_interests i WHERE i.donation_id=d.id AND i.user_id=?) AS requested"


def plain(value):
    return "".join(ch for ch in unicodedata.normalize("NFD",value) if not unicodedata.combining(ch)).lower()


def choice(value,items,label):
    if value not in items:
        raise ApiError(400,f"Selecione uma opção válida para {label}.")
    return value


def parse_listing(data):
    title = string(data.get("title"),"Título",90,4)
    category = choice(data.get("category"),CATEGORIES,"categoria")
    condition = choice(data.get("condition"),CONDITIONS,"estado de conservação")
    neighborhood = string(data.get("neighborhood"),"Bairro",65,2)
    description = string(data.get("description"),"Descrição",1100,6)
    contact = string(data.get("contact"),"Contato privado",160,5)
    search = plain(" ".join([title,category,neighborhood,description]))
    return (title,category,condition,neighborhood,description,search,contact),photo(data.get("photo"))


def serialize(row,user_id):
    return {
        "id":row["id"], "title":row["title"], "category":row["category"], "condition":row["condition"],
        "neighborhood":row["neighborhood"], "description":row["description"], "status":row["status"],
        "createdAt":row["created_at"], "owner":author(row), "isOwner":user_id==row["user_id"],
        "requested":bool(row["requested"]), "reservedForMe":row["status"]=="reserved" and row["reserved_for"]==user_id,
        "photo":f'/api/donations/{row["id"]}/photo' if row["has_photo"] else "",
    }


def public_list(db,req,user):
    user_id = actor_id(user)
    scope = choice(req.param("scope","public"),("public","mine","interest"),"lista")
    if scope!="public":
        require_user(user)
    parts = [blocked("d.user_id")]
    args = [user_id,user_id,user_id]
    if scope=="mine":
        parts.append("d.user_id=?")
        args.append(user_id)
    else:
        parts.append("d.status<>'archived'")
        if scope=="interest":
            parts.append("EXISTS(SELECT 1 FROM equipment_interests e WHERE e.donation_id=d.id AND e.user_id=?)")
            args.append(user_id)
    category = req.param("category")
    if category:
        parts.append("d.category=?")
        args.append(choice(category,CATEGORIES,"categoria"))
    state = req.param("status")
    if state:
        parts.append("d.status=?")
        args.append(choice(state,TRANSITIONS,"situação"))
    query = plain(req.param("q")[:90].strip())
    if query:
        query = re.sub(r"[%_\\]",lambda match:"\\"+match[0],query)
        parts.append("d.search_text LIKE ? ESCAPE '\\'")
        args.append("%"+query+"%")
    raw_page = req.param("page","1")
    if not re.fullmatch(r"[0-9]{1,5}",raw_page) or not 1<=int(raw_page)<=10000:
        raise ApiError(400,"Página inválida.")
    size = 24
    rows = db.execute(f"SELECT {FIELDS},{columns()},{REQUESTED} FROM equipment_donations d "
                      "JOIN users u ON u.id=d.user_id WHERE "+" AND ".join(parts)+
                      " ORDER BY d.created_at DESC,d.id DESC LIMIT ? OFFSET ?",
                      (*args,size+1,(int(raw_page)-1)*size)).fetchall()
    return respond({"donations":[serialize(row,user_id) for row in rows[:size]],"categories":CATEGORIES,
                    "conditions":CONDITIONS,"hasMore":len(rows)>size})


def visible(db,item,user_id):
    listing = one(db,f"SELECT {FIELDS},{columns()},d.contact,{REQUESTED} FROM equipment_donations d "
                  "JOIN users u ON u.id=d.user_id WHERE d.id=? AND (d.status<>'archived' OR d.user_id=?) AND "+blocked("d.user_id"),
                  (user_id,item,user_id,user_id,user_id))
    if not listing:
        raise ApiError(404,"Anúncio não encontrado.")
    return listing


def detail(db,listing,user_id):
    donation = serialize(listing,user_id)
    if donation["isOwner"]:
        inquiries = db.execute(f"SELECT i.note,i.created_at,{columns()} FROM equipment_interests i "
                              "JOIN users u ON u.id=i.user_id WHERE i.donation_id=? AND "+blocked("u.id")+" ORDER BY i.created_at",
                              (listing["id"],user_id,user_id))
        donation["interests"] = [{**author(row),"note":row["note"],"createdAt":row["created_at"],
                                  "selected":row["author_id"]==listing["reserved_for"]} for row in inquiries]
    if donation["isOwner"] or donation["reservedForMe"]:
        donation["contact"] = listing["contact"]
    return respond({"donation":donation})


def status_change(db,listing,user_id,data):
    state = data.get("status")
    if state not in TRANSITIONS[listing["status"]]:
        raise ApiError(409,"Atualize o anúncio para conferir a situação atual.")
    recipient = None
    sql = "UPDATE equipment_donations SET status=?,reserved_for=?,updated_at=? WHERE id=? AND user_id=? AND status=?"
    args = [state,recipient,now(),listing["id"],user_id,listing["status"]]
    if state=="reserved":
        recipient = args[1] = identifier(data.get("recipientId"))
        sql += (" AND EXISTS(SELECT 1 FROM equipment_interests e WHERE e.donation_id=equipment_donations.id "
                "AND e.user_id=? AND "+blocked("e.user_id")+")")
        args.extend((recipient,user_id,user_id))
    with atomic(db):
        if not db.execute(sql,args).rowcount:
            raise ApiError(409,"A situação do anúncio ou do interesse mudou. Abra o anúncio novamente.")
        if recipient:
            notify(db,recipient,user_id,"donation",listing["id"],"Sua solicitação de doação foi aceita.")
    return success()


def interest(db,req,listing,user_id):
    item = listing["id"]
    if listing["user_id"]==user_id:
        raise ApiError(403,"Você não pode solicitar um equipamento que anunciou.")
    if req.method=="POST":
        note = string(req.json().get("note"),"Mensagem",500)
        with atomic(db):
            result = db.execute("INSERT OR IGNORE INTO equipment_interests(donation_id,user_id,note,created_at) "
                                "SELECT id,?,?,? FROM equipment_donations d WHERE id=? AND status='available' AND "+blocked("d.user_id"),
                                (user_id,note,now(),item,user_id,user_id))
            if result.rowcount:
                notify(db,listing["user_id"],user_id,"donation",item,"Uma pessoa demonstrou interesse no seu equipamento.")
            elif not one(db,"SELECT 1 FROM equipment_interests WHERE donation_id=? AND user_id=?",(item,user_id)):
                raise ApiError(409,"Este equipamento não está disponível para receber novos interesses.")
    elif req.method=="DELETE":
        with atomic(db):
            db.execute("UPDATE equipment_donations SET status='available',reserved_for=NULL,updated_at=? "
                       "WHERE id=? AND status='reserved' AND reserved_for=?",(now(),item,user_id))
            db.execute("DELETE FROM equipment_interests WHERE donation_id=? AND user_id=?",(item,user_id))
    else:
        raise ApiError(404,"Ação de doação não encontrada.")
    return success()


def dispatch(db,req,user,item,action):
    user_id = actor_id(user)
    method = req.method
    if not item:
        if method=="GET":
            return public_list(db,req,user)
        if method=="POST":
            require_user(user)
            values,image = parse_listing(req.json())
            key,created = uid(),now()
            db.execute("INSERT INTO equipment_donations(id,user_id,title,category,condition,neighborhood,description,"
                       "search_text,contact,photo,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
                       (key,user_id,*values,image,created,created))
            return respond({"id":key},201)
        raise ApiError(404,"Ação de doação não encontrada.")
    listing = visible(db,identifier(item),user_id)
    if method=="GET" and not action:
        return detail(db,listing,user_id)
    if method=="GET" and action=="photo":
        record = one(db,"SELECT photo FROM equipment_donations WHERE id=?",(item,))
        return photo_response(record["photo"] if record else "")
    require_user(user)
    if action=="interest":
        return interest(db,req,listing,user_id)
    if listing["user_id"]!=user_id:
        raise ApiError(403,"Somente quem anunciou pode gerenciar a doação.")
    if method=="PATCH" and action=="status":
        return status_change(db,listing,user_id,req.json())
    if method=="PATCH" and not action:
        data = req.json()
        values,image = parse_listing(data)
        result = db.execute("UPDATE equipment_donations SET title=?,category=?,condition=?,neighborhood=?,description=?,"
                            "search_text=?,contact=?,photo=CASE WHEN ? THEN '' WHEN ?='' THEN photo ELSE ? END,updated_at=? "
                            "WHERE id=? AND user_id=? AND status IN ('available','reserved')",
                            (*values,data.get("removePhoto") is True,image,image,now(),item,user_id))
        if not result.rowcount:
            raise ApiError(409,"Somente anúncios disponíveis ou reservados podem ser editados.")
        return success()
    raise ApiError(404,"Ação de doação não encontrada.")
