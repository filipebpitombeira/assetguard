import os
import io
import requests
import uuid

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
ADMIN_EMAIL = os.environ.get("ADMIN_EMAIL", "admin@example.com")
CREDS = {"email": ADMIN_EMAIL, "password": os.environ.get("ADMIN_PASSWORD", "")}


def test_auth_dashboard_and_equipment_crud():
    session = requests.Session()
    login = session.post(f"{BASE_URL}/api/auth/login", json=CREDS, timeout=15)
    assert login.status_code == 200, login.text
    payload = login.json()
    assert payload["email"] == CREDS["email"] and payload["role"] == "Administrador"
    assert payload.get("token")
    me = session.get(f"{BASE_URL}/api/auth/me", timeout=15)
    assert me.status_code == 200 and me.json()["email"] == CREDS["email"]
    dashboard = session.get(f"{BASE_URL}/api/dashboard", timeout=15)
    assert dashboard.status_code == 200
    assert isinstance(dashboard.json()["equipment"], list)
    item = {"patrimony_id": "TEST_review_001", "type": "Notebook", "brand_model": "Test Model", "serial_number": "TEST-SERIAL-001", "purchase_date": "2026-01-01", "status": "Disponível"}
    created = session.post(f"{BASE_URL}/api/equipment", json=item, timeout=15)
    assert created.status_code == 200, created.text
    assert created.json()["patrimony_id"] == item["patrimony_id"]
    item_id = created.json()["id"]
    deleted = session.delete(f"{BASE_URL}/api/equipment/{item_id}", timeout=15)
    assert deleted.status_code == 200


def test_invalid_login_and_csv_import():
    bad = requests.post(f"{BASE_URL}/api/auth/login", json={"email": ADMIN_EMAIL, "password": "wrong"}, timeout=15)
    assert bad.status_code == 401 and "senha" in bad.text.lower()
    session = requests.Session()
    login = session.post(f"{BASE_URL}/api/auth/login", json=CREDS, timeout=15)
    assert login.status_code == 200
    csv_data = f"patrimony_id,type,brand_model,serial_number,purchase_date,status\nTEST_csv_{uuid.uuid4().hex[:8]},Notebook,CSV Model,CSV-SERIAL,2026-01-01,Disponível\n"
    imported = session.post(f"{BASE_URL}/api/equipment/import", files={"file": ("items.csv", io.BytesIO(csv_data.encode()), "text/csv")}, timeout=15)
    assert imported.status_code == 200 and imported.json()["created"] >= 1