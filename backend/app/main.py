"""FastAPI application: JSON API under /api, built frontend everywhere else."""

import hmac
import threading
import time
from datetime import date, datetime
import sys
from pathlib import Path
from typing import Literal

import numpy as np
from fastapi import Body, Depends, FastAPI, Header, HTTPException, Query, Response
from fastapi.staticfiles import StaticFiles
from starlette.middleware.gzip import GZipMiddleware
from pydantic import Base64Bytes, BaseModel, Field, TypeAdapter, ValidationError, model_validator
from shapely import force_2d
from shapely.geometry import mapping, shape
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import db, export, shapefiles, telemetry
from .calculate import MODES, Track, data_days, month_routes
from .overlaps import find_overlaps, resolve_overlaps
from .spatial import AT_SEA, is_buoy, tag_points, tag_stays, visits
from .config import load_config, user_data_dir

# A packaged build unpacks its files into sys._MEIPASS.
ROOT = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parents[2]))
FRONTEND_DIST = ROOT / "frontend" / "dist"


class HaloRange(BaseModel):
    # The colour ends up in canvas styles, so only a hex colour is accepted.
    min: float = Field(ge=0, le=1000)
    max: float = Field(ge=0, le=1000)
    color: str = Field(pattern=r"^#[0-9a-fA-F]{6}$")

    @model_validator(mode="after")
    def ordered(self) -> "HaloRange":
        if self.min >= self.max:
            raise ValueError("min must be below max")
        return self


class Halo(BaseModel):
    enabled: bool
    ranges: list[HaloRange] = Field(max_length=10)


class Settings(BaseModel):
    exclude_spikes: bool
    halo: Halo | None  # None: never set, the frontend uses its defaults


class SettingsUpdate(BaseModel):
    exclude_spikes: bool | None = None  # None: leave as it is
    halo: Halo | None = None


class Unlock(BaseModel):
    passphrase: str


class Upload(BaseModel):
    name: str
    data: Base64Bytes


class ShapefileUpload(BaseModel):
    files: list[Upload]
    mapping: dict[str, str] | None = None  # attribute to field name


MAPPING = TypeAdapter(dict[str, str])
NAMES = TypeAdapter(list[str])


def telemetry_upload(
    data: bytes = Body(media_type="application/octet-stream"),
    mapping: str | None = None,  # JSON object: field to column name
    date_format: str = "auto",
    pattern: str = "",
    content_type: str = Header(""),
) -> tuple:
    """The raw file and how to read it, shared by preview and import."""
    # This type forces a CORS preflight, so another web page cannot upload here.
    if content_type != "application/octet-stream":
        raise HTTPException(415, "Send the file as application/octet-stream.")
    try:
        columns = None if mapping is None else MAPPING.validate_json(mapping)
    except ValidationError as error:
        raise HTTPException(422, "The column mapping is not valid.") from error
    return data, columns, date_format, pattern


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


class DatasetIds(BaseModel):
    ids: list[int] = Field(min_length=1, max_length=900)


class Disabled(BaseModel):
    disabled: bool


class Resolution(BaseModel):
    revision: int  # of the preview being applied


class Symbol(BaseModel):
    # These end up inside SVG and HTML strings on the map, so nothing free-form but the name.
    vessel: str = Field(min_length=1)
    color: str | None = Field(pattern=r"^#[0-9a-fA-F]{6}$")  # None: the palette colour
    shape: Literal["ship", "arrow", "triangle", "circle", "diamond"]
    size: int = Field(ge=16, le=48)  # pixels
    style: Literal["filled", "outline"]


CLOCK = r"^([01][0-9]|2[0-3]):[0-5][0-9]$"


class Calculation(BaseModel):
    mode: str
    # Custom mode only: the dates (default all data) and the daily window.
    from_date: date | None = None
    to_date: date | None = None
    start_time: str | None = Field(None, pattern=CLOCK)
    end_time: str | None = Field(None, pattern=CLOCK)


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

    @app.post("/api/telemetry/preview")
    def preview_telemetry(upload: tuple = Depends(telemetry_upload)) -> dict:
        try:
            return telemetry.preview(*upload)
        except telemetry.TelemetryError as error:
            raise HTTPException(422, str(error)) from error

    @app.post("/api/telemetry", status_code=201)
    def import_telemetry(
        upload: tuple = Depends(telemetry_upload),
        overwrite: bool = False,
        extra: str | None = None,  # JSON array of optional column names
    ) -> dict:
        try:
            names = None if extra is None else NAMES.validate_json(extra)
        except ValidationError as error:
            raise HTTPException(422, "The list of extra columns is not valid.") from error
        try:
            parsed = telemetry.parse(*upload, names)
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
    def update_settings(new: SettingsUpdate) -> Settings:
        if new.exclude_spikes is not None:
            db.set_exclude_spikes(db_path, new.exclude_spikes)
        if new.halo is not None:
            db.set_halo(db_path, new.halo.model_dump_json())
        return Settings(**db.get_settings(db_path))

    @app.get("/api/vessel-symbols")
    def vessel_symbols() -> list[Symbol]:
        return db.list_symbols(db_path)

    @app.put("/api/vessel-symbols", status_code=204)
    def save_vessel_symbol(body: Symbol) -> None:
        db.save_symbol(db_path, body.model_dump())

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

    def active_locations() -> list[dict]:
        """What tagging and overlap checks see: disabled locations do not exist for them."""
        return [l for l in db.list_locations(db_path) if not l["disabled"]]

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

    @app.put("/api/locations/{location_id}/disabled", status_code=204, dependencies=[Depends(require_admin)])
    def disable_location(location_id: int, body: Disabled) -> None:
        if not db.set_location_disabled(db_path, location_id, body.disabled):
            raise HTTPException(404, "This location no longer exists.")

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
        return find_overlaps(active_locations())

    @app.get("/api/overlaps/resolution", dependencies=[Depends(require_admin)])
    def preview_resolution() -> dict:
        revision = db.revision(db_path)  # read first: a later change makes Apply refuse
        pairs, changes = resolve_overlaps(active_locations())
        return {
            "revision": revision, "pairs": pairs,
            "changes": [{"id": i, "geometry": mapping(g)} for i, g in changes.items()],
        }

    @app.post("/api/overlaps/resolution", status_code=204, dependencies=[Depends(require_admin)])
    def apply_resolution(body: Resolution) -> None:
        # Recomputed here, so the client never supplies the shapes. save_shapes checks the revision.
        locations = {l["id"]: l for l in active_locations()}
        _, changes = resolve_overlaps(list(locations.values()))
        updated = [
            (i, shapefiles.Location(locations[i]["name"], locations[i]["loc_type"], locations[i]["name_cal"], g))
            for i, g in changes.items()
        ]
        if not db.save_shapes(db_path, updated, body.revision):
            raise HTTPException(409, "Locations changed since the preview. Run Auto Resolve again.")

    @app.post("/api/locations/shapefile/preview", dependencies=[Depends(require_admin)])
    def preview_shapefile(body: ShapefileUpload) -> dict:
        try:
            return shapefiles.preview({f.name: f.data for f in body.files})
        except shapefiles.ShapefileError as error:
            raise HTTPException(422, str(error)) from error

    @app.post("/api/locations/shapefile", dependencies=[Depends(require_admin)])
    def import_shapefile(body: ShapefileUpload) -> dict:
        try:
            rows, rejected, warnings = shapefiles.read({f.name: f.data for f in body.files}, body.mapping)
        except shapefiles.ShapefileError as error:
            raise HTTPException(422, str(error)) from error
        added, duplicates = db.add_locations(db_path, rows)
        rejected = sorted(rejected + duplicates, key=lambda r: r["row"])
        return {"imported": added, "rejected": rejected, "warnings": warnings}

    @app.get("/api/datasets")
    def datasets() -> list[dict]:
        return db.list_datasets(db_path)

    @app.post("/api/datasets/delete", dependencies=[Depends(require_admin)])
    def delete_datasets(body: DatasetIds) -> dict:
        return {"deleted": db.delete_datasets(db_path, list(set(body.ids)))}

    @app.get("/api/datasets/{dataset_id}/spatial")
    def spatial(dataset_id: int) -> dict:
        columns = db.track(db_path, dataset_id)
        if columns is None:
            raise HTTPException(404, "This data no longer exists.")
        ts, lats, lons, speeds = columns
        locations = active_locations()
        tags = tag_stays(lats, lons, speeds, locations)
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

    def load_tracks() -> list[Track]:
        return [Track(d["id"], d["vessel"], d["month"], *db.track(db_path, d["id"])) for d in db.list_datasets(db_path)]

    insight_cache: dict[int, list[dict]] = {}  # revision -> rows; only the latest is kept
    insight_lock = threading.Lock()  # the endpoint runs in a thread pool; compute once, never read a cleared dict

    @app.get("/api/insight/monthly")
    def insight_monthly() -> list[dict]:
        """One Month-mode row per vessel-month, whatever the stored results hold. They are left untouched."""
        with insight_lock:
            revision = db.revision(db_path)  # read first: a change during the run makes the next call recompute
            rows = insight_cache.get(revision)
            if rows is None:
                locations = active_locations()
                if find_overlaps(locations):
                    raise HTTPException(409, "Locations overlap. Fix their shapes in Admin first.")
                found = month_routes(load_tracks(), locations)[0]
                rows = [{k: v for k, v in r.items() if k != "legs"} for r in found]
                insight_cache.clear()
                insight_cache[revision] = rows
            return rows

    @app.post("/api/calculate")
    def calculate(body: Calculation) -> dict:
        """Calculate every imported dataset; map filters play no part."""
        if body.mode not in MODES:
            raise HTTPException(422, f"Unknown mode {body.mode!r}.")
        window = {}
        if body.mode == "Custom":
            if body.start_time is None or body.end_time is None:
                raise HTTPException(422, "Custom mode needs a start time and an end time.")
            if body.from_date and body.to_date and body.from_date > body.to_date:
                raise HTTPException(422, "The From date is after the To date.")
            window = body.model_dump(exclude={"mode"})
        revision = db.revision(db_path)  # read first: a change during the run leaves the result stale
        locations = active_locations()
        if find_overlaps(locations):
            raise HTTPException(409, "Locations overlap. Fix their shapes in Admin first.")
        tracks = load_tracks()
        routes, warnings = MODES[body.mode](tracks, locations, **window)
        db.save_results(db_path, {
            "mode": body.mode, "calculated_at": int(time.time()), "revision": revision,
            "routes": routes, "warnings": warnings,
            "data_days": data_days(tracks, **({"start_time": body.start_time, "end_time": body.end_time} if window else {})),
            "params": body.model_dump(mode="json", exclude={"mode"}) if window else {},
        })
        return with_thresholds(db.load_results(db_path))

    @app.get("/api/results")
    def results() -> dict | None:
        return with_thresholds(db.load_results(db_path))

    @app.get("/api/results/lines")
    def result_lines(zoom: int = db.MAX_DETAIL_ZOOM) -> list[dict]:
        """The positions of every calculated route, for the map."""
        found = db.load_results(db_path)
        return db.route_lines(db_path, found["routes"], zoom) if found else []

    # vessel -> (revision, timestamps, tags). The revision moves on imports, polygon edits, disable and the spike toggle.
    zone_cache: dict[str, tuple[int, np.ndarray, np.ndarray]] = {}

    def stay_tags(vessel: str, revision: int, locations: list[dict], points: list[tuple]) -> np.ndarray:
        """The location index of each playback position, or AT_SEA."""
        if not any(is_buoy(l) for l in locations):
            return tag_points([p[1] for p in points], [p[2] for p in points], [l["geometry"] for l in locations])
        cached = zone_cache.get(vessel)
        if cached is None or cached[0] != revision:
            # The whole track, because a stay that began on another day decides this one.
            ts, lats, lons, speeds = db.vessel_track(db_path, vessel)
            cached = zone_cache[vessel] = (revision, np.array(ts), tag_stays(lats, lons, speeds, locations))
        return cached[2][np.searchsorted(cached[1], [p[0] for p in points])]

    @app.get("/api/playback")
    def playback(day: date, vessel: list[str] = Query([])) -> list[dict]:
        """One UTC+7 day of positions for the chosen vessels.

        A position is [ts, lat, lon, speed, heading, location name], then {header: text} if it has extras."""
        start = int(datetime(day.year, day.month, day.day, tzinfo=telemetry.LOCAL).timestamp())
        revision = db.revision(db_path)  # read first: a later change invalidates what is cached now
        vessels = db.playback(db_path, vessel, start, start + 86400)
        locations = active_locations()
        for entry in vessels:
            # Each position gains the name of the location it is in, or None at sea.
            tags = stay_tags(entry["vessel"], revision, locations, entry["points"])
            entry["points"] = [(*p[:5], None if tag == AT_SEA else locations[tag]["name"], *p[5:]) for p, tag in zip(entry["points"], tags)]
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
