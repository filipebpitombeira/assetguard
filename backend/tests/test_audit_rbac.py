"""Tests for edit_records permission, audit logs, and RBAC introduced in iteration 5."""
import os
import uuid
import requests

BASE_URL = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
ADMIN = {"email": os.environ.get("ADMIN_EMAIL", "admin@example.com"), "password": os.environ.get("ADMIN_PASSWORD", "")}


def _login(email, password):
    r = requests.post(f"{BASE_URL}/api/auth/login", json={"email": email, "password": password}, timeout=15)
    assert r.status_code == 200, r.text
    return r.json()


def _headers(tok):
    return {"Authorization": f"Bearer {tok}"}


def test_full_audit_rbac_flow():
    admin = _login(**ADMIN)
    assert "edit_records" in admin["permissions"]
    a_h = _headers(admin["token"])

    # --- Seed equipment ---
    suffix = uuid.uuid4().hex[:8]
    eq_payload = {"patrimony_id": f"TEST_eq_{suffix}", "type": "Notebook",
                  "brand_model": "Dell XPS", "serial_number": f"SN-{suffix}",
                  "purchase_date": "2026-01-01", "status": "Disponível"}
    r = requests.post(f"{BASE_URL}/api/equipment", json=eq_payload, headers=a_h, timeout=15)
    assert r.status_code == 200, r.text
    eq_id = r.json()["id"]

    # --- Justification empty -> 422 (pydantic) ---
    bad = {**eq_payload, "status": "Em uso", "justification": ""}
    r = requests.put(f"{BASE_URL}/api/equipment/{eq_id}", json=bad, headers=a_h, timeout=15)
    assert r.status_code in (400, 422), r.text

    # --- Whitespace-only justification -> 400 ---
    ws = {**eq_payload, "status": "Em uso", "justification": "   "}
    r = requests.put(f"{BASE_URL}/api/equipment/{eq_id}", json=ws, headers=a_h, timeout=15)
    assert r.status_code == 400, r.text

    # --- Valid edit ---
    good = {**eq_payload, "status": "Em uso", "justification": "Movido para uso"}
    r = requests.put(f"{BASE_URL}/api/equipment/{eq_id}", json=good, headers=a_h, timeout=15)
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "Em uso"

    # --- Warranty seed + edit ---
    w_payload = {"equipment_id": eq_id, "warranty_type": "Fabricante",
                 "start_date": "2026-01-01", "end_date": "2027-01-01",
                 "supplier_contact": "Dell", "invoice_url": ""}
    r = requests.post(f"{BASE_URL}/api/warranties", json=w_payload, headers=a_h, timeout=15)
    assert r.status_code == 200, r.text
    w_id = r.json()["id"]
    r = requests.put(f"{BASE_URL}/api/warranties/{w_id}",
                     json={**w_payload, "supplier_contact": "Dell BR", "justification": "Atualização de contato"},
                     headers=a_h, timeout=15)
    assert r.status_code == 200, r.text

    # --- Maintenance seed + edit ---
    m_payload = {"equipment_id": eq_id, "maintenance_type": "Preventiva",
                 "description": "Limpeza", "entry_date": "2026-01-05",
                 "exit_date": "", "cost": 100, "technician": "João", "location": "São Paulo"}
    r = requests.post(f"{BASE_URL}/api/maintenance", json=m_payload, headers=a_h, timeout=15)
    assert r.status_code == 200, r.text
    m_id = r.json()["id"]
    r = requests.put(f"{BASE_URL}/api/maintenance/{m_id}",
                     json={**m_payload, "cost": 150, "justification": "Corrigir custo"},
                     headers=a_h, timeout=15)
    assert r.status_code == 200, r.text

    # --- Audit logs list (admin) ---
    r = requests.get(f"{BASE_URL}/api/audit-logs", headers=a_h, timeout=15)
    assert r.status_code == 200, r.text
    data = r.json()
    for k in ("items", "total", "page", "pages", "page_size"):
        assert k in data
    assert data["page_size"] == 20
    entity_types = {i["entity_type"] for i in data["items"]}
    assert {"equipment", "warranty", "maintenance"}.issubset(entity_types)

    # sensitive keys absent
    for it in data["items"]:
        for section in ("before", "after"):
            for bad_k in ("password_hash", "password", "token", "_id"):
                assert bad_k not in it.get(section, {})

    # find our equipment log
    eq_logs = [i for i in data["items"] if i["entity_type"] == "equipment" and i["entity_id"] == eq_id]
    assert eq_logs, "Equipment audit log not found"
    log = eq_logs[0]
    assert log["justification"] == "Movido para uso"
    assert log["before"]["status"] == "Disponível"
    assert log["after"]["status"] == "Em uso"

    # --- Filters ---
    r = requests.get(f"{BASE_URL}/api/audit-logs", params={"entity_type": "warranty"}, headers=a_h, timeout=15)
    assert r.status_code == 200
    assert all(i["entity_type"] == "warranty" for i in r.json()["items"])

    r = requests.get(f"{BASE_URL}/api/audit-logs",
                     params={"actor_id": admin["id"], "page": 1, "page_size": 5},
                     headers=a_h, timeout=15)
    assert r.status_code == 200
    body = r.json()
    assert body["page_size"] == 5 and body["page"] == 1
    assert all(i["actor_id"] == admin["id"] for i in body["items"])

    r = requests.get(f"{BASE_URL}/api/audit-logs",
                     params={"start_date": "2026-01-01", "end_date": "2030-12-31"},
                     headers=a_h, timeout=15)
    assert r.status_code == 200

    # ================= RBAC =================
    # Create Consulta user
    consulta_email = f"TEST_consulta_{suffix}@example.com"
    consulta_pw = "consulta123"
    r = requests.post(f"{BASE_URL}/api/users",
                      json={"name": "Test Consulta", "email": consulta_email,
                            "password": consulta_pw, "role": "Consulta"},
                      headers=a_h, timeout=15)
    assert r.status_code == 200, r.text
    consulta_id = r.json()["id"]

    consulta = _login(consulta_email, consulta_pw)
    c_h = _headers(consulta["token"])
    assert "edit_records" not in consulta["permissions"]

    # Consulta cannot edit
    r = requests.put(f"{BASE_URL}/api/equipment/{eq_id}",
                     json={**eq_payload, "status": "Disponível", "justification": "x"},
                     headers=c_h, timeout=15)
    assert r.status_code == 403
    assert "permissão" in r.text.lower()

    # Consulta cannot list audit logs
    r = requests.get(f"{BASE_URL}/api/audit-logs", headers=c_h, timeout=15)
    assert r.status_code == 403
    assert "administradores" in r.text.lower()

    # Create Gestor
    gestor_email = f"TEST_gestor_{suffix}@example.com"
    gestor_pw = "gestor123"
    r = requests.post(f"{BASE_URL}/api/users",
                      json={"name": "Test Gestor", "email": gestor_email,
                            "password": gestor_pw, "role": "Gestor"},
                      headers=a_h, timeout=15)
    assert r.status_code == 200, r.text
    gestor_id = r.json()["id"]
    gestor = _login(gestor_email, gestor_pw)
    g_h = _headers(gestor["token"])
    assert "edit_records" in gestor["permissions"]

    # Gestor can edit
    r = requests.put(f"{BASE_URL}/api/equipment/{eq_id}",
                     json={**eq_payload, "status": "Manutenção", "justification": "Gestor edit"},
                     headers=g_h, timeout=15)
    assert r.status_code == 200, r.text

    # Gestor cannot list audit logs
    r = requests.get(f"{BASE_URL}/api/audit-logs", headers=g_h, timeout=15)
    assert r.status_code == 403

    # Verify audit log for Gestor exists
    r = requests.get(f"{BASE_URL}/api/audit-logs",
                     params={"actor_id": gestor_id}, headers=a_h, timeout=15)
    assert r.status_code == 200
    assert any(i["justification"] == "Gestor edit" for i in r.json()["items"])

    # ================= Cleanup =================
    for uid in (consulta_id, gestor_id):
        requests.delete(f"{BASE_URL}/api/users/{uid}", headers=a_h, timeout=15)
    requests.delete(f"{BASE_URL}/api/equipment/{eq_id}", headers=a_h, timeout=15)
