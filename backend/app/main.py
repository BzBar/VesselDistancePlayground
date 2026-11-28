"""FastAPI application: JSON API under /api, built frontend everywhere else."""

from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import db
from .config import load_config, user_data_dir

FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"


def create_app(data_dir: Path | None = None, static_dir: Path = FRONTEND_DIST) -> FastAPI:
    data_dir = data_dir or user_data_dir()
    config = load_config(data_dir)
    db_path = data_dir / "app.db"
    db.init_db(db_path)

    app = FastAPI(title="Vessel Distance Playground", docs_url=None, redoc_url=None)
    app.state.config = config
    app.state.db_path = db_path
    # Reject other Host headers so a web page cannot reach this server by DNS rebinding.
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])

    @app.get("/api/health")
    def health() -> dict:
        return {"status": "ok", "schema_version": db.schema_version(db_path)}

    if static_dir.is_dir():
        app.mount("/", StaticFiles(directory=static_dir, html=True), name="frontend")
    return app
