"""FastAPI application: JSON API under /api, built frontend everywhere else."""

import hmac
import time
from datetime import date, datetime
import sys
from pathlib import Path

from fastapi import Body, Depends, FastAPI, Header, HTTPException, Query, Response
from fastapi.staticfiles import StaticFiles
from starlette.middleware.gzip import GZipMiddleware
from pydantic import Base64Bytes, BaseModel
from shapely import force_2d
from shapely.geometry import shape
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import db, export, shapefiles, telemetry
from .calculate import MODES, Track
from .overlaps import find_overlaps
from .spatial import AT_SEA, tag_points, visits
from .config import load_config, user_data_dir

# A packaged build unpacks its files into sys._MEIPASS.
ROOT = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parents[2]))
FRONTEND_DIST = ROOT / "frontend" / "dist"


class Settings(BaseModel):
    exclude_spikes: bool


class Unlock(BaseModel):
    passphrase: str


class Upload(BaseModel):
    name: str
    data: Base64Bytes


class ShapefileUpload(BaseModel):
    files: list[Upload]


class LocationBody(BaseModel):
    name: str
    loc_type: str
    name_cal: str
    geometry: dict  # GeoJSON Polygon or MultiPolygon, WGS 84


def to_location(body: LocationBody) -> shapefiles.Location:
    values = [value.strip() for value in (body.name, body.loc_type, body.name_cal)]
    if not all(values):
        raise HTTPException(422, "Name, LocType and Name_Cal are all required.")
    try:
        geometry = force_2d(shape(body.geometry))
        problem = shapefiles.geometry_problem(geometry)
    except Exception:  # shapely raises many types for malformed GeoJSON
        problem = "not a polygon"
    if problem:
        raise HTTPException(422, f"Shape rejected: {problem}.")
    return shapefiles.Location(*values, geometry)


class Calculation(BaseModel):
    mode: str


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

    # One local user: unlocked until the application is restarted.
    app.state.unlocked = False

    def require_admin() -> None:
        if not app.state.unlocked:
            raise HTTPException(403, "Admin is locked.")

    @app.get("/api/admin")
    def admin_state() -> dict:
        return {"unlocked": app.state.unlocked}

    @app.post("/api/admin/unlock")
    def unlock(body: Unlock) -> dict:
        if not hmac.compare_digest(body.passphrase.encode(), str(config.admin_passphrase).encode()):
            raise HTTPException(403, "Wrong passphrase.")
        app.state.unlocked = True
        return {"unlocked": True}

    @app.get("/api/locations")
    def locations() -> list[dict]:
        return db.list_locations(db_path)

    def store(body: LocationBody, location_id: int | None) -> dict:
        try:
            saved = db.save_location(db_path, to_location(body), location_id)
        except db.NameCalTaken as error:
            raise HTTPException(409, str(error)) from error
        if saved is None:
            raise HTTPException(404, "This location no longer exists.")
        return {"id": saved}

    @app.post("/api/locations", status_code=201, dependencies=[Depends(require_admin)])
    def create_location(body: LocationBody) -> dict:
        return store(body, None)

    @app.put("/api/locations/{location_id}", dependencies=[Depends(require_admin)])
    def update_location(location_id: int, body: LocationBody) -> dict:
        return store(body, location_id)

    @app.delete("/api/locations/{location_id}", status_code=204, dependencies=[Depends(require_admin)])
    def delete_location(location_id: int) -> None:
        if not db.delete_location(db_path, location_id):
            raise HTTPException(404, "This location no longer exists.")

    def download(content: bytes, media_type: str, filename: str) -> Response:
        return Response(content, media_type=media_type, headers={"content-disposition": f'attachment; filename="{filename}"'})

    @app.get("/api/export/locations.csv")
    def export_locations_csv() -> Response:
        return download(export.locations_csv(db.list_locations(db_path)), "text/csv; charset=utf-8", "locations.csv")

    @app.get("/api/export/locations.geojson")
    def export_locations_geojson() -> Response:
        return download(export.locations_geojson(db.list_locations(db_path)), "application/geo+json", "locations.geojson")

    @app.get("/api/overlaps")
    def overlaps() -> list[dict]:
        return find_overlaps(db.list_locations(db_path))

    @app.post("/api/locations/shapefile", dependencies=[Depends(require_admin)])
    def import_shapefile(body: ShapefileUpload) -> dict:
        try:
            rows, rejected, warnings = shapefiles.read({f.name: f.data for f in body.files})
        except shapefiles.ShapefileError as error:
            raise HTTPException(422, str(error)) from error
        added, duplicates = db.add_locations(db_path, rows)
        rejected = sorted(rejected + duplicates, key=lambda r: r["row"])
        return {"imported": added, "rejected": rejected, "warnings": warnings}

    @app.get("/api/datasets")
    def datasets() -> list[dict]:
        return db.list_datasets(db_path)

    @app.get("/api/datasets/{dataset_id}/spatial")
    def spatial(dataset_id: int) -> dict:
        columns = db.track(db_path, dataset_id)
        if columns is None:
            raise HTTPException(404, "This data no longer exists.")
        ts, lats, lons = columns
        locations = db.list_locations(db_path)
        tags = tag_points(lats, lons, [l["geometry"] for l in locations])
        return {
            "points": len(ts),
            "inside": int((tags != AT_SEA).sum()),
            "visits": [
                {
                    "name_cal": locations[v.location]["name_cal"],
                    "loc_type": locations[v.location]["loc_type"],
                    "points": v.last - v.first + 1,
                    "start_ts": ts[v.first],
                    "end_ts": ts[v.last],
                }
                for v in visits(tags)
            ],
        }

    def with_thresholds(results: dict | None) -> dict | None:
        if results is None:
            return None
        return {**results, "warn_pct": config.deviation_warn_pct, "alert_pct": config.deviation_alert_pct}

    @app.post("/api/calculate")
    def calculate(body: Calculation) -> dict:
        """Calculate every imported dataset; map filters play no part."""
        if body.mode not in MODES:
            raise HTTPException(422, f"Unknown mode {body.mode!r}.")
        revision = db.revision(db_path)  # read first: a change during the run leaves the result stale
        locations = db.list_locations(db_path)
        if find_overlaps(locations):
            raise HTTPException(409, "Locations overlap. Fix their shapes in Admin first.")
        tracks = [
            Track(d["id"], d["vessel"], d["month"], *db.track(db_path, d["id"]))
            for d in db.list_datasets(db_path)
        ]
        routes, warnings = MODES[body.mode](tracks, locations)
        db.save_results(db_path, {
            "mode": body.mode, "calculated_at": int(time.time()), "revision": revision,
            "routes": routes, "warnings": warnings,
        })
        return with_thresholds(db.load_results(db_path))

    @app.get("/api/results")
    def results() -> dict | None:
        return with_thresholds(db.load_results(db_path))

    @app.get("/api/results/line")
    def result_line(unique_fk: str, zoom: int = db.MAX_DETAIL_ZOOM) -> dict:
        """The positions of one calculated route, for the map."""
        found = db.load_results(db_path)
        route = next((r for r in found["routes"] if r["unique_fk"] == unique_fk), None) if found else None
        if route is None:
            raise HTTPException(404, "This route is not in the last calculation.")
        return db.route_line(db_path, route, zoom)

    @app.get("/api/playback")
    def playback(day: date, vessel: list[str] = Query([])) -> list[dict]:
        """One UTC+7 day of positions for the chosen vessels."""
        start = int(datetime(day.year, day.month, day.day, tzinfo=telemetry.LOCAL).timestamp())
        vessels = db.playback(db_path, vessel, start, start + 86400)
        locations = db.list_locations(db_path)
        shapes = [l["geometry"] for l in locations]
        for entry in vessels:
            # Each position gains the name of the location it is in, or None at sea.
            tags = tag_points([p[1] for p in entry["points"]], [p[2] for p in entry["points"]], shapes)
            entry["points"] = [(*p, None if t == AT_SEA else locations[t]["name"]) for p, t in zip(entry["points"], tags)]
        return vessels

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
