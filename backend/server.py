# AssetGuard API
# Desenvolvido por Filipe Pitombeira · FLTEC
from dotenv import load_dotenv
load_dotenv()

import csv
import io
import logging
import os
import json
import uuid
import zipfile
from datetime import datetime, timezone, timedelta
from typing import Optional

import bcrypt
import jwt
import requests
from fastapi import APIRouter, Depends, FastAPI, File, Header, HTTPException, Query, Request, Response, UploadFile
from fastapi.responses import StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from database import PostgresDocumentStore

logger = logging.getLogger("assetguard")
db = PostgresDocumentStore(os.environ["DATABASE_URL"])
app = FastAPI(title="AssetGuard API", description="Sistema de Gestão de Ativos — Filipe Pitombeira · FLTEC")
api = APIRouter(prefix="/api")
JWT_ALGORITHM = "HS256"

# ==================== OBJECT STORAGE ====================
STORAGE_BASE = (os.environ.get("OBJECT_STORAGE_URL") or "").strip()
STORAGE_URL = STORAGE_BASE.rstrip("/") + "/objstore/api/v1/storage" if STORAGE_BASE else ""
APP_NAME = "assetguard"
_storage_key: Optional[str] = None
MIME_TYPES = {"jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "gif": "image/gif", "webp": "image/webp", "pdf": "application/pdf"}
ALLOWED_INVOICE_TYPES = {"application/pdf", "image/jpeg", "image/png", "image/webp"}
MAX_INVOICE_BYTES = 10 * 1024 * 1024  # 10MB


def init_storage() -> Optional[str]:
    global _storage_key
    if _storage_key:
        return _storage_key
    if not STORAGE_URL:
        logger.info("Object storage disabled: OBJECT_STORAGE_URL not configured")
        return None
    try:
        resp = requests.post(f"{STORAGE_URL}/init", timeout=30)
        resp.raise_for_status()
        _storage_key = resp.json().get("storage_key")
        logger.info("Object storage initialized")
    except Exception as e:
        logger.error(f"Storage init failed: {e}")
    return _storage_key


def put_object(path: str, data: bytes, content_type: str) -> dict:
    key = init_storage()
    if not key:
        raise HTTPException(503, "Armazenamento indisponível no momento")
    resp = requests.put(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": key, "Content-Type": content_type}, data=data, timeout=120)
    resp.raise_for_status()
    return resp.json()


def get_object(path: str) -> tuple[bytes, str]:
    key = init_storage()
    if not key:
        raise HTTPException(503, "Armazenamento indisponível no momento")
    resp = requests.get(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": key}, timeout=60)
    resp.raise_for_status()
    return resp.content, resp.headers.get("Content-Type", "application/octet-stream")


def now_iso():
    return datetime.now(timezone.utc).isoformat()


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode(), hashed.encode())


def token_for(user_id: str, email: str):
    return jwt.encode({"sub": user_id, "email": email, "exp": datetime.now(timezone.utc) + timedelta(days=1)}, os.environ["JWT_SECRET"], algorithm=JWT_ALGORITHM)


class AuthInput(BaseModel):
    email: str
    password: str


PERMISSIONS = ["view_dashboard", "manage_equipment", "manage_companies", "manage_maintenance", "manage_warranties", "edit_records", "import_csv", "manage_users", "view_reports"]
ROLE_DEFAULTS = {
    "Administrador": PERMISSIONS,
    "Gestor": ["view_dashboard", "manage_equipment", "manage_companies", "manage_maintenance", "manage_warranties", "edit_records", "import_csv", "view_reports"],
    "Técnico": ["view_dashboard", "manage_maintenance"],
    "Consulta": ["view_dashboard"],
}
SENSITIVE_KEYS = {"password_hash", "password", "token"}
AUDIT_ENTITIES = {"equipment", "warranty", "maintenance", "company"}


class UserCreate(BaseModel):
    name: str = Field(min_length=2)
    email: str
    password: str = Field(min_length=6)
    role: str = "Consulta"
    permissions: list[str] = []


class UserUpdate(BaseModel):
    name: str = Field(min_length=2)
    role: str
    active: bool = True
    permissions: list[str] = []


class PasswordChange(BaseModel):
    current_password: str
    new_password: str = Field(min_length=6)


class ProfileUpdate(BaseModel):
    name: str = Field(min_length=2)
    birth_date: str = ""
    avatar: str = ""


def safe_user(user):
    return {k: v for k, v in user.items() if k not in ("_id", "password_hash")}


def require_permission(user, permission):
    if user.get("role") == "Administrador" or permission in user.get("permissions", []):
        return user
    raise HTTPException(403, "Você não tem permissão para esta ação")


class EquipmentInput(BaseModel):
    patrimony_id: str = Field(min_length=1)
    company_id: str = ""
    type: str
    brand_model: str
    serial_number: str
    purchase_date: str
    status: str = "Disponível"
    anydesk_enabled: bool = False
    anydesk_number: str = ""
    ultravnc_enabled: bool = False


class EquipmentEditInput(EquipmentInput):
    justification: str = Field(min_length=1)


class CompanyInput(BaseModel):
    name: str = Field(min_length=1)
    active: bool = True
    document: str = ""
    contact: str = ""
    trade_name: str = ""
    email: str = ""
    phone: str = ""
    address: str = ""
    number: str = ""
    city: str = ""
    state: str = ""
    zip_code: str = ""


class WarrantyInput(BaseModel):
    equipment_id: str
    company_id: str = ""
    warranty_type: str
    start_date: str
    end_date: str
    supplier_contact: str = ""
    invoice_url: str = ""
    invoice_filename: str = ""
    invoice_source: str = ""  # "upload" | "link" | ""


class WarrantyEditInput(WarrantyInput):
    justification: str = Field(min_length=1)


class MaintenanceInput(BaseModel):
    equipment_id: str
    maintenance_type: str
    description: str
    entry_date: str
    exit_date: str = ""
    cost: float = 0
    technician: str
    location: str = ""
    status: str = "Aguardando Início"


class MaintenanceEditInput(MaintenanceInput):
    justification: str = Field(min_length=1)


class MaintenanceStatusInput(BaseModel):
    status: str


MAINTENANCE_STATUSES = {"Aguardando Início", "Em Manutenção", "Aguardando Peças", "Em Análise", "Manutenção Finalizada"}


def maintenance_status(record):
    status = record.get("status")
    if status in MAINTENANCE_STATUSES:
        return status
    return "Manutenção Finalizada" if record.get("exit_date") else "Aguardando Início"


async def current_user(request: Request):
    auth = request.headers.get("Authorization", "")
    token = auth[7:] if auth.startswith("Bearer ") else request.cookies.get("access_token")
    if not token:
        raise HTTPException(401, "Sessão expirada")
    try:
        payload = jwt.decode(token, os.environ["JWT_SECRET"], algorithms=[JWT_ALGORITHM])
        user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password_hash": 0})
        if not user:
            raise HTTPException(401, "Usuário não encontrado")
        return user
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Token inválido")


async def admin_user(user=Depends(current_user)):
    if user.get("role") != "Administrador":
        raise HTTPException(403, "Ação restrita a administradores")
    return user


def set_session(response, user):
    response.set_cookie("access_token", token_for(user["id"], user["email"]), httponly=True, max_age=86400, samesite="lax", secure=False)


def snapshot(doc):
    """Retorna um snapshot seguro removendo _id, campos sensíveis e mantendo os demais dados."""
    if not doc:
        return {}
    return {k: v for k, v in doc.items() if k != "_id" and k not in SENSITIVE_KEYS}


async def log_audit(*, action, entity_type, entity_id, actor, justification, before, after):
    entry = {
        "id": str(uuid.uuid4()),
        "action": action,
        "entity_type": entity_type,
        "entity_id": entity_id,
        "actor_id": actor.get("id"),
        "actor_email": actor.get("email"),
        "actor_name": actor.get("name"),
        "justification": justification,
        "before": snapshot(before),
        "after": snapshot(after),
        "created_at": now_iso(),
    }
    await db.audit_logs.insert_one(entry)
    entry.pop("_id", None)
    return entry


@api.post("/auth/register")
async def register(data: AuthInput, response: Response):
    email = data.email.lower().strip()
    if await db.users.find_one({"email": email}):
        raise HTTPException(409, "Este e-mail já está cadastrado")
    user = {"id": str(uuid.uuid4()), "email": email, "name": email.split("@")[0].title(), "role": "Consulta", "permissions": ROLE_DEFAULTS["Consulta"], "active": True, "password_hash": hash_password(data.password), "created_at": now_iso()}
    await db.users.insert_one(user)
    safe = {k: v for k, v in user.items() if k != "password_hash"}
    set_session(response, safe)
    safe["token"] = token_for(safe["id"], safe["email"])
    return safe


@api.post("/auth/login")
async def login(data: AuthInput, response: Response):
    user = await db.users.find_one({"email": data.email.lower().strip()})
    if not user or user.get("active", True) is False or not verify_password(data.password, user["password_hash"]):
        raise HTTPException(401, "E-mail ou senha incorretos")
    safe = {k: v for k, v in user.items() if k not in ("_id", "password_hash")}
    set_session(response, safe)
    safe["token"] = token_for(safe["id"], safe["email"])
    return safe


@api.post("/auth/logout")
async def logout(response: Response, user=Depends(current_user)):
    response.delete_cookie("access_token")
    return {"message": "Sessão encerrada"}


@api.get("/auth/me")
async def me(user=Depends(current_user)):
    return user


@api.post("/auth/change-password")
async def change_password(data: PasswordChange, user=Depends(current_user)):
    stored = await db.users.find_one({"id": user["id"]})
    if not stored or not verify_password(data.current_password, stored["password_hash"]):
        raise HTTPException(400, "A senha atual está incorreta")
    await db.users.update_one({"id": user["id"]}, {"$set": {"password_hash": hash_password(data.new_password)}})
    return {"message": "Senha alterada com sucesso"}


@api.put("/auth/profile")
async def update_profile(data: ProfileUpdate, user=Depends(current_user)):
    if data.avatar and (not data.avatar.startswith("data:image/") or len(data.avatar) > 2_000_000):
        raise HTTPException(400, "Imagem inválida ou maior que 1,5 MB")
    await db.users.update_one({"id": user["id"]}, {"$set": {"name": data.name.strip(), "birth_date": data.birth_date, "avatar": data.avatar}})
    return await db.users.find_one({"id": user["id"]}, {"_id": 0, "password_hash": 0})


@api.get("/admin/backup")
async def download_backup(user=Depends(admin_user)):
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        for collection_name in ("users", "companies", "equipment", "warranties", "maintenance", "audit_logs", "files"):
            records = await getattr(db, collection_name).find({}, {"_id": 0}).to_list(100000)
            archive.writestr(f"{collection_name}.json", json.dumps(records, ensure_ascii=False, default=str, indent=2))
    buffer.seek(0)
    return StreamingResponse(buffer, media_type="application/zip", headers={"Content-Disposition": "attachment; filename=assetguard-backup.zip"})


@api.get("/users")
async def list_users(user=Depends(current_user)):
    if user.get("role") != "Administrador" and "manage_users" not in user.get("permissions", []):
        raise HTTPException(403, "Ação restrita a administradores")
    return await db.users.find({}, {"_id": 0, "password_hash": 0}).sort("name", 1).to_list(1000)


@api.post("/users")
async def create_user(data: UserCreate, user=Depends(admin_user)):
    email = data.email.lower().strip()
    if await db.users.find_one({"email": email}):
        raise HTTPException(409, "Este e-mail já está cadastrado")
    if data.role not in ROLE_DEFAULTS:
        raise HTTPException(400, "Perfil inválido")
    permissions = data.permissions or ROLE_DEFAULTS[data.role]
    doc = {"id": str(uuid.uuid4()), "name": data.name, "email": email, "role": data.role, "permissions": permissions, "active": True, "password_hash": hash_password(data.password), "created_at": now_iso()}
    await db.users.insert_one(doc)
    return safe_user(doc)


@api.put("/users/{user_id}")
async def update_user(user_id: str, data: UserUpdate, user=Depends(admin_user)):
    if data.role not in ROLE_DEFAULTS:
        raise HTTPException(400, "Perfil inválido")
    permissions = data.permissions or ROLE_DEFAULTS[data.role]
    result = await db.users.update_one({"id": user_id}, {"$set": {"name": data.name, "role": data.role, "active": data.active, "permissions": permissions}})
    if not result.matched_count:
        raise HTTPException(404, "Usuário não encontrado")
    updated = await db.users.find_one({"id": user_id}, {"_id": 0, "password_hash": 0})
    return updated


@api.post("/users/{user_id}/reset-password")
async def reset_user_password(user_id: str, data: AuthInput, user=Depends(admin_user)):
    result = await db.users.update_one({"id": user_id}, {"$set": {"password_hash": hash_password(data.password)}})
    if not result.matched_count:
        raise HTTPException(404, "Usuário não encontrado")
    return {"message": "Senha redefinida com sucesso"}


@api.delete("/users/{user_id}")
async def delete_user(user_id: str, user=Depends(admin_user)):
    if user_id == user["id"]:
        raise HTTPException(400, "O administrador atual não pode remover a própria conta")
    result = await db.users.delete_one({"id": user_id})
    if not result.deleted_count:
        raise HTTPException(404, "Usuário não encontrado")
    return {"message": "Usuário removido"}


@api.get("/dashboard")
async def dashboard(user=Depends(current_user)):
    require_permission(user, "view_dashboard")
    equipment = await db.equipment.find({}, {"_id": 0}).to_list(1000)
    companies = await db.companies.find({}, {"_id": 0}).to_list(1000)
    company_names = {company["id"]: company["name"] for company in companies}
    equipment = [{**item, "company_name": company_names.get(item.get("company_id"), "")} for item in equipment]
    warranties = await db.warranties.find({}, {"_id": 0}).to_list(1000)
    warranties = [{**item, "company_name": company_names.get(item.get("company_id"), "")} for item in warranties]
    maint = await db.maintenance.find({}, {"_id": 0}).sort("entry_date", -1).to_list(1000)
    today = datetime.now(timezone.utc).date()

    def warranty_state(end):
        try:
            days = (datetime.fromisoformat(end).date() - today).days
            return "expired" if days < 0 else "soon" if days <= 30 else "ok"
        except ValueError:
            return "ok"
    status_counts = {s: sum(1 for e in equipment if e.get("status") == s) for s in ["Em uso", "Manutenção", "Disponível", "Descartado"]}
    active_cost = sum(float(m.get("cost", 0) or 0) for m in maint if m.get("entry_date", "")[:7] == today.isoformat()[:7])
    maint = [{**record, "status": maintenance_status(record)} for record in maint]
    return {"metrics": {"total": len(equipment), "under_maintenance": status_counts["Manutenção"], "monthly_cost": active_cost, "warranties_attention": sum(1 for w in warranties if warranty_state(w.get("end_date", "")) in ("expired", "soon"))}, "status_counts": status_counts, "warranties": [{**w, "state": warranty_state(w.get("end_date", ""))} for w in warranties], "recent_maintenance": maint[:6], "equipment": equipment}


async def insert_item(collection, data, user):
    doc = data.model_dump()
    doc.update({"id": str(uuid.uuid4()), "created_at": now_iso(), "created_by": user["id"]})
    await collection.insert_one(doc)
    doc.pop("_id", None)
    return doc


# ==================== EMPRESAS ====================
def clean_cnpj(value: str) -> str:
    return "".join(character for character in value if character.isdigit())


@api.get("/address/lookup/{cep}")
async def lookup_address(cep: str, user=Depends(current_user)):
    require_permission(user, "manage_companies")
    postal_code = "".join(character for character in cep if character.isdigit())
    if len(postal_code) != 8:
        raise HTTPException(400, "Informe um CEP válido com 8 dígitos")
    try:
        response = requests.get(f"https://viacep.com.br/ws/{postal_code}/json/", timeout=10)
        response.raise_for_status()
        result = response.json()
    except requests.RequestException:
        raise HTTPException(502, "Não foi possível consultar o CEP agora")
    if result.get("erro"):
        raise HTTPException(404, "CEP não encontrado")
    return {"zip_code": postal_code, "address": result.get("logradouro") or "", "city": result.get("localidade") or "", "state": result.get("uf") or ""}


@api.get("/companies/lookup/{cnpj}")
async def lookup_company(cnpj: str, user=Depends(current_user)):
    require_permission(user, "manage_companies")
    document = clean_cnpj(cnpj)
    if len(document) != 14:
        raise HTTPException(400, "Informe um CNPJ válido com 14 dígitos")
    result = None
    try:
        response = requests.get(f"https://brasilapi.com.br/api/cnpj/v1/{document}", timeout=10)
        if response.ok:
            result = response.json()
    except requests.RequestException:
        pass

    if result is None:
        try:
            response = requests.get(f"https://publica.cnpj.ws/cnpj/{document}", timeout=10)
            if response.ok:
                source = response.json()
                establishment = source.get("estabelecimento") or {}
                address = establishment.get("endereco") or {}
                city = address.get("cidade") or {}
                state = address.get("estado") or {}
                result = {
                    "razao_social": (source.get("raiz") or {}).get("razao_social") or "",
                    "nome_fantasia": establishment.get("nome_fantasia") or "",
                    "email": establishment.get("email") or "",
                    "ddd_telefone_1": establishment.get("telefone1") or "",
                    "logradouro": address.get("logradouro") or "",
                    "numero": address.get("numero") or "",
                    "complemento": address.get("complemento") or "",
                    "bairro": address.get("bairro") or "",
                    "municipio": city.get("nome") or "",
                    "uf": state.get("sigla") or "",
                    "cep": address.get("cep") or "",
                }
        except requests.RequestException:
            pass

    if result is None:
        raise HTTPException(502, "Não foi possível consultar o CNPJ agora")
    return {
        "name": result.get("razao_social") or result.get("nome_fantasia") or "",
        "trade_name": result.get("nome_fantasia") or "",
        "document": document,
        "email": result.get("email") or "",
        "phone": result.get("ddd_telefone_1") or result.get("telefone") or result.get("ddd_telefone_2") or "",
        "address": " ".join(filter(None, [result.get("logradouro"), result.get("complemento"), result.get("bairro")])),
        "number": result.get("numero") or "",
        "city": result.get("municipio") or "",
        "state": result.get("uf") or "",
        "zip_code": result.get("cep") or "",
    }


@api.get("/companies")
async def list_companies(user=Depends(current_user)):
    require_permission(user, "view_dashboard")
    return await db.companies.find({}, {"_id": 0}).sort("name", 1).to_list(1000)


@api.post("/companies")
async def create_company(data: CompanyInput, user=Depends(current_user)):
    require_permission(user, "manage_companies")
    document = clean_cnpj(data.document)
    if document and len(document) != 14:
        raise HTTPException(400, "O CNPJ deve conter 14 dígitos")
    if await db.companies.find_one({"name": data.name.strip()}):
        raise HTTPException(409, "Empresa já cadastrada")
    if document and await db.companies.find_one({"document": document}):
        raise HTTPException(409, "CNPJ já cadastrado")
    normalized = data.model_copy(update={"name": data.name.strip(), "document": document})
    company = await insert_item(db.companies, normalized, user)
    await log_audit(action="create", entity_type="company", entity_id=company["id"], actor=user, justification="Empresa cadastrada", before={}, after=company)
    return company


@api.put("/companies/{item_id}/status")
async def update_company_status(item_id: str, active: bool, user=Depends(current_user)):
    require_permission(user, "manage_companies")
    before = await db.companies.find_one({"id": item_id})
    if not before:
        raise HTTPException(404, "Empresa não encontrada")
    result = await db.companies.update_one({"id": item_id}, {"$set": {"active": active}})
    after = await db.companies.find_one({"id": item_id}, {"_id": 0})
    await log_audit(action="status_change", entity_type="company", entity_id=item_id, actor=user, justification=f"Empresa {'ativada' if active else 'desativada'}", before=before, after=after)
    return after


@api.put("/companies/{item_id}")
async def update_company(item_id: str, data: CompanyInput, user=Depends(current_user)):
    require_permission(user, "manage_companies")
    document = clean_cnpj(data.document)
    if document and len(document) != 14:
        raise HTTPException(400, "O CNPJ deve conter 14 dígitos")
    existing = await db.companies.find_one({"id": item_id})
    if not existing:
        raise HTTPException(404, "Empresa não encontrada")
    duplicate = await db.companies.find_one({"name": data.name.strip()})
    if duplicate and duplicate.get("id") != item_id:
        raise HTTPException(409, "Empresa já cadastrada")
    normalized = data.model_copy(update={"name": data.name.strip(), "document": document})
    await db.companies.update_one({"id": item_id}, {"$set": normalized.model_dump()})
    after = await db.companies.find_one({"id": item_id}, {"_id": 0})
    await log_audit(action="edit", entity_type="company", entity_id=item_id, actor=user, justification="Dados da empresa alterados", before=existing, after=after)
    return after


@api.delete("/companies/{item_id}")
async def delete_company(item_id: str, user=Depends(current_user)):
    require_permission(user, "manage_companies")
    before = await db.companies.find_one({"id": item_id})
    if not before:
        raise HTTPException(404, "Empresa não encontrada")
    if await db.equipment.find_one({"company_id": item_id}):
        raise HTTPException(409, "Remova o vínculo dos equipamentos antes de excluir a empresa")
    result = await db.companies.delete_one({"id": item_id})
    await log_audit(action="delete", entity_type="company", entity_id=item_id, actor=user, justification="Empresa removida", before=before, after={})
    return {"message": "Empresa removida"}


# ==================== EQUIPAMENTOS ====================
@api.post("/equipment")
async def create_equipment(data: EquipmentInput, user=Depends(current_user)):
    require_permission(user, "manage_equipment")
    if data.company_id and not await db.companies.find_one({"id": data.company_id}):
        raise HTTPException(400, "Empresa não encontrada")
    if await db.equipment.find_one({"patrimony_id": data.patrimony_id}):
        raise HTTPException(409, "Patrimônio já cadastrado")
    return await insert_item(db.equipment, data, user)


@api.put("/equipment/{item_id}")
async def update_equipment(item_id: str, data: EquipmentEditInput, user=Depends(current_user)):
    require_permission(user, "edit_records")
    if not data.justification.strip():
        raise HTTPException(400, "A justificativa é obrigatória")
    before = await db.equipment.find_one({"id": item_id})
    if not before:
        raise HTTPException(404, "Equipamento não encontrado")
    if data.company_id and not await db.companies.find_one({"id": data.company_id}):
        raise HTTPException(400, "Empresa não encontrada")
    update_doc = data.model_dump(exclude={"justification"})
    await db.equipment.update_one({"id": item_id}, {"$set": update_doc})
    after = await db.equipment.find_one({"id": item_id})
    await log_audit(action="edit", entity_type="equipment", entity_id=item_id, actor=user, justification=data.justification.strip(), before=before, after=after)
    return snapshot(after)


@api.delete("/equipment/{item_id}")
async def delete_equipment(item_id: str, user=Depends(current_user)):
    require_permission(user, "manage_equipment")
    result = await db.equipment.delete_one({"id": item_id})
    if not result.deleted_count:
        raise HTTPException(404, "Equipamento não encontrado")
    await db.warranties.delete_many({"equipment_id": item_id})
    await db.maintenance.delete_many({"equipment_id": item_id})
    return {"message": "Equipamento removido"}


# ==================== GARANTIAS ====================
@api.get("/warranties")
async def list_warranties(user=Depends(current_user)):
    require_permission(user, "view_dashboard")
    return await db.warranties.find({}, {"_id": 0}).sort("end_date", 1).to_list(1000)


@api.post("/warranties")
async def create_warranty(data: WarrantyInput, user=Depends(current_user)):
    require_permission(user, "manage_warranties")
    if data.company_id and not await db.companies.find_one({"id": data.company_id}):
        raise HTTPException(400, "Empresa não encontrada")
    return await insert_item(db.warranties, data, user)


@api.put("/warranties/{item_id}")
async def update_warranty(item_id: str, data: WarrantyEditInput, user=Depends(current_user)):
    require_permission(user, "edit_records")
    if not data.justification.strip():
        raise HTTPException(400, "A justificativa é obrigatória")
    before = await db.warranties.find_one({"id": item_id})
    if not before:
        raise HTTPException(404, "Garantia não encontrada")
    if data.company_id and not await db.companies.find_one({"id": data.company_id}):
        raise HTTPException(400, "Empresa não encontrada")
    update_doc = data.model_dump(exclude={"justification"})
    await db.warranties.update_one({"id": item_id}, {"$set": update_doc})
    after = await db.warranties.find_one({"id": item_id})
    await log_audit(action="edit", entity_type="warranty", entity_id=item_id, actor=user, justification=data.justification.strip(), before=before, after=after)
    return snapshot(after)


@api.delete("/warranties/{item_id}")
async def delete_warranty(item_id: str, user=Depends(current_user)):
    require_permission(user, "manage_warranties")
    result = await db.warranties.delete_one({"id": item_id})
    if not result.deleted_count:
        raise HTTPException(404, "Garantia não encontrada")
    return {"message": "Garantia removida"}


@api.post("/warranties/upload-invoice")
async def upload_invoice(file: UploadFile = File(...), user=Depends(current_user)):
    require_permission(user, "manage_warranties")
    content_type = (file.content_type or "").lower()
    if content_type not in ALLOWED_INVOICE_TYPES:
        raise HTTPException(400, "Tipo de arquivo não permitido. Envie PDF, JPG, PNG ou WEBP.")
    data = await file.read()
    if len(data) > MAX_INVOICE_BYTES:
        raise HTTPException(400, "Arquivo excede o limite de 10 MB")
    if len(data) == 0:
        raise HTTPException(400, "Arquivo vazio")
    ext = (file.filename.rsplit(".", 1)[-1] if file.filename and "." in file.filename else "bin").lower()
    file_id = str(uuid.uuid4())
    path = f"{APP_NAME}/invoices/{user['id']}/{file_id}.{ext}"
    result = put_object(path, data, content_type)
    doc = {
        "id": file_id,
        "storage_path": result["path"],
        "original_filename": file.filename or f"nota-fiscal.{ext}",
        "content_type": content_type,
        "size": result.get("size", len(data)),
        "uploaded_by": user["id"],
        "uploaded_by_email": user["email"],
        "is_deleted": False,
        "created_at": now_iso(),
    }
    await db.files.insert_one(doc)
    return {"file_id": file_id, "filename": doc["original_filename"], "content_type": content_type, "size": doc["size"], "url": f"/api/warranties/invoice/{file_id}"}


@api.get("/warranties/invoice/{file_id}")
async def download_invoice(file_id: str, authorization: str = Header(None), auth: str = Query(None)):
    # Autentica via header Authorization ou query param auth (para abrir em nova aba)
    token = None
    if authorization and authorization.startswith("Bearer "):
        token = authorization[7:]
    elif auth:
        token = auth
    if not token:
        raise HTTPException(401, "Sessão expirada")
    try:
        payload = jwt.decode(token, os.environ["JWT_SECRET"], algorithms=[JWT_ALGORITHM])
        user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password_hash": 0})
        if not user or user.get("active", True) is False:
            raise HTTPException(401, "Usuário inválido")
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Token inválido")
    require_permission(user, "view_dashboard")
    record = await db.files.find_one({"id": file_id, "is_deleted": False})
    if not record:
        raise HTTPException(404, "Arquivo não encontrado")
    data, ct = get_object(record["storage_path"])
    ct = record.get("content_type", ct)
    headers = {"Content-Disposition": f'inline; filename="{record["original_filename"]}"'}
    return Response(content=data, media_type=ct, headers=headers)


# ==================== MANUTENÇÕES ====================
@api.get("/maintenance")
async def list_maintenance(user=Depends(current_user)):
    require_permission(user, "view_dashboard")
    records = await db.maintenance.find({}, {"_id": 0}).sort("entry_date", -1).to_list(1000)
    return [{**record, "status": maintenance_status(record)} for record in records]


@api.get("/maintenance/report")
async def maintenance_report(start_date: Optional[str] = None, end_date: Optional[str] = None, location: Optional[str] = None, maintenance_type: Optional[str] = None, status: Optional[str] = None, equipment_id: Optional[str] = None, technician: Optional[str] = None, min_cost: Optional[float] = Query(None, ge=0), max_cost: Optional[float] = Query(None, ge=0), user=Depends(current_user)):
    require_permission(user, "view_reports")
    records = await db.maintenance.find({}, {"_id": 0}).sort("entry_date", -1).to_list(10000)
    available_locations = sorted({(record.get("location") or "Não informado").strip() or "Não informado" for record in records})
    available_types = sorted({record.get("maintenance_type") or "Não informado" for record in records})
    available_equipment = sorted({record.get("equipment_id") or "Não informado" for record in records})
    available_technicians = sorted({record.get("technician") or "Não informado" for record in records})
    filtered = []
    for record in records:
        entry_date = record.get("entry_date", "")
        record_location = (record.get("location") or "Não informado").strip() or "Não informado"
        if start_date and entry_date < start_date:
            continue
        if end_date and entry_date > end_date:
            continue
        if location and record_location != location:
            continue
        record_status = maintenance_status(record)
        record_type = record.get("maintenance_type") or "Não informado"
        record_equipment = record.get("equipment_id") or "Não informado"
        record_technician = record.get("technician") or "Não informado"
        record_cost = float(record.get("cost", 0) or 0)
        if maintenance_type and record_type != maintenance_type:
            continue
        if status and record_status != status:
            continue
        if equipment_id and record_equipment != equipment_id:
            continue
        if technician and record_technician != technician:
            continue
        if min_cost is not None and record_cost < min_cost:
            continue
        if max_cost is not None and record_cost > max_cost:
            continue
        filtered.append({**record, "location": record_location, "maintenance_type": record_type, "equipment_id": record_equipment, "technician": record_technician, "cost": record_cost, "status": record_status})

    completed = [record for record in filtered if record["status"] == "Manutenção Finalizada"]
    in_progress = [record for record in filtered if record["status"] != "Manutenção Finalizada"]
    total_cost = sum(float(record.get("cost", 0) or 0) for record in filtered)

    def aggregate(key):
        groups = {}
        for record in filtered:
            group = record.get(key) or "Não informado"
            current = groups.setdefault(group, {"label": group, "total": 0, "completed": 0, "in_progress": 0, "cost": 0})
            current["total"] += 1
            current[record["status"] == "Manutenção Finalizada" and "completed" or "in_progress"] += 1
            current["cost"] += float(record.get("cost", 0) or 0)
        return sorted(groups.values(), key=lambda item: (-item["total"], item["label"]))

    months = {}
    for record in filtered:
        month = record.get("entry_date", "")[:7] or "Sem data"
        current = months.setdefault(month, {"month": month, "total": 0, "completed": 0, "in_progress": 0})
        current["total"] += 1
        current[record["status"] == "Concluída" and "completed" or "in_progress"] += 1

    return {
        "filters": {"start_date": start_date or "", "end_date": end_date or "", "location": location or "", "maintenance_type": maintenance_type or "", "status": status or "", "equipment_id": equipment_id or "", "technician": technician or "", "min_cost": min_cost, "max_cost": max_cost},
        "available_locations": available_locations,
        "available_types": available_types,
        "available_equipment": available_equipment,
        "available_technicians": available_technicians,
        "metrics": {"total": len(filtered), "completed": len(completed), "in_progress": len(in_progress), "total_cost": total_cost, "average_cost": total_cost / len(filtered) if filtered else 0, "locations": len({record["location"] for record in filtered})},
        "by_location": aggregate("location"),
        "by_type": aggregate("maintenance_type"),
        "by_month": sorted(months.values(), key=lambda item: item["month"]),
        "items": filtered,
    }


@api.post("/maintenance")
async def create_maintenance(data: MaintenanceInput, user=Depends(current_user)):
    require_permission(user, "manage_maintenance")
    if data.status not in MAINTENANCE_STATUSES:
        raise HTTPException(400, "Status de manutenção inválido")
    doc = data.model_dump()
    changed_at = now_iso()
    doc.update({"id": str(uuid.uuid4()), "created_at": changed_at, "created_by": user["id"], "last_status_changed_at": changed_at, "last_status_changed_by": user["id"], "last_status_changed_by_name": user.get("name", ""), "last_status_changed_by_email": user.get("email", "")})
    await db.maintenance.insert_one(doc)
    return doc


@api.patch("/maintenance/{item_id}/status")
async def update_maintenance_status(item_id: str, data: MaintenanceStatusInput, user=Depends(current_user)):
    require_permission(user, "manage_maintenance")
    if data.status not in MAINTENANCE_STATUSES:
        raise HTTPException(400, "Status de manutenção inválido")
    before = await db.maintenance.find_one({"id": item_id})
    if not before:
        raise HTTPException(404, "Manutenção não encontrada")
    previous_status = maintenance_status(before)
    changed_at = now_iso()
    update_doc = {"status": data.status, "last_status_changed_at": changed_at, "last_status_changed_by": user["id"], "last_status_changed_by_name": user.get("name", ""), "last_status_changed_by_email": user.get("email", "")}
    if data.status == "Manutenção Finalizada" and not before.get("exit_date"):
        update_doc["exit_date"] = changed_at[:10]
    await db.maintenance.update_one({"id": item_id}, {"$set": update_doc})
    after = await db.maintenance.find_one({"id": item_id})
    await log_audit(action="status_change", entity_type="maintenance", entity_id=item_id, actor=user, justification=f"Status alterado de {previous_status} para {data.status}", before=before, after=after)
    return {**snapshot(after), "status": maintenance_status(after)}


@api.put("/maintenance/{item_id}")
async def update_maintenance(item_id: str, data: MaintenanceEditInput, user=Depends(current_user)):
    require_permission(user, "edit_records")
    if not data.justification.strip():
        raise HTTPException(400, "A justificativa é obrigatória")
    before = await db.maintenance.find_one({"id": item_id})
    if not before:
        raise HTTPException(404, "Manutenção não encontrada")
    if data.status not in MAINTENANCE_STATUSES:
        raise HTTPException(400, "Status de manutenção inválido")
    update_doc = data.model_dump(exclude={"justification"})
    update_doc["last_status_changed_at"] = now_iso()
    update_doc["last_status_changed_by"] = user["id"]
    update_doc["last_status_changed_by_name"] = user.get("name", "")
    update_doc["last_status_changed_by_email"] = user.get("email", "")
    await db.maintenance.update_one({"id": item_id}, {"$set": update_doc})
    after = await db.maintenance.find_one({"id": item_id})
    await log_audit(action="edit", entity_type="maintenance", entity_id=item_id, actor=user, justification=data.justification.strip(), before=before, after=after)
    return snapshot(after)


@api.delete("/maintenance/{item_id}")
async def delete_maintenance(item_id: str, user=Depends(current_user)):
    require_permission(user, "manage_maintenance")
    result = await db.maintenance.delete_one({"id": item_id})
    if not result.deleted_count:
        raise HTTPException(404, "Manutenção não encontrada")
    return {"message": "Manutenção removida"}


# ==================== AUDITORIA ====================
@api.get("/audit-logs")
async def audit_logs(user=Depends(admin_user), entity_type: Optional[str] = None, actor_id: Optional[str] = None, start_date: Optional[str] = None, end_date: Optional[str] = None, page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100)):
    query = {}
    if entity_type and entity_type in AUDIT_ENTITIES:
        query["entity_type"] = entity_type
    if actor_id:
        query["actor_id"] = actor_id
    if start_date or end_date:
        query["created_at"] = {}
        if start_date:
            query["created_at"]["$gte"] = start_date
        if end_date:
            # Inclui o dia final até 23:59:59
            query["created_at"]["$lte"] = end_date + "T23:59:59.999999+00:00" if len(end_date) == 10 else end_date
    total = await db.audit_logs.count_documents(query)
    skip = (page - 1) * page_size
    items = await db.audit_logs.find(query, {"_id": 0}).sort("created_at", -1).skip(skip).limit(page_size).to_list(page_size)
    return {"items": items, "total": total, "page": page, "page_size": page_size, "pages": max(1, (total + page_size - 1) // page_size)}


# ==================== IMPORT CSV ====================
@api.post("/equipment/import")
async def import_csv(file: UploadFile = File(...), user=Depends(current_user)):
    require_permission(user, "import_csv")
    text = (await file.read()).decode("utf-8-sig")
    rows = csv.DictReader(io.StringIO(text))
    created = 0
    for row in rows:
        mapped = EquipmentInput(
            patrimony_id=row.get("patrimony_id") or row.get("patrimonio") or "",
            type=row.get("type") or row.get("tipo") or "Notebook",
            brand_model=row.get("brand_model") or row.get("marca_modelo") or "",
            serial_number=row.get("serial_number") or row.get("numero_serie") or "",
            purchase_date=row.get("purchase_date") or row.get("data_compra") or now_iso()[:10],
            status=row.get("status") or "Disponível",
        )
        if mapped.patrimony_id and not await db.equipment.find_one({"patrimony_id": mapped.patrimony_id}):
            await insert_item(db.equipment, mapped, user)
            created += 1
    return {"created": created}


app.include_router(api)
cors_origins = [origin.strip() for origin in os.environ.get("CORS_ORIGINS", "").split(",") if origin.strip() and origin.strip() != "*"]
for origin in (os.environ.get("FRONTEND_URL", "").strip(), "http://localhost:3000", "http://127.0.0.1:3000"):
    if origin and origin not in cors_origins:
        cors_origins.append(origin)
app.add_middleware(CORSMiddleware, allow_credentials=True, allow_origins=cors_origins, allow_methods=["*"], allow_headers=["*"])


@app.on_event("startup")
async def startup():
    await db.init()
    await db.users.create_index("email", unique=True)
    await db.audit_logs.create_index([("created_at", -1)])
    await db.audit_logs.create_index("entity_type")
    await db.audit_logs.create_index("actor_id")
    await db.files.create_index("id", unique=True)
    init_storage()
    admin_email = os.environ["ADMIN_EMAIL"].lower().strip()
    admin = await db.users.find_one({"email": admin_email})
    if not admin:
        admin = await db.users.find_one({"role": "Administrador"})
        if admin:
            await db.users.update_one({"id": admin["id"]}, {"$set": {"email": admin_email}})
    if not admin:
        await db.users.insert_one({"id": str(uuid.uuid4()), "email": admin_email, "name": "Administrador", "role": "Administrador", "permissions": PERMISSIONS, "active": True, "password_hash": hash_password(os.environ["ADMIN_PASSWORD"]), "created_at": now_iso()})
    else:
        updates = {"role": "Administrador", "permissions": PERMISSIONS, "active": True}
        if verify_password("admin123", admin.get("password_hash", "")):
            updates["password_hash"] = hash_password(os.environ["ADMIN_PASSWORD"])
        await db.users.update_one({"id": admin["id"]}, {"$set": updates})


@app.on_event("shutdown")
async def shutdown():
    await db.close()
