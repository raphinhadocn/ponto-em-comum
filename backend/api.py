from . import accounts, community, donations
from .common import ApiError, identifier, respond


def dispatch(db,req,moderator_id):
    method = req.method
    path = req.path.split("/")[2:]
    if method not in ("GET","HEAD"):
        req.same_origin()
    user = accounts.authenticate(db,req)
    match method,path:
        case "GET", ["me"]:
            return respond({"user":accounts.private_user(db,user),"moderator":bool(user and user["id"]==moderator_id)})
        case "POST", ["register"]:
            return accounts.register(db,req)
        case "POST", ["login"]:
            return accounts.login(db,req)
        case "POST", ["logout"]:
            return accounts.logout(db,req)
        case _, ["donations", *args] if len(args)<=2:
            key,action = (args+[None,None])[:2]
            return donations.dispatch(db,req,user,key,action)
        case "GET", ["clubs"]:
            return community.clubs(db)
        case "GET", ["places"]:
            return community.places(db,user)
        case "GET", ["places", key, "reviews"]:
            return community.reviews(db,identifier(key),user)

    actor = accounts.require_user(user)
    key = actor["id"]
    match method,path:
        case "PATCH", ["profile"]:
            return accounts.profile(db,req,actor)
        case "DELETE", ["account"]:
            return accounts.delete_account(db,req,actor)
        case "GET", ["people", username]:
            return community.person(db,username,key)
        case "POST", ["clubs"]:
            return community.create_club(db,req.json(),key)
        case "GET", ["clubs", club, "members"]:
            return community.members(db,identifier(club),key)
        case "PUT", ["memberships", club]:
            return community.membership(db,req.json(),identifier(club),key)
        case "PUT", ["interest", event]:
            return community.event_interest(db,req.json(),identifier(event),key)
        case "PUT", ["saved", kind, item]:
            return community.save_item(db,req.json(),kind,identifier(item),key)
        case "GET", ["feed"]:
            return community.feed(db,req,key)
        case "POST", ["posts"]:
            return community.create_post(db,req.json(),key)
        case _, ["posts", item, *args] if len(args)<=1:
            return community.post_action(db,req,identifier(item),args[0] if args else "",key)
        case "POST", ["places"]:
            return community.store_place(db,req.json(),key)
        case "PATCH", ["places", item]:
            return community.store_place(db,req.json(),key,identifier(item))
        case "PUT", ["places", item, "reviews"]:
            return community.store_review(db,req.json(),identifier(item),key)
        case "GET", ["blocks"]:
            return community.block_list(db,key)
        case "PUT", ["blocks", target]:
            return community.block_user(db,req.json(),identifier(target),key)
        case "POST", ["reports"]:
            return community.report(db,req.json(),key)
        case _, ["moderation", *args] if len(args)<=1:
            return community.moderation(db,req,args[0] if args else None,key,moderator_id)
        case "GET", ["notifications"]:
            return community.notifications(db,key)
        case "PUT", ["notifications", "read"]:
            return community.read_notifications(db,req.json(),key)
        case "GET", ["media", kind, item]:
            return community.media(db,kind,identifier(item),key)
    raise ApiError(404,"Recurso não encontrado.")
