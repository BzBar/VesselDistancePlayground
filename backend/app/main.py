"""FastAPI application: JSON API under /api, built frontend everywhere else."""

from pathlib import Path

from fastapi import Body, FastAPI, Header, HTTPException
from fastapi.staticfiles import StaticFiles
from starlette.middleware.gzip import GZipMiddleware
from pydantic import BaseModel
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import db, telemetry
from .config import load_config, user_data_dir

FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"


class Settings(BaseModel):
    exclude_spikes: bool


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
    app.add_middleware(GZipMiddleware, minimum_size=10_000, compresslevel=1)

    @app.get("/api/health")
    def health() -> dict:
        return {"status": "ok", "schema_version": db.schema_version(db_path)}

    @app.post("/api/telemetry", status_code=201)
    def import_telemetry(
        data: bytes = Body(media_type="application/octet-stream"),
        overwrite: bool = False,
        content_type: str = Header(""),
    ) -> dict:
        # This type forces a CORS preflight, so another web page cannot upload here.
        if content_type != "application/octet-stream":
            raise HTTPException(415, "Send the file as application/octet-stream.")
        try:
            parsed = telemetry.parse(data)
            dataset_id = db.save_dataset(db_path, parsed, overwrite)
        except telemetry.TelemetryError as error:
            raise HTTPException(422, str(error)) from error
        except db.DatasetExists as error:
            raise HTTPException(409, {"vessel": error.vessel, "month": error.month}) from error
        return db.list_datasets(db_path, dataset_id)[0]

    @app.get("/api/settings")
    def settings() -> Settings:
        return Settings(**db.get_settings(db_path))

    @app.put("/api/settings")
    def update_settings(new: Settings) -> Settings:
        db.set_exclude_spikes(db_path, new.exclude_spikes)
        return new

    @app.get("/api/datasets")
    def datasets() -> list[dict]:
        return db.list_datasets(db_path)

    @app.get("/api/routes")
    def routes(
        zoom: int = db.MAX_DETAIL_ZOOM,
        south: float | None = None,
        west: float | None = None,
        north: float | None = None,
        east: float | None = None,
    ) -> list[dict]:
        bbox = (south, west, north, east)
        return db.routes(db_path, zoom, None if None in bbox else bbox)

    if static_dir.is_dir():
        app.mount("/", StaticFiles(directory=static_dir, html=True), name="frontend")
    return app
