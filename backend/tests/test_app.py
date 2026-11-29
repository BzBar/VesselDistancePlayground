import json

import pytest
from fastapi.testclient import TestClient

from app import db
from app.config import Config, load_config, user_data_dir
from app.main import create_app


def client_for(tmp_path, static_dir=None):
    app = create_app(tmp_path / "data", static_dir or tmp_path / "no-frontend")
    return TestClient(app, base_url="http://127.0.0.1")


def test_health_reports_database_schema(tmp_path):
    response = client_for(tmp_path).get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "schema_version": len(db.MIGRATIONS)}
    assert (tmp_path / "data" / "app.db").is_file()


def test_init_db_is_safe_to_run_again(tmp_path):
    path = tmp_path / "app.db"
    db.init_db(path)
    db.init_db(path)

    assert db.schema_version(path) == len(db.MIGRATIONS)


def test_foreign_host_header_is_rejected(tmp_path):
    response = client_for(tmp_path).get("/api/health", headers={"host": "evil.example"})

    assert response.status_code == 400


def test_json_body_without_content_type_cannot_unlock_admin(tmp_path):
    # A web page can send this cross-origin without a CORS preflight.
    client = client_for(tmp_path)

    response = client.post("/api/admin/unlock", content=json.dumps({"passphrase": "changeme"}))

    assert "content-type" not in response.request.headers
    assert response.status_code == 422
    assert client.get("/api/admin").json() == {"unlocked": False}


def test_serves_built_frontend(tmp_path):
    dist = tmp_path / "dist"
    dist.mkdir()
    (dist / "index.html").write_text("<title>built</title>", encoding="utf-8")
    client = client_for(tmp_path, dist)

    assert "built" in client.get("/").text
    assert client.get("/api/health").json()["status"] == "ok"


def test_first_run_writes_default_config(tmp_path):
    config = load_config(tmp_path)

    assert config == Config()
    saved = json.loads((tmp_path / "config.json").read_text(encoding="utf-8"))
    assert saved["admin_passphrase"] == "changeme"


def test_edited_config_is_kept_and_missing_keys_use_defaults(tmp_path):
    path = tmp_path / "config.json"
    path.write_text('﻿{"admin_passphrase": "ship", "unknown": 1}', encoding="utf-8")

    config = load_config(tmp_path)

    assert config.admin_passphrase == "ship"
    assert config.deviation_warn_pct == 10.0
    assert "unknown" in path.read_text(encoding="utf-8")


@pytest.mark.parametrize("content", ["{not json", "[1, 2]"])
def test_broken_config_names_the_file(tmp_path, content):
    (tmp_path / "config.json").write_text(content, encoding="utf-8")

    with pytest.raises(ValueError, match="config.json"):
        load_config(tmp_path)


def test_data_dir_override(tmp_path, monkeypatch):
    monkeypatch.setenv("VDP_DATA_DIR", str(tmp_path))

    assert user_data_dir() == tmp_path
